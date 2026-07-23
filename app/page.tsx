'use client';

import { useChat } from '@ai-sdk/react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import ScoreCard from '@/components/ScoreCard';

type TestMode = 'normal' | 'slow' | 'network' | 'midstream' | 'rate-limit' | 'no-results';

type ErrorView = {
  kind: 'network' | 'rate-limit' | 'interrupted' | 'general';
  title: string;
  message: string;
};

const EXAMPLE_PROMPTS = [
  'Acme Corp, 200 employees, $45k budget, urgent',
  'Bright Labs, 35 employees, $12k budget, medium urgency',
  'Northstar Ltd, 1,500 employees, $80k budget, high urgency',
];

const TEST_MODES: Array<{ value: TestMode; label: string; help: string }> = [
  { value: 'normal', label: 'Normal request', help: 'Runs the real Gemini lead-scoring flow.' },
  { value: 'slow', label: 'Slow response', help: 'Adds a delay so the skeleton/loading UI can be reviewed.' },
  { value: 'network', label: 'Network failure', help: 'Returns a temporary service/network failure before streaming starts.' },
  { value: 'midstream', label: 'Mid-stream failure', help: 'Streams a partial answer, then interrupts it with a recoverable error.' },
  { value: 'rate-limit', label: 'Rate limit (429)', help: 'Returns a 429 response with a clear wait-and-retry message.' },
  { value: 'no-results', label: 'No results', help: 'Completes successfully but renders a designed no-results state.' },
];

function textFromMessage(message: { parts: Array<{ type: string; text?: string }> }) {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}

function classifyError(error?: Error): ErrorView {
  const message = error?.message ?? '';

  if (/429|rate.?limit|too many requests|quota/i.test(message)) {
    return {
      kind: 'rate-limit',
      title: 'Too many requests',
      message: 'The AI is receiving too many requests. Wait a moment, then retry the failed message.',
    };
  }

  if (/mid.?stream|interrupted|stream|terminated/i.test(message)) {
    return {
      kind: 'interrupted',
      title: 'Response was interrupted',
      message: 'The AI stopped before completing the answer. The partial response has been kept.',
    };
  }

  if (/network|failed to fetch|connection|offline|service unavailable|503/i.test(message)) {
    return {
      kind: 'network',
      title: 'Connection lost',
      message: 'We could not complete the request. Check your internet connection and try again.',
    };
  }

  return {
    kind: 'general',
    title: 'The AI could not finish this request',
    message: 'Your message is still here. Retry it, or edit the lead details and send again.',
  };
}

export default function Chat() {
  const [input, setInput] = useState('');
  const [testMode, setTestMode] = useState<TestMode>('normal');
  const [isOnline, setIsOnline] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [showInputHint, setShowInputHint] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    messages,
    sendMessage,
    status,
    error,
    clearError,
    regenerate,
    stop,
    setMessages,
  } = useChat({
    onError: () => {
      // Error UI is rendered from useChat's error object below.
      // Keeping this callback prevents unhandled promise noise in the browser.
    },
  });

  const isBusy = status === 'submitted' || status === 'streaming';
  const trimmedInput = input.trim();
  const selectedTestMode = TEST_MODES.find((mode) => mode.value === testMode) ?? TEST_MODES[0];
  const errorView = useMemo(() => classifyError(error), [error]);

  useEffect(() => {
    const updateOnlineState = () => setIsOnline(navigator.onLine);
    updateOnlineState();
    window.addEventListener('online', updateOnlineState);
    window.addEventListener('offline', updateOnlineState);
    return () => {
      window.removeEventListener('online', updateOnlineState);
      window.removeEventListener('offline', updateOnlineState);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, status, error]);

  const submitMessage = async (text: string, mode: TestMode = testMode) => {
    const cleanText = text.trim();
    if (!cleanText || isBusy) {
      setShowInputHint(!cleanText);
      return;
    }

    clearError();
    setShowInputHint(false);
    setInput('');

    try {
      await sendMessage({ text: cleanText }, { body: { testMode: mode } });
    } catch {
      // useChat exposes the request error in `error`, which is rendered below.
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitMessage(input);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitMessage(input);
    }
  };

  const retryFailedMessage = async () => {
    if (isRetrying || isBusy) return;

    setIsRetrying(true);
    setTestMode('normal');
    clearError();

    try {
      const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
      const lastUser = [...messages].reverse().find((message) => message.role === 'user');

      if (lastAssistant && lastUser) {
        const assistantIndex = messages.findIndex((message) => message.id === lastAssistant.id);
        const userIndex = messages.findIndex((message) => message.id === lastUser.id);

        if (assistantIndex > userIndex) {
          await regenerate({ messageId: lastAssistant.id, body: { testMode: 'normal' } });
          return;
        }
      }

      if (lastUser) {
        const failedText = textFromMessage(lastUser as { parts: Array<{ type: string; text?: string }> });
        if (failedText) {
          await sendMessage(
            { text: failedText, messageId: lastUser.id },
            { body: { testMode: 'normal' } },
          );
        }
      }
    } catch {
      // The replacement error is rendered through useChat.
    } finally {
      setIsRetrying(false);
    }
  };

  const startFresh = () => {
    if (isBusy) stop();
    clearError();
    setMessages([]);
    setInput('');
    setTestMode('normal');
    setShowInputHint(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <main className="app-shell">
      <section className="chat-wrap" aria-label="Lead scoring assistant">
        <header className="app-header">
          <div>
            <p className="eyebrow">AI sales workspace</p>
            <h1>Lead Scoring Assistant</h1>
            <p className="subtitle">Describe a lead and get a transparent score, signals, and next action.</p>
          </div>

          {messages.length > 0 && (
            <button type="button" className="ghost-button" onClick={startFresh} disabled={isBusy}>
              New chat
            </button>
          )}
        </header>

        {!isOnline && (
          <div className="offline-banner" role="status">
            <span className="status-dot" aria-hidden="true" />
            You are offline. Existing results remain available; sending is paused until the connection returns.
          </div>
        )}

        <div className="messages" aria-live="polite" aria-busy={isBusy}>
          {messages.length === 0 && !error && (
            <section className="empty-state" aria-labelledby="empty-title">
              <div className="empty-icon" aria-hidden="true">↗</div>
              <p className="eyebrow">Ready when you are</p>
              <h2 id="empty-title">Score your first lead</h2>
              <p>
                Include the company name, approximate employee count, budget, and urgency. Choose an example to fill the composer.
              </p>
              <div className="prompt-grid">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <button
                    type="button"
                    className="prompt-card"
                    key={prompt}
                    onClick={() => {
                      setInput(prompt);
                      setShowInputHint(false);
                      requestAnimationFrame(() => inputRef.current?.focus());
                    }}
                  >
                    <span>{prompt}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {messages.map((message) => (
            <article key={message.id} className={`msg msg-${message.role}`}>
              <span className="message-label">{message.role === 'user' ? 'You' : 'Assistant'}</span>

              {message.parts.map((part, index) => {
                if (part.type === 'text') {
                  if (!part.text) return null;

                  if (part.text.trim() === '__NO_RESULTS__') {
                    return (
                      <section key={index} className="state-card no-results-card">
                        <div className="state-icon" aria-hidden="true">⌕</div>
                        <div>
                          <h3>No useful results found</h3>
                          <p>Try adding a company size, a numeric budget, and an urgency such as low, medium, or high.</p>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              setInput(EXAMPLE_PROMPTS[0]);
                              requestAnimationFrame(() => inputRef.current?.focus());
                            }}
                          >
                            Use a complete example
                          </button>
                        </div>
                      </section>
                    );
                  }

                  return <p key={index} className="message-bubble">{part.text}</p>;
                }

                if (part.type === 'tool-scoreLead') {
                  switch (part.state) {
                    case 'input-streaming':
                      return (
                        <div key={index} className="tool-card tool-streaming">
                          <span className="dot-pulse" aria-hidden="true" />
                          <span>Reading lead details…</span>
                        </div>
                      );

                    case 'input-available': {
                      const toolInput = part.input as {
                        companyName?: string;
                        companySize?: string;
                        budget?: number;
                        urgency?: string;
                      };

                      return (
                        <div key={index} className="tool-card tool-running">
                          <span className="spinner" aria-hidden="true" />
                          <div>
                            <strong>Scoring {toolInput?.companyName ?? 'lead'}…</strong>
                            <p className="dim">
                              {toolInput?.companySize ?? 'Size unknown'} · ${Number(toolInput?.budget ?? 0).toLocaleString()} ·{' '}
                              {toolInput?.urgency ?? 'unknown'} urgency
                            </p>
                          </div>
                        </div>
                      );
                    }

                    case 'output-available':
                      return (
                        <div key={index} className="tool-result-fade">
                          <ScoreCard data={part.output as Parameters<typeof ScoreCard>[0]['data']} />
                        </div>
                      );

                    case 'output-error':
                      return (
                        <section key={index} className="state-card error-card compact-error" role="alert">
                          <div className="state-icon" aria-hidden="true">!</div>
                          <div>
                            <h3>Couldn&apos;t score this lead</h3>
                            <p>{part.errorText || 'The scoring tool returned an error.'}</p>
                            <button
                              type="button"
                              className="retry-button"
                              onClick={() => void retryFailedMessage()}
                              disabled={isRetrying || isBusy}
                            >
                              {isRetrying ? 'Retrying…' : 'Retry failed message'}
                            </button>
                          </div>
                        </section>
                      );

                    default:
                      return null;
                  }
                }

                return null;
              })}
            </article>
          ))}

          {status === 'submitted' && (
            <article className="msg msg-assistant skeleton-message" aria-label="AI response is loading">
              <span className="message-label">Assistant</span>
              <div className="skeleton-card">
                <span className="skeleton-line skeleton-line-short" />
                <span className="skeleton-line" />
                <span className="skeleton-line skeleton-line-medium" />
              </div>
            </article>
          )}

          {error && (
            <section className={`state-card error-card error-${errorView.kind}`} role="alert">
              <div className="state-icon" aria-hidden="true">!</div>
              <div>
                <h3>{errorView.title}</h3>
                <p>{errorView.message}</p>
                <div className="state-actions">
                  <button
                    type="button"
                    className="retry-button"
                    onClick={() => void retryFailedMessage()}
                    disabled={isRetrying || isBusy || (!isOnline && errorView.kind === 'network')}
                  >
                    {isRetrying ? 'Retrying…' : 'Retry failed message'}
                  </button>
                  <button type="button" className="text-button" onClick={clearError} disabled={isRetrying}>
                    Dismiss
                  </button>
                </div>
              </div>
            </section>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="composer-area">
          <details className="test-panel">
            <summary>Reviewer test controls</summary>
            <div className="test-panel-body">
              <label htmlFor="test-mode">Next request behavior</label>
              <select
                id="test-mode"
                value={testMode}
                onChange={(event) => setTestMode(event.target.value as TestMode)}
                disabled={isBusy}
              >
                {TEST_MODES.map((mode) => (
                  <option key={mode.value} value={mode.value}>{mode.label}</option>
                ))}
              </select>
              <p>{selectedTestMode.help}</p>
              <a className="route-test-link" href="/route-error" target="_blank" rel="noreferrer">
                Open route error-boundary test ↗
              </a>
            </div>
          </details>

          <form className="input-row" onSubmit={handleSubmit}>
            <div className="input-stack">
              <label className="sr-only" htmlFor="lead-input">Describe a lead</label>
              <textarea
                id="lead-input"
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (event.target.value.trim()) setShowInputHint(false);
                }}
                onKeyDown={handleComposerKeyDown}
                placeholder="Describe a lead…"
                disabled={isBusy}
                aria-invalid={showInputHint || (!!input && !trimmedInput)}
                aria-describedby="composer-help"
              />
              <p id="composer-help" className={`input-help ${showInputHint || (!!input && !trimmedInput) ? 'input-help-error' : ''}`}>
                {showInputHint || (!!input && !trimmedInput)
                  ? 'Please enter lead details before sending.'
                  : 'Enter to send · Shift + Enter for a new line'}
              </p>
            </div>

            {isBusy ? (
              <button type="button" className="stop-button" onClick={stop}>
                Stop
              </button>
            ) : (
              <button type="submit" disabled={!trimmedInput || !isOnline}>
                Send
              </button>
            )}
          </form>
        </div>
      </section>
    </main>
  );
}
