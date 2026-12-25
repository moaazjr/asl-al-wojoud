import { isIP, BlockList, SocketAddress } from "node:net";
type Bucket = { hits: number[]; ttl: number };

const buckets = new Map<string, Bucket>();
let lastSweep = 0;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, { hits, ttl }] of buckets) {
    const fresh = hits.filter((t) => now - t < ttl);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, { hits: fresh, ttl });
  }
}

export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const hits = (buckets.get(key)?.hits ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, { hits, ttl: windowMs });
    const oldest = hits[0] ?? now;
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }
  hits.push(now);
  buckets.set(key, { hits, ttl: windowMs });
  return { ok: true, retryAfterSeconds: 0 };
}

export function proxyAddress(headers: Headers, trusted: string, vercel: boolean) {
  const unknown = "unknown";
  const raw = headers.get(vercel ? "x-vercel-forwarded-for" : "x-forwarded-for");
  if (!raw || raw.length > 1024 || (!vercel && !trusted)) return unknown;
  const chain = raw.split(",").map(value => value.trim());
  if (chain.length > 16 || (vercel && chain.length !== 1)) return unknown;
  const proxies = new BlockList();
  try {
    if (!vercel) for (const range of trusted.split(",")) {
      if (range === "edge") continue;
      const [address, bits, extra] = range.trim().split("/");
      if (extra !== undefined || !isIP(address) || !/^[1-9]\d*$/.test(bits)) return unknown;
      proxies.addSubnet(address, Number(bits), isIP(address) === 6 ? "ipv6" : "ipv4");
    }
    for (const address of chain.reverse()) {
      if (!isIP(address) || address.includes("%")) return unknown;
      const family = isIP(address) === 6 ? "ipv6" : "ipv4";
      if (!proxies.check(address, family)) {
        return new SocketAddress({ address, family }).address.replace(/^::ffff:(?=\d+\.)/, "");
      }
    }
  } catch {
    return unknown;
  }
  return unknown;
}

export function clientIp(req: Request): string {
  return proxyAddress(req.headers, process.env.TRUSTED_XFF_PROXIES ?? "", process.env.VERCEL === "1");
}
