import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { Msg } from "../shared/protocol";
import { loadView, type ViewModel } from "./data";

export function useDashboardView() {
  const [view, setView] = useState<ViewModel | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const read = useRef<() => void>(() => {});
  const reload = useCallback(() => read.current(), []);

  useEffect(() => {
    let disposed = false;
    let loading = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    // Serialize reads so a slow, older response can't overwrite a new one.
    async function refresh() {
      clearTimeout(timer);
      timer = undefined;
      if (loading) {
        queued = true;
        return;
      }
      loading = true;
      do {
        queued = false;
        try {
          const next = await loadView();
          if (disposed) return;
          setView(next);
          setReadFailed(false);
        } catch {
          if (!disposed) setReadFailed(true);
        }
      } while (queued && !disposed);
      loading = false;
    }

    // Keep the first deadline even when sync progress arrives continuously.
    const schedule = () => {
      timer ??= setTimeout(refresh, 250);
    };
    const onMessage = (msg: Msg) => {
      if (msg?.type === "db:changed") schedule();
    };
    const onReturn = () => {
      if (!document.hidden) schedule();
    };
    read.current = refresh;
    chrome.runtime.onMessage.addListener(onMessage);
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    void refresh();
    return () => {
      disposed = true;
      clearTimeout(timer);
      chrome.runtime.onMessage.removeListener(onMessage);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  // Give a waking worker one automatic retry, without polling a broken one.
  useEffect(() => {
    if (view?.state.auth !== "unavailable") return;
    const timer = setTimeout(reload, 2000);
    return () => clearTimeout(timer);
  }, [view?.state.auth, reload]);

  return { view, readFailed, reload };
}
