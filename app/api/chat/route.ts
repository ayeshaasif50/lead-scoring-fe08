import { google } from '@ai-sdk/google';
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  tool,
  UIMessage,
} from 'ai';
import { z } from 'zod';

export const maxDuration = 30;

type TestMode = 'normal' | 'slow' | 'network' | 'midstream' | 'rate-limit' | 'no-results';

const VALID_TEST_MODES = new Set<TestMode>([
  'normal',
  'slow',
  'network',
  'midstream',
  'rate-limit',
  'no-results',
]);

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes('Budget must be greater than zero')) {
    return message;
  }

  if (/429|rate.?limit|quota|too many requests/i.test(message)) {
    return 'RATE_LIMIT: Too many requests. Please wait a moment and try again.';
  }

  if (/abort/i.test(message)) {
    return 'REQUEST_CANCELLED: The response was stopped.';
  }

  if (/fetch|network|connection|socket|service unavailable/i.test(message)) {
    return 'NETWORK_ERROR: The AI service could not be reached. Please retry.';
  }

  return 'AI_ERROR: The AI could not complete this request. Please retry.';
}

function simulatedTextResponse(text: string, delay = 0) {
  const textId = `text-${crypto.randomUUID()}`;
  const messageId = `message-${crypto.randomUUID()}`;

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: 'start', messageId });
      writer.write({ type: 'start-step' });
      writer.write({ type: 'text-start', id: textId });
      if (delay) await wait(delay);
      writer.write({ type: 'text-delta', id: textId, delta: text });
      writer.write({ type: 'text-end', id: textId });
      writer.write({ type: 'finish-step' });
      writer.write({ type: 'finish', finishReason: 'stop' });
    },
    onError: safeErrorMessage,
  });

  return createUIMessageStreamResponse({ stream });
}

function simulatedMidstreamFailure() {
  const textId = `text-${crypto.randomUUID()}`;
  const messageId = `message-${crypto.randomUUID()}`;

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: 'start', messageId });
      writer.write({ type: 'start-step' });
      writer.write({ type: 'text-start', id: textId });
      writer.write({
        type: 'text-delta',
        id: textId,
        delta: 'I started analysing the lead and found a strong budget signal, ',
      });
      await wait(900);
      writer.write({
        type: 'text-delta',
        id: textId,
        delta: 'but the response stream was interrupted before the final score could be completed.',
      });
      await wait(500);
      writer.write({
        type: 'error',
        errorText: 'MID_STREAM_ERROR: Response interrupted while the AI was still generating.',
      });
    },
    onError: safeErrorMessage,
  });

  return createUIMessageStreamResponse({ stream });
}

const scoreLeadTool = tool({
  description:
    'Score a sales lead from 0-100 based on company size, budget, and urgency. ' +
    'Call this whenever the user describes a prospect or lead that needs evaluating. ' +
    'Do not estimate a score yourself — always call this tool.',

  inputSchema: z.object({
    companyName: z.string().min(1).describe('The name of the company or prospect'),
    companySize: z
      .enum(['1-10', '11-50', '51-200', '201-1000', '1000+'])
      .describe('Approximate number of employees'),
    budget: z.number().min(0).describe('Estimated budget in USD'),
    urgency: z
      .enum(['low', 'medium', 'high'])
      .describe('How urgently the prospect needs a solution'),
  }),

  execute: async ({ companyName, companySize, budget, urgency }) => {
    await wait(1200);

    if (budget <= 0) {
      throw new Error('Budget must be greater than zero to generate a reliable score.');
    }

    const sizeScores: Record<string, number> = {
      '1-10': 5,
      '11-50': 15,
      '51-200': 25,
      '201-1000': 35,
      '1000+': 40,
    };

    let score = sizeScores[companySize] ?? 0;
    score += Math.min(30, Math.floor(budget / 1000));
    score += urgency === 'high' ? 30 : urgency === 'medium' ? 15 : 5;
    score = Math.min(100, score);

    const grade = score >= 80 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';

    const signals: string[] = [];
    if (sizeScores[companySize] >= 25) signals.push('Large organization');
    if (budget >= 20000) signals.push('Strong budget');
    if (urgency === 'high') signals.push('Urgent timeline');
    if (signals.length === 0) signals.push('Early-stage fit');

    return {
      companyName,
      score,
      grade,
      signals,
      recommendation: score >= 60 ? 'Prioritize for immediate follow-up' : 'Add to nurture sequence',
    };
  },
});

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { messages?: UIMessage[]; testMode?: string };
    const messages = body.messages;
    const requestedMode = body.testMode as TestMode | undefined;
    const testMode = requestedMode && VALID_TEST_MODES.has(requestedMode) ? requestedMode : 'normal';

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response('INVALID_REQUEST: A message is required.', { status: 400 });
    }

    if (testMode === 'network') {
      return new Response('NETWORK_ERROR: Simulated connection failure. Retry the failed message.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '1' },
      });
    }

    if (testMode === 'rate-limit') {
      return new Response('RATE_LIMIT: Too many requests. Please wait a moment and try again.', {
        status: 429,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '3' },
      });
    }

    if (testMode === 'midstream') {
      return simulatedMidstreamFailure();
    }

    if (testMode === 'no-results') {
      return simulatedTextResponse('__NO_RESULTS__', 700);
    }

    if (testMode === 'slow') {
      await wait(3200);
    }

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return new Response(
        'AI_ERROR: GOOGLE_GENERATIVE_AI_API_KEY is missing. Add it in Vercel Project Settings or .env.local.',
        { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
      );
    }

    const result = streamText({
      model: google('gemini-2.5-flash'),
      system:
        'You are a sales assistant that helps reps triage inbound leads. ' +
        'When the user describes a company or prospect, call the scoreLead tool with your best reading ' +
        'of company size, budget, and urgency. Do not invent missing critical details. ' +
        'After the tool returns, briefly explain the result in one sentence.',
      messages: convertToModelMessages(messages),
      tools: { scoreLead: scoreLeadTool },
      abortSignal: req.signal,
    });

    return result.toUIMessageStreamResponse({
      onError: safeErrorMessage,
    });
  } catch (error) {
    return new Response(safeErrorMessage(error), {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
