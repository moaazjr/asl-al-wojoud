"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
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

export function Measurement() {
  const ready = useSyncExternalStore(subscribeSession, sessionReady, () => false);
  const path = usePathname();
  const choice = useSyncExternalStore(subscribe, preference, () => "pending");
  const eligible = ready && publicPath(path);
  const id = typeof window === "undefined" ? "" : destination();
  const google = eligible && !!id && gaEnabled && ["google", "both"].includes(choice);
  const last = useRef("");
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
    trackEvent("page_view");
    if (/^\/[0-8]\//.test(path)) trackEvent("chapter_open");
  }, [path, google, id]);

  if (!eligible || choice || !(localEnabled || (gaEnabled && id))) return null;
  return (
    <aside aria-label="خصوصية القياس" className="border-b border-line bg-card p-4 text-center text-sm text-ink">
      <p>القياس اختياري. يحسب الموقع وقت التفاعل وطلبات التحميل والحملات ومواضع النسخ المجمّعة دون قراءة الحافظة. اختيار Google يتيح له قياس الزيارات باستخدام ملفات تعريف الارتباط. يمكنك سحب الموافقة من التذييل.</p>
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
      save("");
      location.reload();
    }}>إيقاف القياس ومراجعة الخصوصية</button>
  );
}
