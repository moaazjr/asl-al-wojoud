import { landing, sourceKey } from "./attribution";
import { allowed, localEnabled } from "../measurement";

type Visit = { campaign: string; visit: string; reader: string; time: number };
let edition = "";
let campaigns: string[] = [];
let lastVisit: Visit | undefined;

function visit(entry = false) {
  let current = lastVisit;
  try {
    current ??= JSON.parse(sessionStorage.getItem("asl.visit") ?? "null");
  } catch {}
  const incoming = entry ? landing(location.search, lastVisit ? "" : document.referrer, location.hostname, campaigns) : null;
  if (!current || !Number.isFinite(current.time) || Date.now() - current.time > 1800000 ||
      typeof current.campaign !== "string" || sourceKey(current.campaign, campaigns) !== current.campaign ||
      (incoming !== null && incoming !== current.campaign)) {
    current = { campaign: incoming ?? "", visit: crypto.randomUUID(), reader: crypto.randomUUID(), time: Date.now() };
  }
  current.time = Date.now();
  lastVisit = current;
  try {
    sessionStorage.setItem("asl.visit", JSON.stringify(current));
  } catch {}
  return current;
}

export function emit(kind: string, unit = "", amount = 1, span = "", receipt?: string) {
  if (!edition || !localEnabled || !allowed("local")) return;
  try {
    const anonymous = ["reference", "selection", "full","search","noResults","searchOpen"].includes(kind);
    const v = anonymous ? null : visit(kind === "visit");
    const id = receipt ?? (v && (kind === "visit" || kind === "reader") ? v[kind] : crypto.randomUUID());
    const campaign = v?.campaign ?? "";
    const sent = fetch("/api/metrics", {
      method: "POST", credentials: "same-origin", referrerPolicy: "no-referrer", keepalive: true,
      headers: { "Content-Type": "application/json", "X-ASL-Consent": "v1" },
      body: JSON.stringify({ kind, unit, span, amount, edition, id, campaign }),
    }).then(response=>response.ok).catch(() => false);
    if (kind === "downloadClick") {
      const ticket = encodeURIComponent(JSON.stringify({ id, unit, campaign, edition }));
      document.cookie = "asl_request=" + ticket + "; Path=/download/full-book; Max-Age=30; SameSite=Strict; Secure";
    }
    return sent;
  } catch {}
}

export function selectionSpan(range: Range) {
  function boundary(node: Node, offset: number) {
    const element = node instanceof Element ? node : node.parentElement;
    const block = element?.closest<HTMLElement>("[data-passage]");
    if (!block || element?.closest("input,textarea,[contenteditable]")) return;
    const prefix = document.createRange();
    prefix.selectNodeContents(block);
    prefix.setEnd(node, offset);
    return { block, offset: prefix.toString().length };
  }
  if (range.collapsed) return;
  const start = boundary(range.startContainer, range.startOffset);
  const end = boundary(range.endContainer, range.endOffset);
  if (!start || !end || range.cloneContents().querySelector("input,textarea,button,aside,form,[contenteditable]")) return;
  const a = start.block.dataset.passage!, b = end.block.dataset.passage!;
  return { unit: a.split(":")[0], span: a + "@" + start.offset + "~" + b + "@" + end.offset };
}

let pendingFlush: (() => void) | undefined;
export function flushReading() { pendingFlush?.(); }

let stopReading: (()=>void) | undefined;
export function observeReading(version: string, codes: string[], entry = true) {
  stopReading?.();
  edition = version;
  campaigns = codes;
  const header = document.querySelector<HTMLElement>("[data-chapter-id]");
  const page = header?.id ?? "";
  const blocks = Array.from(document.querySelectorAll<HTMLElement>("[data-passage]"));
  const seen = new Set<HTMLElement>();
  const fired = new Set<string>();
  const seconds = new Map<string, number>();
  const pending = new Map<string, number>();
  let total = 0, endSeconds = 0, last = performance.now(), interaction = last;
  const touch = () => { interaction = performance.now(); };
  function once(kind: string, unit: string) {
    const key = kind + "/" + unit;
    if (fired.has(key)) return;
    fired.add(key);
    emit(kind, unit);
  }
  function flush() {
    pending.forEach((value, unit) => emit("active", unit, value));
    pending.clear();
  }
  function tick() {
    const now = performance.now(), elapsed = now - last;
    if (elapsed < 950) return;
    last = now;
    if (!page || !blocks.length || document.hidden || !document.hasFocus() ||
        now - interaction > 60000 || elapsed > 2000) { endSeconds=0; return; }
    const middle = innerHeight / 2;
    let nearest = Infinity, unit = "", ending = false;
    for (const block of blocks) {
      const { top, bottom } = block.getBoundingClientRect();
      if (bottom <= 70 || top >= innerHeight - 60) continue;
      seen.add(block);
      const distance = Math.max(0, top - middle, middle - bottom);
      const slug = block.dataset.passage!.split(":")[0];
      once("seen", slug);
      if (distance < nearest) {
        nearest = distance;
        unit = slug;
      }
      if (block === blocks.at(-1) && bottom <= innerHeight - 60) ending = true;
    }
    endSeconds = ending ? endSeconds + 1 : 0;
    if (!unit) return;
    total++;
    const active = (seconds.get(unit) ?? 0) + 1;
    seconds.set(unit, active);
    pending.set(unit, (pending.get(unit) ?? 0) + 1);
    if (total % 15 === 0) flush();
    if (active >= 30) once("unitEngaged", unit);
    if (endSeconds >= 2) once("finish", page);
    if (total >= 30 && seen.size >= Math.min(2, blocks.length)) {
      once("engaged", page);
      once("reader", "");
    }
    ["quarter", "half", "threeQuarter"].forEach((kind, i) => {
      if (seen.size * 4 >= blocks.length * (i + 1)) once(kind, page);
    });
  }
  function onCopy(event: ClipboardEvent) {
    if (!event.isTrusted || event.defaultPrevented || !page) return;
    if (event.target instanceof Element && event.target.closest("input,textarea,[contenteditable],form")) return;
    const selection = document.getSelection();
    if (selection?.rangeCount !== 1) return;
    const match = selectionSpan(selection.getRangeAt(0));
    if (match) emit("selection", match.unit, 1, match.span);
  }
  function click(event: MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (!link || link.origin !== location.origin) return;
    if (page && /^#[1-7]-[0-9]+-[0-9]+(?:-[0-9]+)*$/.test(link.hash)) emit("jump", link.hash.slice(1));
    if (link.pathname === "/download/full-book") emit("downloadClick", page);
    else if (page && ["next", "prev"].includes(link.rel)) emit(link.rel, page);
    else if (/^\/[0-8]\//.test(link.pathname)) {
      if (link.closest("[data-sidebar]")) emit("sidebar");
      else if (location.pathname === "/toc") emit("toc");
      else if (location.pathname === "/subject-index") emit("subject");
    }
  }
  const controller = new AbortController();
  const options = { signal: controller.signal, capture: true };
  for (const name of ["scroll", "pointerdown", "keydown", "focus"]) window.addEventListener(name, touch, options);
  document.addEventListener("copy", onCopy, options);
  document.addEventListener("click", click, options);
  document.addEventListener("visibilitychange", flush, options);
  pendingFlush = flush;
  const timer = window.setInterval(tick, 1000);
  if (entry) emit("visit");
  if (entry && page) emit("open", page);
  const stop = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    pendingFlush = undefined;
    window.clearInterval(timer);
    flush();
    edition = "";
  };
  stopReading = stop;
  return stop;
}
