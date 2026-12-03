import { useEffect, useRef, useState } from "react";
import { HIT_MOVES, STRETCH_PARTS, VIDEOS } from "../data/exercises";
import YouTube from "../components/YouTube";
import BgmButton from "../components/BgmButton";
import { stopBgm } from "../lib/bgm";
import { IconBack, IconCheck, IconClock } from "../components/Icons";
import { go } from "../lib/router";
import { beep, vibrate } from "../lib/media";
import { type AppState, fmtSec, todayKey } from "../lib/state";

import { bonus, put } from "../lib/renewal";
import { isParentMode } from "../lib/sync";

interface Props {
  kind: "stretch" | "hit";
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
}

// ストレッチ / HIT: 動画に合わせて通しでやる画面
export default function Session({ kind, state, update }: Props) {
  const key = todayKey();

  const video = VIDEOS[kind];
  const parts = kind === "stretch" ? STRETCH_PARTS : HIT_MOVES;
  const already = bonus(state, key, kind) || isParentMode();
  const [start, setStart] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());

  useEffect(() => {
    const t = setInterval(
      () => setElapsed(Math.floor((Date.now() - startRef.current) / 1000)),
      500,
    );
    return () => {
      clearInterval(t);
      stopBgm();
    };
  }, []);

  const finish = () => {
    const sec = Math.floor((Date.now() - startRef.current) / 1000);
    update((s) => {
      if (isParentMode()) return s;
      return put(s, `bonus:${key}:${kind}`, {
        kind: "bonus",
        date: key,
        item: kind,
        done: true,
        value: sec,
      });
    });
    beep("done");
    vibrate([100, 50, 200]);
    go("");
  };

  return (
    <div className="screen exercise">
      <header className="ex-head">
        <button
          className="round-btn"
          onClick={() => go("")}
          aria-label="もどる"
        >
          <IconBack size={20} />
        </button>
        <div className="center-col">
          <div className="muted small">
            {kind === "stretch" ? "ストレッチ" : "HIT(おまけ)"}
          </div>
          <b>{video.title}</b>
        </div>
        <div className="row gap-s">
          <BgmButton />
          <div className="pill small">
            <IconClock size={16} />
            <span>{fmtSec(elapsed)}</span>
          </div>
        </div>
      </header>

      <div className="video-wrap">
        <YouTube videoId={video.id} start={start} autoplay />
      </div>

      <div className="ex-body">
        <div className="muted small">
          {kind === "stretch"
            ? "動画に合わせて、ぜんぶやろう。部位をタップするとそこから見られるよ。"
            : "画面のタイマーに合わせて 10秒動く → 休憩。8種目で約2分。"}
        </div>
        <ul className="parts">
          {parts.map((p) => (
            <li key={p.name}>
              <button
                className={`part ${start === p.start ? "on" : ""}`}
                onClick={() => setStart(p.start)}
              >
                <span className="muted tiny">{fmtSec(p.start)}</span>
                <span>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="grow" />
        <button className="btn primary big" onClick={finish} disabled={already}>
          <IconCheck size={22} strokeWidth={3} />{" "}
          {already ? "きょうは もうできてる" : "ぜんぶできた!"}
        </button>
        <div className="muted tiny center">
          今月5日できたらマック1回。ポイントは付きません。
        </div>
      </div>
    </div>
  );
}
