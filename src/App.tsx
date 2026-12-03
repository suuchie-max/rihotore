import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { IconBook, IconCalendar, IconCoin, IconHome } from "./components/Icons";
import { SUPABASE_URL } from "./config";
import { go, useRoute } from "./lib/router";
import { type AppState, useAppState } from "./lib/state";
import {
  allKeys,
  configured,
  getToken,
  isParentMode,
  newToken,
  pullRows,
  mergeRows,
  pushKeys,
  setParentMode,
  setToken,
} from "./lib/sync";
import Renewal from "./screens/Renewal";
import Calendar from "./screens/Calendar";
import Passbook from "./screens/Passbook";
import Session from "./screens/Session";
import Settings from "./screens/Settings";
import { Zukan, ZukanItem } from "./screens/Zukan";

// 同期やReactの起動より先に接続先を確定する。
const incoming = location.hash.match(/^#\/(p|u)\/([a-z0-9]{20})$/);
if (incoming) {
  const previous = getToken();
  if (previous !== incoming[2]) {
    const saved = localStorage.getItem("riho-tore-v1");
    if (saved)
      localStorage.setItem(
        `riho-tore-backup-${previous ?? "unlinked"}-${Date.now()}`,
        saved,
      );
    localStorage.removeItem("riho-tore-v1");
  }
  setToken(incoming[2]);
  setParentMode(incoming[1] === "p");
  history.replaceState(
    null,
    "",
    location.pathname +
      location.search +
      (incoming[1] === "p" ? "#/parent" : "#/"),
  );
}

function reconnectParent() {
  const value = window.prompt("おうちの人用リンクを貼り付けてください");
  if (!value) return;
  try {
    const url = new URL(value.trim());
    if (
      url.origin !== location.origin ||
      url.pathname !== location.pathname ||
      !/^#\/p\/[a-z0-9]{20}$/.test(url.hash)
    )
      throw new Error();
    location.hash = url.hash;
    location.reload();
  } catch {
    window.alert(
      "梨歩トレのおうちの人用リンクを、そのまま貼り付けてください。",
    );
  }
}

// 初回: 同期が使える環境なら家族トークンを作っておく
if (SUPABASE_URL && !getToken()) setToken(newToken());

export default function App() {
  const route = useRoute();
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string>();
  const [syncError, setSyncError] = useState(false);
  const stateRef = useRef<AppState | null>(null);
  const busy = useRef(false);
  const syncRef = useRef<() => Promise<void>>(async () => {});
  const pushTimer = useRef<number | undefined>(undefined);
  const onChange = useCallback((s: AppState) => {
    stateRef.current = s;
    window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void syncRef.current(), 700);
  }, []);
  const [state, update, setState] = useAppState(onChange);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const parent = isParentMode();

  const pull = useCallback(async () => {
    if (!configured() || busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      const rows = await pullRows();
      if (!rows) throw new Error("offline");
      // Merge against the latest local state, including taps made during the request.
      const merged = mergeRows(stateRef.current!, rows).state;
      stateRef.current = merged;
      setState(merged);
      const remote = new Map(rows.map((r) => [r.key, r.updated_at]));
      const unsent = allKeys(merged).filter(
        (k) =>
          !remote.has(k) ||
          Date.parse(merged.updated?.[k] ?? "") > Date.parse(remote.get(k)!),
      );
      if (unsent.length && !(await pushKeys(merged, unsent)))
        throw new Error("offline");
      setSyncError(false);
      setLastSync(
        new Date().toLocaleTimeString("ja-JP", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    } catch {
      setSyncError(true);
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [setState]);
  useEffect(() => {
    syncRef.current = pull;
  }, [pull]);

  useEffect(() => {
    const start = window.setTimeout(pull, 0);
    const onVis = () => {
      if (document.visibilityState === "visible") void pull();
    };
    window.addEventListener("online", onVis);
    document.addEventListener("visibilitychange", onVis);
    const t = window.setInterval(pull, 15000);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener("online", onVis);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(t);
    };
  }, [pull]);

  // 動作中にリンクが開かれた場合も、同期前の初期化へ戻す。
  useEffect(() => {
    if (route.name === "link") location.reload();
  }, [route]);

  const fullscreen = route.name === "session" || route.name === "zukan-item";

  let body;
  switch (route.name) {
    case "link":
      body = (
        <div className="screen center">
          <p>読みこみ中…</p>
        </div>
      );
      break;
    case "exercise":
    case "round-done":
      body = (
        <Renewal
          key={route.name}
          state={state}
          update={update}
          view="today"
          onRefresh={pull}
        />
      );
      break;
    case "session":
      body = <Session kind={route.kind} state={state} update={update} />;
      break;
    case "calendar":
      body = <Calendar state={state} />;
      break;
    case "zukan":
      body = <Zukan />;
      break;
    case "zukan-item":
      body = <ZukanItem id={route.id} />;
      break;
    case "legacy-passbook":
      body = <Passbook state={state} />;
      break;
    case "passbook":
      body = (
        <Renewal
          key={route.name}
          state={state}
          update={update}
          view="rewards"
          syncing={syncing}
          lastSync={lastSync}
          onRefresh={pull}
        />
      );
      break;
    case "study":
    case "setup":
      body = (
        <Renewal
          key={route.name}
          state={state}
          update={update}
          view={route.name}
          syncing={syncing}
          lastSync={lastSync}
          onRefresh={pull}
        />
      );
      break;
    case "settings":
      body = <Settings state={state} update={update} />;
      break;
    default:
      body = (
        <Renewal
          key={route.name}
          state={state}
          update={update}
          view="today"
          syncing={syncing}
          lastSync={lastSync}
          onRefresh={pull}
        />
      );
  }

  const tab = (
    name: string,
    label: string,
    icon: ReactNode,
    active: boolean,
  ) => (
    <button className={`tab ${active ? "on" : ""}`} onClick={() => go(name)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="app">
      <main className={fullscreen ? "full" : ""}>
        {syncError && (
          <p role="status" className="r-sync-error">
            この端末には保存済みです。共有できていないため、通信が戻ったら再試行します。
            <button className="chip" onClick={pull}>
              再試行
            </button>
          </p>
        )}
        {body}
        {!fullscreen && (
          <div style={{ padding: "12px 20px 24px" }}>
            <button className="btn secondary" onClick={reconnectParent}>
              おうちの人の記録に接続
            </button>
            <p className="muted small">
              ホーム画面から開いて記録が見えないときは、ここにおうちの人用リンクを登録してください。
            </p>
          </div>
        )}
      </main>
      {!fullscreen && (
        <nav className="tabs">
          {tab(
            parent ? "parent" : "",
            parent ? "今日" : "ホーム",
            <IconHome />,
            route.name === "home" || route.name === "parent-home",
          )}
          {tab(
            "calendar",
            "カレンダー",
            <IconCalendar />,
            route.name === "calendar",
          )}
          {tab("zukan", "ずかん", <IconBook />, route.name === "zukan")}
          {tab("passbook", "たのしみ", <IconCoin />, route.name === "passbook")}
        </nav>
      )}
    </div>
  );
}
