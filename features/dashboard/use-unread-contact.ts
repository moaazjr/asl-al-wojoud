"use client";

import * as React from "react";
import { listQuestions } from "@/features/questions/api";
import { isContactMessage } from "@/lib/contact-message";

const CHANGED_EVENT = "contact-messages:changed";
const POLL_MS = 60_000;

export function notifyContactMessagesChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }
}

export function useUnreadContactCount(enabled = true) {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const load = () => {
      listQuestions()
        .then((rows) => {
          if (cancelled) return;
          setCount(
            rows.filter((row) => !row.isRead && isContactMessage(row.chapter))
              .length,
          );
        })
        .catch(() => {});
    };

    load();
    const timer = window.setInterval(load, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener(CHANGED_EVENT, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(CHANGED_EVENT, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);

  return enabled ? count : 0;
}
