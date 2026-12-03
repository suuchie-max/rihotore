import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
const out = mkdtempSync(resolve("node_modules/.tmp/renewal-tests-"));
try {
  for (const file of [
    "lib/state",
    "lib/renewal",
    "lib/sync",
    "data/exercises",
    "config",
  ]) {
    const source = readFileSync(`src/${file}.ts`, "utf8");
    const js = ts
      .transpileModule(source, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2023,
          module: ts.ModuleKind.ESNext,
          verbatimModuleSyntax: true,
        },
      })
      .outputText.replace(/from ['"]([.][^'"]+)['"]/g, "from '$1.js'");
    mkdirSync(dirname(`${out}/${file}.js`), { recursive: true });
    writeFileSync(`${out}/${file}.js`, js);
  }
  const m = await import(pathToFileURL(`${out}/lib/renewal.js`));
  const { stampChanges, totalPoints } = await import(
    pathToFileURL(`${out}/lib/state.js`)
  );
  const { mergeRows, allKeys } = await import(
    pathToFileURL(`${out}/lib/sync.js`)
  );
  const empty = () => ({ version: 1, days: {}, cashouts: [], settings: {} });
  let passed = 0;
  const test = (name, f) => {
    f();
    passed++;
    console.log("✓", name);
  };
  const check = (s, d, id = "homework") =>
    m.put(s, `check:${d}:${id}`, {
      kind: "check",
      date: d,
      item: id,
      done: true,
    });
  test("10 items, repeated taps do not multiply points", () => {
    const s = empty();
    for (const i of m.ITEMS) {
      check(s, m.START, i.id);
      check(s, m.START, i.id);
    }
    assert.equal(m.daily(s, m.START), 10);
  });
  test("bonus and tasks award zero basic points", () => {
    const s = empty();
    m.put(s, `bonus:${m.START}:hit`, {
      kind: "bonus",
      date: m.START,
      done: true,
    });
    m.put(s, "task:x", { kind: "task", date: m.START, done: true });
    assert.equal(m.daily(s, m.START), 0);
    assert.equal(m.continued(s, m.START), true);
  });
  test("full calendar month 80% target, including February", () => {
    assert.equal(m.monthStats(empty(), "2026-12").target, 248);
    assert.equal(m.monthStats(empty(), "2027-02").target, 224);
    assert.equal(m.monthStats(empty(), "2028-02").target, 232);
  });
  test("wishlist requires parent price, sufficient funds, only one exchange", () => {
    const s = empty();
    m.put(s, "wish:1", { kind: "wish", text: "test" });
    check(s, m.START);
    m.redeem(s, "wish:1", m.START);
    assert.equal(s.entries["redeem:wish:1"], undefined);
    m.put(s, "price:wish:1", { kind: "price", value: 2 });
    m.redeem(s, "wish:1", m.START);
    assert.equal(s.entries["redeem:wish:1"], undefined);
    check(s, m.START, "review");
    m.redeem(s, "wish:1", m.START);
    m.redeem(s, "wish:1", m.START);
    assert.equal(m.monthStats(s, "2026-12").spent, 2);
    assert.equal(m.monthStats(s, "2026-12").earned, 2);
    assert.equal(m.monthStats(s, "2026-12").balance, 0);
    assert.equal(m.monthStats(s, "2027-01").balance, 0);
    assert.ok(s.entries["redeem:wish:1"]);
  });
  test("monthly achievement is not reduced by exchange", () => {
    const s = empty();
    for (const d of m
      .monthDates("2026-12")
      .filter((d) => d >= m.START)
      .slice(0, 25))
      for (const i of m.ITEMS) check(s, d, i.id);
    m.put(s, "wish:1", { kind: "wish" });
    m.put(s, "price:wish:1", { kind: "price", value: 100 });
    m.redeem(s, "wish:1", "2026-12-30");
    assert.equal(m.eligible(s, "allowance:2026-12", "2026-12-30"), true);
    assert.equal(m.monthStats(s, "2026-12").balance, 150);
  });
  test("bonus reward counts five distinct days and resets next month", () => {
    const s = empty();
    for (let n = 3; n < 8; n++)
      m.put(s, `bonus:2026-12-0${n}:stretch`, { kind: "bonus", done: true });
    assert.equal(m.eligible(s, "stretch:2026-12", m.START), true);
    assert.equal(m.eligible(s, "hit:2026-12", m.START), false);
    assert.equal(m.eligible(s, "stretch:2027-01", m.START), false);
  });
  test("rest requires both request and approval and awards no points", () => {
    const s = empty();
    m.put(s, `approval:${m.START}`, { kind: "approval", status: "approved" });
    assert.equal(m.continued(s, m.START), false);
    m.put(s, `leave:${m.START}`, { kind: "leave" });
    assert.equal(m.continued(s, m.START), true);
    assert.equal(m.daily(s, m.START), 0);
  });
  test("concert includes both start and tournament dates; one per day qualifies", () => {
    const s = empty();
    const dates = m.daysBetween(m.START, m.END);
    assert.equal(dates.length, 59);
    for (const d of dates) check(s, d);
    assert.equal(m.challenge(s, "2027-01-29").achieved, false);
    assert.equal(m.challenge(s, m.END).achieved, true);
    s.entries[`check:${m.START}:homework`].done = false;
    assert.equal(m.challenge(s, m.END).achieved, false);
  });
  test("legacy stamps and cashouts remain unchanged", () => {
    const s = empty();
    s.days["2026-09-11"] = {
      date: "2026-09-11",
      wakeAt: "old",
      rounds: [{ startedAt: "old", doneAt: "old", done: {} }],
    };
    s.cashouts = [{ at: "old", points: 5, yen: 100 }];
    const old = JSON.stringify([s.days, s.cashouts]);
    check(s, m.START);
    assert.equal(JSON.stringify([s.days, s.cashouts]), old);
    assert.equal(totalPoints(s), 2);
    assert.equal(m.monthStats(s, "2026-12").earned, 1);
  });
  test("each check has its own sync timestamp; unchanged entries untouched", () => {
    const s = empty(),
      n = structuredClone(s);
    check(n, m.START);
    assert.deepEqual(stampChanges(s, n), [`v2:check:${m.START}:homework`]);
    assert.ok(allKeys(n).includes(`v2:check:${m.START}:homework`));
    assert.deepEqual(stampChanges(n, structuredClone(n)), []);
  });
  test("merge accepts equivalent timezone formats and keeps newer local taps", () => {
    const s = empty();
    check(s, m.START);
    s.updated = { [`v2:check:${m.START}:homework`]: "2026-12-03T10:00:01Z" };
    const rows = [
      {
        key: `v2:check:${m.START}:homework`,
        data: { kind: "check", done: false },
        updated_at: "2026-12-03T10:00:00+00:00",
      },
      {
        key: `v2:check:${m.START}:review`,
        data: { kind: "check", done: true },
        updated_at: "2026-12-03T10:00:00+00:00",
      },
    ];
    const n = mergeRows(s, rows).state;
    assert.equal(m.daily(n, m.START), 2);
    assert.equal(m.daily(s, m.START), 1);
    assert.equal(mergeRows(n, rows).changed, false);
  });
  test("unchecking is synchronized as a tombstone", () => {
    const s = empty();
    check(s, m.START);
    s.updated = { [`v2:check:${m.START}:homework`]: "2026-12-03T10:00:00Z" };
    const n = mergeRows(s, [
      {
        key: `v2:check:${m.START}:homework`,
        data: { kind: "check", done: false },
        updated_at: "2026-12-03T10:00:01+00:00",
      },
    ]).state;
    assert.equal(m.daily(n, m.START), 0);
  });
  test("unknown school dismissal has no invented estimate", () =>
    assert.equal(m.available(empty(), m.START).free, null));
  test("Thursday plan deducts cram round trip and meal time", () => {
    const s = empty();
    m.put(s, `plan:${m.START}`, { kind: "plan", time: "14:45" });
    assert.equal(m.available(s, m.START).free, 305);
  });
  test("winter course extra Jan 8 is included", () =>
    assert.equal(
      m.available(empty(), "2027-01-08").intervals[0].name,
      "冬季講習",
    ));
  test("replaced lunge preserves past points without double counting", () => {
    const s = empty();
    check(s, m.START, "lunge");
    assert.equal(m.daily(s, m.START), 1);
    check(s, m.START, "kneeling-jump");
    assert.equal(m.daily(s, m.START), 1);
    m.put(s, `check:${m.START}:kneeling-jump`, { kind: "check", done: false });
    assert.equal(m.daily(s, m.START), 0);
    assert.equal(s.entries[`check:${m.START}:lunge`].done, true);
  });
  console.log(`${passed} checks passed`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
