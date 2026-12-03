import { STUDY_SUBJECTS } from "../lib/state";
import {
  type AppState,
  dayPoints,
  evolution,
  totalPoints,
  unredeemedPoints,
  weekPoints,
} from "../lib/state";

interface Props {
  state: AppState;
}

export default function Passbook({ state }: Props) {
  const total = totalPoints(state);
  const unredeemed = unredeemedPoints(state);
  const evo = evolution(total);

  const breakdown = Object.values(state.days).reduce(
    (acc, d) => {
      const p = dayPoints(d);
      acc.wake += p.wake;
      acc.stretch += p.stretch;
      acc.training += p.training;
      acc.hit += p.hit;
      acc.practice += p.practice;
      for (const subject of STUDY_SUBJECTS) acc[subject.key] += p[subject.key];
      return acc;
    },
    {
      wake: 0,
      stretch: 0,
      training: 0,
      hit: 0,
      practice: 0,
      japanese: 0,
      math: 0,
      english: 0,
    },
  );

  const recent = Object.values(state.days)
    .filter((d) => dayPoints(d).total > 0)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 14);

  return (
    <div className="screen">
      <h1>以前のポイント通帳</h1>

      <div className="card passbook-hero">
        <div className="muted small">以前のルールで残っていたポイント</div>
        <div className="row end gap">
          <b className="huge">{unredeemed}</b>
          <span>pt</span>
        </div>
        <p className="small muted">
          旧ルールでの履歴です。新しいご褒美への換金・繰越は行いません。
        </p>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="muted tiny">今週</span>
          <b>{weekPoints(state)}</b>
        </div>
        <div className="stat">
          <span className="muted tiny">ぜんぶ</span>
          <b>{total}</b>
        </div>
        <div className="stat">
          <span className="muted tiny">もらった</span>
          <b>{state.cashouts.reduce((n, c) => n + c.yen, 0)}円</b>
        </div>
      </div>

      <div className="card col gap-s">
        <b>なにでとった?</b>
        <ul className="stamp-list">
          <li>
            <span className="dot sun" />
            早起き <b>{breakdown.wake}</b>
          </li>
          <li>
            <span className="dot mint" />
            ストレッチ <b>{breakdown.stretch}</b>
          </li>
          <li>
            <span className="medal m1 on" />
            トレーニング <b>{breakdown.training}</b>
          </li>
          <li>
            <span className="dot lavender" />
            HIT <b>{breakdown.hit}</b>
          </li>
          <li>
            <span className="dot sky" />
            チーム練習 <b>{breakdown.practice}</b>
          </li>
          {STUDY_SUBJECTS.map((subject) => (
            <li key={subject.key}>
              <span className="dot lavender" />
              {subject.label} <b>{breakdown[subject.key]}</b>
            </li>
          ))}
        </ul>
      </div>

      <div className="card col gap-s">
        <b>キャラ: {evo.name}</b>
        {evo.nextName ? (
          <div className="muted small">
            {evo.nextName}まで あと{evo.next}pt（以前の記録での成長）
          </div>
        ) : (
          <div className="muted small">さいこうだよ!</div>
        )}
      </div>

      <div className="card col gap-s">
        <b>さいきんの記録</b>
        {recent.length === 0 ? (
          <div className="muted small">まだないよ。今日からはじめよう。</div>
        ) : (
          <ul className="ledger">
            {recent.map((d) => (
              <li key={d.date}>
                <span>
                  {Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))}
                </span>
                <b>+{dayPoints(d).total}</b>
              </li>
            ))}
          </ul>
        )}
      </div>

      {state.cashouts.length > 0 && (
        <div className="card col gap-s">
          <b>もらった記録</b>
          <ul className="ledger">
            {state.cashouts.map((c, i) => (
              <li key={i}>
                <span>{c.at.slice(5, 10).replace("-", "/")}</span>
                <b>{c.yen}円</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
