type ScoreResult = {
  companyName: string;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  signals: string[];
  recommendation: string;
};

const GRADE_COLOR: Record<string, string> = {
  A: '#16a34a',
  B: '#2563eb',
  C: '#d97706',
  D: '#dc2626',
};

export default function ScoreCard({ data }: { data: ScoreResult }) {
  if (!data) return null;
  const { companyName, score, grade, signals, recommendation } = data;

  return (
    <div className="score-card">
      <div className="score-card-header">
        <h3>{companyName}</h3>
        <div className="grade-badge" style={{ background: GRADE_COLOR[grade] }}>
          {grade}
        </div>
      </div>

      <div className="score-bar-track">
        <div className="score-bar-fill" style={{ width: `${score}%` }} />
      </div>
      <p className="score-num">{score}/100</p>

      <ul className="signals">
        {signals.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>

      <p className="recommendation">{recommendation}</p>
    </div>
  );
}
