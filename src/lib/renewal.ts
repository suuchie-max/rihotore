import type { AppState } from "./state";
export const START = "2026-12-03";
export const END = "2027-01-30";
export const STUDY = [
  { id: "homework", name: "学校の宿題", hint: "今日出された宿題を進めよう" },
  {
    id: "review",
    name: "その日の復習",
    hint: "ノートや教科書を見直す。目安10分",
  },
  { id: "words", name: "英単語", hint: "まず10個。読んで、意味を確かめよう" },
  { id: "kanji", name: "漢字", hint: "まず5個。書いて確かめよう" },
  { id: "calculation", name: "計算", hint: "ドリル1ページ。速さより正確さ" },
];
export const WORKOUT = [
  {
    id: "squat",
    name: "スクワット",
    amount: 10,
    unit: "回",
    video: "UJ9FVlySyL8",
    start: 1,
    hint: "動画はフォームのお手本。回数は自分のペースで。",
  },
  {
    id: "calf",
    name: "かかと上げ",
    amount: 15,
    unit: "回",
    video: "z1KCtDIQzJA",
    start: 51,
    hint: "壁に手を添えて、ゆっくり上げ下げしよう。",
  },
  {
    id: "plank",
    name: "プランク",
    amount: 30,
    unit: "秒",
    video: "z1KCtDIQzJA",
    start: 147,
    hint: "秒数は下の設定を目安に。動画の指示とは異なるよ。",
  },
  {
    id: "kneeling-jump",
    name: "正座ジャンプ",
    amount: 5,
    unit: "回",
    video: "",
    start: 0,
    hint: "正座から跳び上がり、両足で立つ種目。コーチに教わったフォームで。痛みがあるときは中止しよう。",
  },
  {
    id: "pushup-basic",
    name: "腕立て伏せ",
    amount: 20,
    unit: "回",
    video: "UJ9FVlySyL8",
    start: 63,
    hint: "膝をついてもOK。回数は自分のペースで。",
  },
];
export const ITEMS = [...STUDY, ...WORKOUT];
export interface Entry {
  kind:
    | "check"
    | "bonus"
    | "leave"
    | "approval"
    | "wish"
    | "price"
    | "redeem"
    | "delivery"
    | "practice-event"
    | "plan"
    | "task"
    | "note"
    | "score"
    | "grade"
    | "config";
  date?: string;
  item?: string;
  done?: boolean;
  text?: string;
  at?: string;
  value?: number;
  target?: string;
  status?: string;
  subject?: string;
  exam?: string;
  time?: string;
  minutes?: number;
  end?: string;
  amount?: number;
  sets?: number;
}
export const entries = (s: AppState) => s.entries ?? {};
export function put(s: AppState, id: string, e: Entry) {
  s.entries ??= {};
  s.entries[id] = { ...e, at: new Date().toISOString() };
  return s;
}
export const newId = (prefix: string) => `${prefix}:${crypto.randomUUID()}`;
export function checked(s: AppState, date: string, item: string) {
  const current = entries(s)[`check:${date}:${item}`];
  // The replacement occupies the same daily point slot; old lunge records remain intact.
  return !!(
    current?.done ??
    (item === "kneeling-jump" ? entries(s)[`check:${date}:lunge`]?.done : false)
  );
}
export function daily(s: AppState, date: string) {
  return date < START ? 0 : ITEMS.filter((i) => checked(s, date, i.id)).length;
}
export function bonus(s: AppState, date: string, item: string) {
  return date >= START && !!entries(s)[`bonus:${date}:${item}`]?.done;
}
export function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (
    let d = new Date(from + "T12:00:00Z");
    d.toISOString().slice(0, 10) <= to;
    d.setUTCDate(d.getUTCDate() + 1)
  )
    out.push(d.toISOString().slice(0, 10));
  return out;
}
export function monthDates(month: string) {
  const [y, m] = month.split("-").map(Number);
  return daysBetween(`${month}-01`, `${month}-${new Date(y, m, 0).getDate()}`);
}
export function monthStats(s: AppState, month: string) {
  const dates = monthDates(month),
    earned = dates.reduce((n, d) => n + daily(s, d), 0);
  const spent = Object.values(entries(s))
    .filter((e) => e.kind === "redeem" && e.date?.startsWith(month))
    .reduce((n, e) => n + (e.value ?? 0), 0);
  return {
    earned,
    spent,
    balance: Math.max(0, earned - spent),
    target: Math.ceil(dates.length * 10 * 0.8),
    stretch: dates.filter((d) => bonus(s, d, "stretch")).length,
    hit: dates.filter((d) => bonus(s, d, "hit")).length,
  };
}
export function leaveApproved(s: AppState, date: string) {
  return (
    entries(s)[`approval:${date}`]?.status === "approved" &&
    !!entries(s)[`leave:${date}`]
  );
}
export function continued(s: AppState, date: string) {
  return (
    daily(s, date) > 0 ||
    bonus(s, date, "stretch") ||
    bonus(s, date, "hit") ||
    leaveApproved(s, date)
  );
}
export function challenge(s: AppState, today: string) {
  const dates = daysBetween(START, END),
    through = dates.filter((d) => d <= today),
    done = through.filter((d) => continued(s, d));
  return {
    done: done.length,
    total: dates.length,
    missing: through.filter((d) => d < today && !continued(s, d)),
    achieved: today >= END && dates.every((d) => continued(s, d)),
  };
}
export function eligible(s: AppState, id: string, today: string) {
  if (id === "live") return challenge(s, today).achieved;
  const [kind, month] = id.split(":");
  const m = monthStats(s, month);
  return kind === "allowance"
    ? m.earned >= m.target
    : kind === "stretch"
      ? m.stretch >= 5
      : kind === "hit"
        ? m.hit >= 5
        : false;
}
export function redeem(s: AppState, wishId: string, today: string) {
  const wish = entries(s)[wishId],
    price = entries(s)[`price:${wishId}`]?.value;
  if (
    wish?.kind !== "wish" ||
    !price ||
    !Number.isInteger(price) ||
    price < 1 ||
    entries(s)[`redeem:${wishId}`] ||
    monthStats(s, today.slice(0, 7)).balance < price
  )
    return s;
  return put(s, `redeem:${wishId}`, {
    kind: "redeem",
    date: today,
    target: wishId,
    text: wish.text,
    value: price,
  });
}
export function loadFor(s: AppState, id: string) {
  const base = WORKOUT.find((i) => i.id === id)!;
  const config = entries(s)[`load:${id}`];
  return { amount: config?.amount ?? base.amount, sets: config?.sets ?? 1 };
}
export const DEFAULTS: Record<string, string> = {
  bedtime: "22:30",
  dayStart: "09:00",
  cramStart: "18:50",
  cramEnd: "20:10",
  courseStart: "17:00",
  courseEnd: "18:20",
  practiceStart: "19:00",
  practiceEnd: "21:00",
  cramTravel: "10",
  practiceTravel: "60",
  breaks: "60",
  schoolTravel: "0",
};
export function config(s: AppState, key: string) {
  return entries(s)[`config:${key}`]?.text ?? DEFAULTS[key] ?? "";
}
export const COURSES = [
  "2026-12-25",
  "2026-12-26",
  "2026-12-27",
  "2026-12-28",
  "2026-12-29",
  "2027-01-04",
  "2027-01-05",
  "2027-01-08",
];
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function available(s: AppState, date: string) {
  const dow = new Date(date + "T12:00:00").getDay();
  const vacation = date >= "2026-12-24" && date <= "2027-01-05";
  const school = dow !== 0 && dow !== 6 && !vacation;
  const plan = entries(s)[`plan:${date}`];
  const dismissal = plan?.time;
  const start = school
    ? dismissal
      ? minutes(dismissal) + Number(config(s, "schoolTravel"))
      : NaN
    : minutes(config(s, "dayStart"));
  const end = minutes(config(s, "bedtime"));
  const intervals: { name: string; start: number; end: number }[] = [];
  const cram = COURSES.includes(date)
    ? "course"
    : (date <= "2026-12-21" || date >= "2027-01-07") && (dow === 1 || dow === 4)
      ? "cram"
      : null;
  if (cram && plan?.status !== "no-cram") {
    const t = Number(config(s, "cramTravel"));
    intervals.push({
      name:
        cram === "course"
          ? "冬季講習"
          : `一橋セミナー（${dow === 1 ? "数学" : "英語"}）`,
      start: minutes(config(s, cram + "Start")) - t,
      end: minutes(config(s, cram + "End")) + t,
    });
  }
  const practice = Object.values(entries(s))
    .filter(e => e.kind === "practice-event" && e.date === date);
  const practiceNotes = practice.filter(e => !e.time || !e.end || e.status === "optional");
  const travel = Number(config(s, "practiceTravel"));
  for (const event of practice) {
    if (!event.time || !event.end || event.status === "optional") continue;
    intervals.push({
      name: `ACACIA・${event.text}`,
      start: Math.max(0, minutes(event.time) - travel),
      end: Math.min(1440, minutes(event.end) + travel),
    });
  }
  if (!practice.length && (dow === 2 || dow === 3)) {
    intervals.push({
      name: "ACACIA（移動込み）",
      start: minutes(config(s, "practiceStart")) - travel,
      end: minutes(config(s, "practiceEnd")) + travel,
    });
  }
  const sorted = intervals
    .map((i) => [Math.max(start, i.start), Math.min(end, i.end)])
    .filter((i) => i[1] > i[0])
    .sort((a, b) => a[0] - b[0]);
  let blocked = 0,
    last = start;
  for (const [a, b] of sorted) {
    blocked += Math.max(0, b - Math.max(a, last));
    last = Math.max(last, b);
  }
  return {
    school,
    intervals,
    practiceNotes,
    free:
      Number.isFinite(start) && end >= start
        ? Math.max(0, end - start - blocked - Number(config(s, "breaks")))
        : null,
  };
}
export const clockText = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
