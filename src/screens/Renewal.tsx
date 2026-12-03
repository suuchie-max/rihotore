import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppState } from "../lib/state";
import { todayKey, totalPoints } from "../lib/state";
import {
  STUDY,
  WORKOUT,
  entries,
  put,
  newId,
  checked,
  daily,
  bonus,
  monthStats,
  challenge,
  eligible,
  redeem,
  loadFor,
  config,
  available,
  clockText,
  leaveApproved,
  type Entry,
} from "../lib/renewal";
import { go } from "../lib/router";
import { isParentMode, shareUrl } from "../lib/sync";
import Character from "../components/Character";
import YouTube from "../components/YouTube";
import BgmButton from "../components/BgmButton";
import { stopBgm } from "../lib/bgm";
import { beep, speak, stopSpeaking } from "../lib/media";

type Props = {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  view: "today" | "rewards" | "study" | "setup";
  syncing?: boolean;
  lastSync?: string;
  onRefresh?: () => void;
};
const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card col gap">
    <h2 className="r-title">{title}</h2>
    {children}
  </section>
);
const Meter = ({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) => (
  <div className="col gap-s">
    <div className="row between small">
      <span>{label}</span>
      <b>
        {value} / {max}
      </b>
    </div>
    <progress max={max} value={value} aria-label={label} />
  </div>
);
const stampNames: Record<string, string> = {
  stretch: "ストレッチ",
  hit: "HIT",
};
const text = (form: HTMLFormElement, key: string) =>
  String(new FormData(form).get(key) ?? "").trim();

export default function Renewal({
  state,
  update,
  view,
  syncing,
  lastSync,
  onRefresh,
}: Props) {
  const today = todayKey(),
    month = today.slice(0, 7),
    parent = isParentMode(),
    data = entries(state),
    stats = monthStats(state, month),
    journey = challenge(state, today);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{
    message: string;
    action: () => void;
  } | null>(null);
  const [exercise, setExercise] = useState<string | null>(null);
  const [monthView, setMonthView] = useState(month);
  const [studyTab, setStudyTab] = useState("plan");
  const save = (id: string, e: Entry) => update((s) => put(s, id, e));
  const count = daily(state, today);
  const readOnly = parent;
  const share = async () => {
    try {
      const url = shareUrl(parent ? "child" : "parent");
      if (navigator.share) await navigator.share({ title: "梨歩トレ", url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("リンクをコピーしました");
      }
    } catch {
      setNotice("共有を閉じました。もう一度試せます。");
    }
  };
  const completed = (item: string, seconds?: number) => {
    save(`check:${today}:${item}`, {
      kind: "check",
      date: today,
      item,
      done: true,
      value: seconds,
    });
    setNotice("できた！ +1pt");
  };
  const checkList = (items: typeof STUDY, workout = false) => (
    <div className="r-checks">
      {items.map((item) => {
        const ok = checked(state, today, item.id),
          load = workout ? loadFor(state, item.id) : null,
          base = WORKOUT.find((i) => i.id === item.id);
        return (
          <div key={item.id} className={`r-check ${ok ? "is-done" : ""}`}>
            <button
              aria-label={`${item.name}${ok ? "のチェックを取り消す" : "を完了にする"}`}
              aria-pressed={ok}
              disabled={readOnly}
              className="r-tick"
              onClick={() => {
                if (ok) {
                  setConfirmation({
                    message: `${item.name}のチェックを取り消しますか？`,
                    action: () =>
                      save(`check:${today}:${item.id}`, {
                        kind: "check",
                        date: today,
                        item: item.id,
                        done: false,
                      }),
                  });
                } else completed(item.id);
              }}
            >
              {ok ? "✓" : "○"}
            </button>
            <div className="grow">
              <b>{item.name}</b>
              <p className="small muted">
                {load
                  ? `${load.amount}${base?.unit} × ${load.sets}セット`
                  : item.hint}
              </p>
            </div>
            {workout && !parent ? (
              <button className="chip" onClick={() => setExercise(item.id)}>
                やる
              </button>
            ) : (
              <span className="small">{ok ? "1pt" : "−"}</span>
            )}
          </div>
        );
      })}
    </div>
  );
  if (exercise) {
    const item = WORKOUT.find((i) => i.id === exercise)!;
    return (
      <Workout
        key={exercise}
        item={item}
        load={loadFor(state, exercise)}
        done={checked(state, today, exercise)}
        onDone={(seconds) => {
          completed(exercise, seconds);
          setExercise(null);
        }}
        onBack={() => setExercise(null)}
      />
    );
  }
  return (
    <div className="screen renewal">
      <header className="row between">
        <div>
          <p className="small muted">
            {today.replaceAll("-", "/")} ·{" "}
            {parent ? "おうちの人" : "梨歩の毎日"}
          </p>
          <h1>
            {
              {
                today: parent ? "梨歩の今日" : "今日も、ひとつから。",
                rewards: "たのしみ手帳",
                study: "勉強プラン",
                setup: "予定と筋トレの設定",
              }[view]
            }
          </h1>
        </div>
        <button className="chip" onClick={onRefresh} disabled={syncing}>
          {syncing ? "同期中" : "更新"}
        </button>
      </header>
      <p className="small muted">
        {lastSync ? `同期 ${lastSync}` : "記録はこの端末にも保存されます"} ·
        v1.0
      </p>
      {confirmation && (
        <div
          className="r-confirm"
          role="dialog"
          aria-modal="true"
          aria-label="記録の確認"
        >
          <div className="card col gap">
            <p>{confirmation.message}</p>
            <button
              className="btn primary"
              autoFocus
              onClick={() => {
                confirmation.action();
                setConfirmation(null);
              }}
            >
              確定する
            </button>
            <button
              className="btn secondary"
              onClick={() => setConfirmation(null)}
            >
              やめる
            </button>
          </div>
        </div>
      )}
      {notice && (
        <p role="status" className="r-notice">
          {notice}
        </p>
      )}
      {view === "today" && (
        <>
          <section className="r-ticket">
            <span className="r-ticket-icon">♫</span>
            <p className="small">2027.1.30 習志野市一年生大会まで</p>
            <h2>
              M!LKのライブに
              <br />
              申し込もう。
            </h2>
            <p>ひとつできた日を、重ねていこう。</p>
            <Meter
              value={journey.done}
              max={journey.total}
              label="12/3からの達成日数"
            />
            <p className="small">
              {journey.achieved
                ? "条件達成！おうちの人に確認してもらおう"
                : journey.missing.length
                  ? `記録・承諾を確認したい日が${journey.missing.length}日あります`
                  : "今日もひとつできればOK。承諾されたお休みも継続に。"}
            </p>
            <button className="chip" onClick={() => go("passbook")}>
              ご褒美を見る
            </button>
          </section>
          <div className="chara-row">
            <Character
              stage={Math.min(
                5,
                Math.floor(
                  Object.values(data).filter(
                    (e) => e.kind === "check" && e.done,
                  ).length / 40,
                ),
              )}
              size={80}
              happy={count > 0}
            />
            <div className="bubble">
              <p>
                {count === 10
                  ? "10個できたね。今日のがんばり、残ったよ。"
                  : count
                    ? "ひとつずつ進んでるね。自分のペースで。"
                    : "まず、できそうなひとつを選ぼう。"}
              </p>
            </div>
          </div>
          <Card title={`今日のチェック ${count} / 10`}>
            <Meter value={count} max={10} label="ひとつ1pt・1日最大10pt" />
            <h3>勉強の最低限ライン</h3>
            {checkList(STUDY)}
            <h3>今日の筋トレ</h3>
            {checkList(WORKOUT, true)}
            <button className="btn ghost" onClick={() => go("setup")}>
              回数・秒数・セット数を変える
            </button>
          </Card>
          <Card title="おまけで、マックへ！">
            <p className="small muted">
              ポイントとは別。各月5日で1回ずつ、月に最大2回。
            </p>
            {["stretch", "hit"].map((kind) => (
              <div className="col gap-s" key={kind}>
                <div className="row between">
                  <b>{stampNames[kind]}</b>
                  <span>{stats[kind as "stretch" | "hit"]} / 5日</span>
                </div>
                <div
                  className="r-stamps"
                  aria-label={`${stampNames[kind]}のスタンプ`}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className={
                        stats[kind as "stretch" | "hit"] >= n ? "filled" : ""
                      }
                    >
                      ★
                    </span>
                  ))}
                </div>
                {!parent && (
                  <button
                    className="btn secondary"
                    onClick={() => go(`session/${kind}`)}
                  >
                    {bonus(state, today, kind)
                      ? "今日はできた！ 動画を見る"
                      : "動画を見てやってみる"}
                  </button>
                )}
              </div>
            ))}
          </Card>
          <Card title="今月のお小遣い">
            <Meter
              value={stats.earned}
              max={stats.target}
              label="1,000円まで"
            />
            <p className="small">
              {stats.earned >= stats.target
                ? "達成！ ご褒美画面で受け取りを確認できるよ。"
                : `あと${stats.target - stats.earned}pt。交換に使っても、この記録は減らないよ。`}
            </p>
          </Card>
          <Card title="今日はどうしても難しいとき">
            {data[`leave:${today}`] ? (
              <p>
                {leaveApproved(state, today)
                  ? "お休みを承諾しました。継続は切れません。"
                  : data[`approval:${today}`]?.status === "rejected"
                    ? "今回は承諾されませんでした。おうちの人と相談しよう。"
                    : "お休みを申告しました。おうちの人の確認待ちです。"}
              </p>
            ) : !parent ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = text(e.currentTarget, "reason");
                  if (reason)
                    save(`leave:${today}`, {
                      kind: "leave",
                      date: today,
                      text: reason,
                    });
                }}
              >
                <label>
                  理由
                  <textarea
                    name="reason"
                    required
                    maxLength={300}
                    placeholder="今日は体調が悪い、など"
                  />
                </label>
                <button className="btn secondary">お休みを申告する</button>
              </form>
            ) : (
              <p className="small muted">今日の申告はありません。</p>
            )}
            <p className="small muted">
              承諾は継続の判定だけに使います。ポイントは増えません。
            </p>
          </Card>
          {parent && (
            <Card title="お休みの確認">
              {Object.entries(data)
                .filter(([, e]) => e.kind === "leave")
                .sort((a, b) =>
                  (b[1].date ?? "").localeCompare(a[1].date ?? ""),
                )
                .map(([id, e]) => (
                  <div className="r-record" key={id}>
                    <b>{e.date}</b>
                    <p>{e.text}</p>
                    <p className="small">
                      {data[`approval:${e.date}`]?.status === "approved"
                        ? "承諾済み"
                        : data[`approval:${e.date}`]?.status === "rejected"
                          ? "見送り"
                          : "確認待ち"}
                    </p>
                    <div className="row">
                      <button
                        className="chip"
                        onClick={() =>
                          save(`approval:${e.date}`, {
                            kind: "approval",
                            date: e.date,
                            status: "approved",
                          })
                        }
                      >
                        承諾する
                      </button>
                      <button
                        className="chip"
                        onClick={() =>
                          save(`approval:${e.date}`, {
                            kind: "approval",
                            date: e.date,
                            status: "rejected",
                          })
                        }
                      >
                        見送る
                      </button>
                    </div>
                  </div>
                ))}
              <p className="small muted">
                記録と申告を残して、承諾の結果を共有します。
              </p>
            </Card>
          )}
          <div className="r-links">
            <button onClick={() => go("study")}>勉強プラン・相談メモ</button>
            <button onClick={() => go("setup")}>予定と筋トレの設定</button>
            <button onClick={() => go("settings")}>音・声・共有の設定</button>
            <button onClick={share}>
              {parent ? "本人用リンクを送る" : "おうちの人用リンクを送る"}
            </button>
          </div>
        </>
      )}
      {view === "rewards" && (
        <>
          <label>
            見る月
            <input
              type="month"
              min="2026-12"
              max={month}
              value={monthView}
              onChange={(e) => e.target.value && setMonthView(e.target.value)}
            />
          </label>
          <Card title={`${monthView.replace("-", "年")}月のポイント`}>
            <div className="r-balance">
              <strong>{monthStats(state, monthView).balance}</strong> pt{" "}
              {monthView !== month ? "（当月末の残り・繰越なし）" : "使えるよ"}
            </div>
            <p className="small">
              獲得 {monthStats(state, monthView).earned}pt ／ 交換{" "}
              {monthStats(state, monthView).spent}pt
            </p>
            <p className="small muted">
              月末で残高リセット。達成・交換・未受取のご褒美は残ります。
            </p>
          </Card>
          <Card title="今月のご褒美">
            {(["allowance", "stretch", "hit"] as const).map((kind) => {
              const id = `${kind}:${monthView}`,
                m = monthStats(state, monthView),
                ok = eligible(state, id, today),
                delivered = data[`delivery:${id}`],
                label =
                  kind === "allowance"
                    ? "お小遣い 1,000円"
                    : `${stampNames[kind]}でマック1回`;
              return (
                <div className="r-record" key={id}>
                  <b>{label}</b>
                  <Meter
                    value={kind === "allowance" ? m.earned : m[kind]}
                    max={kind === "allowance" ? m.target : 5}
                    label={
                      kind === "allowance" ? "月の満点の80％" : "今月の達成日数"
                    }
                  />
                  <Delivery
                    parent={parent}
                    ok={ok}
                    delivered={delivered}
                    onClick={() => {
                      if (eligible(state, id, today))
                        save(`delivery:${id}`, {
                          kind: "delivery",
                          date: today,
                          target: id,
                          text: label,
                        });
                    }}
                  />
                </div>
              );
            })}
          </Card>
          <Card title="M!LKのライブ申込">
            <p>
              12/3〜1/30の毎日、ひとつ以上チェック。またはお休みの申告と承諾。
            </p>
            <Meter
              value={journey.done}
              max={journey.total}
              label="続けられた日"
            />
            <p className="small muted">
              ライブの当選・参加確約ではなく、申し込める権利です。
            </p>
            {journey.missing.length > 0 && (
              <details>
                <summary>まだ記録がない日を確認</summary>
                <p className="small">{journey.missing.join("、")}</p>
              </details>
            )}
            <Delivery
              parent={parent}
              ok={journey.achieved}
              delivered={data["delivery:live"]}
              onClick={() => {
                if (challenge(state, today).achieved)
                  save("delivery:live", {
                    kind: "delivery",
                    date: today,
                    text: "M!LK ライブ申込の権利",
                  });
              }}
            />
          </Card>
          <Card title="梨歩のほしいものリスト">
            <p className="small muted">
              梨歩が希望を書く → おうちの人がポイントを決める → 交換 →
              受け取り。
            </p>
            {!parent && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = text(e.currentTarget, "wish");
                  if (name) {
                    save(newId("wish"), {
                      kind: "wish",
                      date: today,
                      text: name,
                    });
                    e.currentTarget.reset();
                  }
                }}
              >
                <label>
                  ほしいもの・やりたいこと
                  <input
                    name="wish"
                    required
                    maxLength={120}
                    placeholder="例：好きな文房具"
                  />
                </label>
                <button className="btn primary">希望を追加する</button>
              </form>
            )}
            {Object.entries(data)
              .filter(([, e]) => e.kind === "wish")
              .map(([id, w]) => {
                const price = data[`price:${id}`]?.value,
                  ex = data[`redeem:${id}`],
                  delivered = data[`delivery:${id}`];
                return (
                  <div className="r-record" key={id}>
                    <b>{w.text}</b>
                    <p>
                      {ex
                        ? `${ex.date}に ${ex.value}ptで交換済み`
                        : price
                          ? `${price}pt`
                          : "おうちの人の配点待ち"}
                    </p>
                    {parent && !ex && (
                      <form
                        className="col gap-s"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const value = Number(text(e.currentTarget, "price"));
                          if (
                            Number.isInteger(value) &&
                            value > 0 &&
                            value <= 310
                          )
                            save(`price:${id}`, {
                              kind: "price",
                              target: id,
                              value,
                            });
                        }}
                      >
                        <label>
                          必要なポイント
                          <input
                            name="price"
                            type="number"
                            min="1"
                            max="310"
                            required
                            defaultValue={price}
                          />
                        </label>
                        <button className="btn secondary">配点を保存</button>
                      </form>
                    )}
                    {!parent && !ex && price && (
                      <button
                        className="btn secondary"
                        disabled={stats.balance < price}
                        onClick={() => {
                          setConfirmation({
                            message: `${w.text}を${price}ptで交換しますか？`,
                            action: () => update((s) => redeem(s, id, today)),
                          });
                        }}
                      >
                        交換する
                        {stats.balance < price
                          ? `（あと${price - stats.balance}pt）`
                          : ""}
                      </button>
                    )}
                    {ex && (
                      <Delivery
                        parent={parent}
                        ok={true}
                        delivered={delivered}
                        onClick={() =>
                          save(`delivery:${id}`, {
                            kind: "delivery",
                            date: today,
                            target: id,
                            text: w.text,
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
          </Card>
          <Card title="渡した・受け取った記録">
            {Object.entries(data)
              .filter(([, e]) => e.kind === "delivery")
              .sort((a, b) => (b[1].at ?? "").localeCompare(a[1].at ?? ""))
              .map(([id, e]) => (
                <p className="small" key={id}>
                  {e.date}　{e.text}
                </p>
              ))}
            <p className="small muted">記録は月が変わっても消えません。</p>
          </Card>
          <button className="btn ghost" onClick={() => go("legacy-passbook")}>
            以前の通帳を見る（旧ポイント {totalPoints(state)}pt）
          </button>
        </>
      )}
      {view === "study" && (
        <>
          <div className="r-subtabs">
            {[
              ["plan", "今日のプラン"],
              ["records", "テスト・評定"],
              ["notes", "相談メモ"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={`chip ${studyTab === id ? "on" : ""}`}
                onClick={() => setStudyTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {studyTab === "plan" && (
            <Plan state={state} update={update} parent={parent} />
          )}
          {studyTab === "records" && <Records state={state} update={update} />}
          {studyTab === "notes" && (
            <Card title="相談したいこと">
              <p className="small muted">
                ここは親子で共有するメモです。AIの自動回答はありません。
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = text(e.currentTarget, "note");
                  if (value) {
                    save(newId("note"), {
                      kind: "note",
                      text: value,
                      date: today,
                      status: parent ? "parent" : "child",
                    });
                    e.currentTarget.reset();
                  }
                }}
              >
                <label>
                  {parent ? "おうちの人から" : "相談メモ"}
                  <textarea name="note" required maxLength={2000} />
                </label>
                <button className="btn primary">メモを残す</button>
              </form>
              {Object.entries(data)
                .filter(([, e]) => e.kind === "note")
                .sort((a, b) => (b[1].at ?? "").localeCompare(a[1].at ?? ""))
                .map(([id, e]) => (
                  <div className="r-record" key={id}>
                    <p className="small muted">
                      {e.date} · {e.status === "parent" ? "おうちの人" : "梨歩"}
                    </p>
                    <p className="r-text">{e.text}</p>
                  </div>
                ))}
            </Card>
          )}
        </>
      )}
      {view === "setup" && (
        <>
          <Card title="筋トレの量">
            {WORKOUT.map((item) => {
              const load = loadFor(state, item.id);
              return (
                <form
                  key={`${item.id}:${load.amount}:${load.sets}`}
                  className="r-record"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const amount = Number(text(e.currentTarget, "amount")),
                      sets = Number(text(e.currentTarget, "sets"));
                    if (
                      Number.isInteger(amount) &&
                      amount >= 1 &&
                      amount <= 300 &&
                      Number.isInteger(sets) &&
                      sets >= 1 &&
                      sets <= 10
                    ) {
                      save(`load:${item.id}`, {
                        kind: "config",
                        item: item.id,
                        amount,
                        sets,
                      });
                      setNotice(`${item.name}の設定を保存しました`);
                    }
                  }}
                >
                  <b>{item.name}</b>
                  <div className="row">
                    <label>
                      回数・秒数
                      <input
                        name="amount"
                        type="number"
                        required
                        min="1"
                        max="300"
                        defaultValue={load.amount}
                      />
                    </label>
                    <label>
                      セット数
                      <input
                        name="sets"
                        type="number"
                        required
                        min="1"
                        max="10"
                        defaultValue={load.sets}
                      />
                    </label>
                  </div>
                  <p className="small muted">
                    単位：{item.unit}。増やしても1項目1ptです。
                  </p>
                  <button className="chip">保存</button>
                </form>
              );
            })}
            <p className="small muted">
              設定の変更で、過去のチェックは変わりません。
            </p>
          </Card>
          <Card title="時間と移動の設定">
            <p className="small">
              月曜は数学・木曜は英語。ACACIAは火・水19:00〜21:00。
            </p>
            <p className="small muted">
              移動は片道の分数です。ACACIAは60分を仮置きしています。実際の時間に合わせてください。
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                update((s) => {
                  for (const [key] of CONFIG_FIELDS)
                    put(s, `config:${key}`, {
                      kind: "config",
                      text: text(form, key),
                    });
                  return s;
                });
                setNotice("予定の設定を保存しました");
              }}
            >
              {CONFIG_FIELDS.map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    name={key}
                    type={type}
                    required
                    min={type === "number" ? "0" : undefined}
                    max={type === "number" ? "240" : undefined}
                    defaultValue={config(state, key)}
                  />
                </label>
              ))}
              <button className="btn primary">予定を保存</button>
            </form>
            <p className="small">
              通常授業：12/21まで、1/7から再開。冬季講習：12/25〜29、1/4・5・8。冬休み：12/24〜1/5。
            </p>
            <p className="small muted">
              日ごとの追加予定・塾なしは「今日のプラン」で調整できます。
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
const CONFIG_FIELDS = [
  ["bedtime", "就寝の目安", "time"],
  ["dayStart", "休日の開始時刻", "time"],
  ["cramStart", "塾の開始", "time"],
  ["cramEnd", "塾の終了", "time"],
  ["courseStart", "冬季講習の開始", "time"],
  ["courseEnd", "冬季講習の終了", "time"],
  ["practiceStart", "練習の開始", "time"],
  ["practiceEnd", "練習の終了", "time"],
  ["cramTravel", "塾の片道移動（分）", "number"],
  ["practiceTravel", "練習の片道移動（分）", "number"],
  ["schoolTravel", "下校から帰宅まで（分）", "number"],
  ["breaks", "夕食・お風呂・休憩（分）", "number"],
];
function Delivery({
  parent,
  ok,
  delivered,
  onClick,
}: {
  parent: boolean;
  ok: boolean;
  delivered?: Entry;
  onClick: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return delivered ? (
    <p className="r-received">✓ {delivered.date} 渡した・受取済み</p>
  ) : ok ? (
    <div>
      <p className="accent">達成！ まだ受け取っていません</p>
      {parent && (
        <button
          className="btn secondary"
          onClick={() => {
            if (confirming) {
              onClick();
              setConfirming(false);
            } else setConfirming(true);
          }}
        >
          {confirming ? "渡した記録を確定する" : "渡した"}
        </button>
      )}
    </div>
  ) : (
    <p className="small muted">達成まで、少しずつ。</p>
  );
}
function Workout({
  item,
  load,
  done,
  onDone,
  onBack,
}: {
  item: (typeof WORKOUT)[number];
  load: { amount: number; sets: number };
  done: boolean;
  onDone: (seconds: number) => void;
  onBack: () => void;
}) {
  const [seconds, setSeconds] = useState(0),
    [running, setRunning] = useState(false),
    [sets, setSets] = useState(0),
    [totalSeconds, setTotalSeconds] = useState(0);
  const anchor = useRef(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const n = Math.floor((Date.now() - anchor.current) / 1000);
      setSeconds(item.unit === "秒" ? Math.min(load.amount, n) : n);
      if (item.unit === "秒" && n >= load.amount) {
        setRunning(false);
        beep("done");
      }
    }, 250);
    return () => clearInterval(t);
  }, [running, item.unit, load.amount]);
  useEffect(
    () => () => {
      stopBgm();
      stopSpeaking();
    },
    [],
  );
  return (
    <div className="screen renewal">
      <header className="row between">
        <button className="chip" onClick={onBack}>
          もどる
        </button>
        <BgmButton />
      </header>
      <h1>{item.name}</h1>
      <p className="r-balance">
        {load.amount}
        {item.unit} × {load.sets}セット
      </p>
      <YouTube videoId={item.video} start={item.start} />
      <p>{item.hint}</p>
      <button
        className="chip"
        onClick={() =>
          speak(
            `${item.name}。${load.amount}${item.unit}、${load.sets}セット。${item.hint}`,
          )
        }
      >
        説明を読み上げる
      </button>
      <Card title={item.unit === "秒" ? "カウントダウン" : "ストップウォッチ"}>
        <div className="huge center">
          {item.unit === "秒" ? Math.max(0, load.amount - seconds) : seconds}秒
        </div>
        <button
          className="btn secondary"
          onClick={() => {
            if (!running) {
              const elapsed =
                item.unit === "秒" && seconds >= load.amount ? 0 : seconds;
              setSeconds(elapsed);
              anchor.current = Date.now() - elapsed * 1000;
            }
            setRunning(!running);
          }}
        >
          {running ? "一時停止" : "スタート"}
        </button>
        <button
          className="chip"
          onClick={() => {
            setRunning(false);
            setSeconds(0);
          }}
        >
          時間をリセット
        </button>
      </Card>
      <button
        className="btn secondary"
        disabled={sets >= load.sets}
        onClick={() => {
          setSets((n) => Math.min(load.sets, n + 1));
          setTotalSeconds((n) => n + seconds);
          setSeconds(0);
          setRunning(false);
        }}
      >
        1セットできた（{sets}/{load.sets}）
      </button>
      <p className="small muted">
        休憩は自分のペースで。速さを競う必要はありません。
      </p>
      <button
        className="btn primary"
        disabled={done || sets < load.sets}
        onClick={() => onDone(totalSeconds)}
      >
        {done ? "今日は記録済み" : "できた！ +1pt"}
      </button>
    </div>
  );
}
function Plan({
  state,
  update,
  parent,
}: {
  state: AppState;
  update: Props["update"];
  parent: boolean;
}) {
  const [date, setDate] = useState(todayKey()),
    data = entries(state),
    plan = data[`plan:${date}`],
    a = available(state, date);
  const tasks = Object.entries(data).filter(
    ([, e]) => e.kind === "task" && e.date === date,
  );
  return (
    <>
      <label>
        日付
        <input
          type="date"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
      </label>
      <Card title="今日の流れ">
        <p className="r-balance">
          {a.free === null
            ? "下校時刻を入れよう"
            : `勉強に使える目安 ${a.free}分`}
        </p>
        <p className="small muted">
          移動・予定・夕食などを除いた目安。自由時間をすべて勉強に使う必要はありません。
        </p>
        {a.intervals.map((i, n) => (
          <p key={n}>
            {clockText(i.start)}〜{clockText(i.end)} {i.name}（移動込み）
          </p>
        ))}
        <form
          key={`${date}:${plan?.time}:${plan?.status}`}
          onSubmit={(e) => {
            e.preventDefault();
            const time = text(e.currentTarget, "dismissal"),
              status = new FormData(e.currentTarget).get("no-cram")
                ? "no-cram"
                : "";
            update((s) =>
              put(s, `plan:${date}`, { kind: "plan", date, time, status }),
            );
          }}
        >
          <label>
            下校時刻
            <input
              name="dismissal"
              type="time"
              defaultValue={plan?.time ?? ""}
            />
          </label>
          <label className="row">
            <input
              name="no-cram"
              type="checkbox"
              defaultChecked={plan?.status === "no-cram"}
            />
            今日は塾・講習なし
          </label>
          <button className="btn secondary">保存</button>
        </form>
        <button className="btn ghost" onClick={() => go("setup")}>
          移動・就寝・塾の時刻を調整
        </button>
      </Card>
      <Card title="今日やること">
        <p className="small muted">
          ここは予定メモ。チェックしても追加ポイントは付きません。
        </p>
        {tasks.map(([id, t]) => (
          <label className="r-check" key={id}>
            <input
              type="checkbox"
              checked={!!t.done}
              disabled={parent}
              onChange={(e) =>
                update((s) => put(s, id, { ...t, done: e.target.checked }))
              }
            />
            <span>
              {t.time} {t.subject}：{t.text}（{t.minutes}分）
            </span>
          </label>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget,
              value = text(f, "task");
            if (value)
              update((s) =>
                put(s, newId("task"), {
                  kind: "task",
                  date,
                  text: value,
                  subject: text(f, "subject"),
                  time: text(f, "time"),
                  minutes: Number(text(f, "minutes")),
                  done: false,
                }),
              );
            f.reset();
          }}
        >
          <label>
            教科
            <select name="subject">
              {["宿題", "社会", "数学", "英語", "国語", "理科", "その他"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
          <label>
            やること
            <input name="task" required maxLength={200} />
          </label>
          <div className="row">
            <label>
              開始時刻
              <input name="time" type="time" />
            </label>
            <label>
              目安（分）
              <input
                name="minutes"
                type="number"
                required
                min="1"
                max="300"
                defaultValue="10"
              />
            </label>
          </div>
          <button className="btn primary">予定を追加</button>
        </form>
      </Card>
    </>
  );
}
function Records({
  state,
  update,
}: {
  state: AppState;
  update: Props["update"];
}) {
  const records = Object.entries(entries(state))
    .filter(([, e]) => e.kind === "score" || e.kind === "grade")
    .sort((a, b) => (b[1].date ?? "").localeCompare(a[1].date ?? ""));
  return (
    <>
      <Card title="テスト・通知表を残す">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget,
              kind = text(f, "kind") as "score" | "grade",
              value = Number(text(f, "value"));
            if (
              !Number.isInteger(value) ||
              value < 0 ||
              value > (kind === "grade" ? 5 : 100) ||
              (kind === "grade" && value < 1)
            ) {
              alert("点数は0〜100、評定は1〜5で入力してください");
              return;
            }
            update((s) =>
              put(s, newId(kind), {
                kind,
                date: text(f, "date"),
                subject: text(f, "subject"),
                exam: text(f, "exam"),
                value,
              }),
            );
            f.reset();
          }}
        >
          <label>
            種類
            <select name="kind">
              <option value="score">テスト（100点満点）</option>
              <option value="grade">通知表（5段階）</option>
            </select>
          </label>
          <label>
            実施日・学期末の日付
            <input
              name="date"
              type="date"
              required
              max={todayKey()}
              defaultValue={todayKey()}
            />
          </label>
          <label>
            テスト・学期の名前
            <input
              name="exam"
              required
              maxLength={80}
              placeholder="後期中間テストなど"
            />
          </label>
          <label>
            教科
            <select name="subject">
              {[
                "国語",
                "数学",
                "英語",
                "理科",
                "社会",
                "音楽",
                "美術",
                "保健体育",
                "技術・家庭",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            点数・評定
            <input name="value" type="number" min="0" max="100" required />
          </label>
          <button className="btn primary">記録する</button>
        </form>
      </Card>
      <Card title="前回との比較">
        {records.length === 0 && (
          <p className="small muted">
            記録すると同じ教科の前回との差を表示します。
          </p>
        )}
        {records.map(([id, r], index) => {
          const prior = records
            .slice(index + 1)
            .find(([, e]) => e.kind === r.kind && e.subject === r.subject);
          const diff = prior ? (r.value ?? 0) - (prior[1].value ?? 0) : null;
          return (
            <div className="r-record" key={id}>
              <p className="small muted">
                {r.date} {r.exam} · {r.kind === "grade" ? "評定" : "点数"}
              </p>
              <b>
                {r.subject} {r.value}{" "}
                {diff !== null
                  ? `（前回比 ${diff > 0 ? "+" : ""}${diff}）`
                  : ""}
              </b>
              <button
                className="chip"
                onClick={() => {
                  const v = prompt("正しい点数・評定を入力", String(r.value));
                  if (v === null || !v.trim()) return;
                  const n = Number(v);
                  if (
                    Number.isInteger(n) &&
                    n >= (r.kind === "grade" ? 1 : 0) &&
                    n <= (r.kind === "grade" ? 5 : 100)
                  )
                    update((s) => put(s, id, { ...r, value: n }));
                }}
              >
                直す
              </button>
            </div>
          );
        })}
      </Card>
    </>
  );
}
