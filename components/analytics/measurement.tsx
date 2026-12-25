"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { landing } from "@/lib/metrics/attribution";
import { observeReading } from "@/lib/metrics/client";
import { sessionReady, subscribeSession } from "@/lib/session-measurement";
import { consentKey, preference, publicPath, gaEnabled, localEnabled } from "@/lib/measurement";
import { destination, trackEvent } from "@/lib/gtag";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

function save(choice: string) {
  try {
    localStorage.setItem(consentKey, choice);
    if (!["local", "both"].includes(choice)) sessionStorage.removeItem("asl.visit");
    window.dispatchEvent(new Event("storage"));
  } catch {
    return;
  }
}

export function Measurement({ edition, codes }: { edition: string; codes: string }) {
  const ready = useSyncExternalStore(subscribeSession, sessionReady, () => false);
  const path = usePathname();
  useEffect(() => {
    function reveal() {
      const match = /^#quote-([a-z0-9-]+:\d+:\d+)@(\d+)~([a-z0-9-]+:\d+:\d+)@(\d+)$/.exec(location.hash);
      if (!match) return;
      function point(key: string, offset: number) {
        const element = document.querySelector('[data-passage="' + key + '"]');
        if (!element) return;
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const length = node.textContent?.length ?? 0;
          if (offset <= length) return { node, offset, element };
          offset -= length;
        }
      }
      const start = point(match[1], Number(match[2])), end = point(match[3], Number(match[4]));
      if (!start || !end) return;
      start.element.scrollIntoView({ block: "center" });
      window.getSelection()?.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
    }
    const frame = requestAnimationFrame(reveal);
    window.addEventListener("hashchange", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", reveal);
    };
  }, [path]);
  const choice = useSyncExternalStore(subscribe, preference, () => "pending");
  const eligible = ready && publicPath(path);
  const id = typeof window === "undefined" ? "" : destination();
  const google = eligible && !!id && gaEnabled && ["google", "both"].includes(choice);
  const last = useRef("");
  const opened = useRef("");
  const local = eligible && localEnabled && ["local", "both"].includes(choice);
  useEffect(() => {
    if (opened.current !== path) opened.current = "";
    if (!local || !sessionReady()) return;
    const entry = opened.current !== path;
    opened.current = path;
    return observeReading(edition, codes.split(","), entry);
  }, [local, path, edition, codes]);
  useEffect(() => subscribeSession(() => {
    if (!sessionReady()) Reflect.set(window, "ga-disable-" + id, true);
  }), [id]);

  useEffect(() => {
    if (!id) return;
    Reflect.set(window, "ga-disable-" + id, !google || !sessionReady());
    if (!google || !sessionReady()) {
      if (sessionReady()) last.current = "";
      window.gtag = undefined;
      return;
    }
    if (!window.gtag) {
      window.dataLayer ??= [];
      const bootstrap = document.createElement("script");
      bootstrap.textContent = "window.gtag=function(){window.dataLayer.push(arguments)}";
      document.head.appendChild(bootstrap);
      bootstrap.remove();
      const queue = Reflect.get(window, "gtag");
      if (typeof queue !== "function") return;
      if (!document.getElementById("asl-ga")) {
        const tag = document.createElement("script");
        tag.id = "asl-ga";
        tag.async = true;
        tag.referrerPolicy = "no-referrer";
        tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
        queue("js", new Date());
        queue("config", id, {
          send_page_view: false, allow_google_signals: false,
          allow_ad_personalization_signals: false, page_location: location.origin + path,
          page_referrer: "", page_title: "أصل الوجود",
        });
        document.head.appendChild(tag);
      }
    }
    if (last.current === path) return;
    last.current = path;
    const key = landing(location.search, document.referrer, location.hostname, codes.split(","));
    const [campaign_name, campaign_source, campaign_medium] = (key ?? "").split("|");
    trackEvent("page_view", { campaign_name, campaign_source, campaign_medium });
    if (/^\/[0-8]\//.test(path)) trackEvent("chapter_open");
  }, [path, google, id, codes]);

  if (!eligible || choice || !(localEnabled || (gaEnabled && id))) return null;
  return (
    <aside aria-label="خصوصية القياس" className="border-b border-line bg-card p-4 text-center text-sm text-ink">
      <p>القياس اختياري. يحسب الموقع وقت التفاعل وطلبات التحميل والحملات ومواضع النسخ. ترى الإدارة النص المحدد وعدد مرات نسخه يوميًا من أول عملية دون قراءة الحافظة أو ربط النص بحسابك. نستخدم تخزين التبويب لتمييز الزيارة ونحتفظ بمجاميع يومية. اختيار Google يتيح له قياس الزيارات باستخدام ملفات تعريف الارتباط. يمكنك سحب الموافقة من التذييل.</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        {localEnabled && <button className="rounded border border-line p-2" onClick={() => save("local")}>قياس محلي فقط</button>}
        {gaEnabled && id && <button className="rounded border border-line p-2" onClick={() => save("google")}>Google فقط</button>}
        {localEnabled && gaEnabled && id && <button className="rounded border border-line p-2" onClick={() => save("both")}>السماح بالاثنين</button>}
        <button className="rounded border border-line p-2" onClick={() => save("none")}>رفض القياس</button>
      </div>
    </aside>
  );
}

export function PrivacyControl() {
  if (!(localEnabled || gaEnabled)) return null;
  return (
    <button className="mt-3 underline" onClick={() => {
      document.cookie = "asl_request=; Path=/download/full-book; Max-Age=0; Secure";
      save("");
      location.reload();
    }}>إيقاف القياس ومراجعة الخصوصية</button>
  );
}
