"use client";

import { useState } from "react";
import { researchReference } from "@/lib/citation";
import { emit } from "@/lib/metrics/client";

export function CopyUnit() {
  const [options, setOptions] = useState<{ slug: string; title: string }[]>([]);
  const [slug, setSlug] = useState("");
  function prepare() {
    const units = Array.from(document.querySelectorAll<HTMLElement>("[data-unit-heading]"),
      h => ({ slug: h.dataset.root || h.id, title: h.innerText }));
    setOptions(units);
    setSlug(units[0]?.slug ?? "");
  }
  const [message, setMessage] = useState("");
  return (
    <details className="mt-4" onToggle={e => { if (e.currentTarget.open) prepare(); }}>
      <summary className="cursor-pointer text-sm text-accent">نسخ بحث من هذه الصفحة</summary>
      <select aria-label="اختر الفصل أو المبحث" className="mt-3 block w-full min-w-0 max-w-full rounded-lg border border-line bg-card p-2 text-sm text-ink"
        value={slug} onChange={e => setSlug(e.target.value)}>
        {options.map(o => <option key={o.slug} value={o.slug}>{o.title}</option>)}
      </select>
    <button type="button" className="mt-3 rounded-lg border border-line px-3 py-2 text-sm text-accent"
      onClick={async () => {
        const heading = document.getElementById(slug);
        if (!heading) return;
        const title = options.find(o => o.slug === slug)?.title;
        if (!title) return;
        const reference = researchReference(title, location.pathname, slug);
        const nodes = document.querySelectorAll<HTMLElement>("[data-passage],[data-unit-heading],[data-unit-description]");
        const parts = Array.from(nodes).filter(node => {
          const key = node.dataset.passage?.split(":")[0] ?? node.dataset.root ?? node.dataset.unitDescription ?? node.id;
          return key === slug || key.startsWith(slug + "-");
        }).map(node => node.textContent);
        try {
          await navigator.clipboard.writeText([...parts, reference].join("\n\n"));
          emit("full", slug);
          setMessage("تم نسخ البحث");
        } catch {
          setMessage("تعذر النسخ");
        }
        setTimeout(() => setMessage(""), 2200);
      }}>
      {message || "نسخ البحث كاملًا"}
    </button>
    </details>
  );
}
