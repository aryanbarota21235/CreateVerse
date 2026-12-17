/*
 * A small per-visitor limit for public forms and the admin sign-in.
 *
 * It lives in the memory of one server instance, so on Vercel each warm instance counts on its own:
 * it stops a script hammering one endpoint, not a spread-out attack (that needs a shared store).
 * Vercel sets x-forwarded-for itself, so a visitor cannot pick their own address.
 */
type Hit = { count: number; reset: number };
const buckets = new Map<string, Map<string, Hit>>();
const MAX_KEYS = 5_000;

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Counts one hit for `ip` in `name`; true once it has gone over `limit` within `windowMs`. */
export function overLimit(name: string, ip: string, limit: number, windowMs: number): boolean {
  let hits = buckets.get(name);
  if (!hits) buckets.set(name, (hits = new Map()));
  const now = Date.now();
  if (hits.size > MAX_KEYS) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { count: 1, reset: now + windowMs });
    return false;
  }
  return ++h.count > limit;
}

/** Forgets `ip` in `name` (after a successful sign-in). */
export function clearLimit(name: string, ip: string) {
  buckets.get(name)?.delete(ip);
}

/** Whether `ip` is already over `limit` in `name`, without counting a hit. */
export function isOver(name: string, ip: string, limit: number): boolean {
  const h = buckets.get(name)?.get(ip);
  return Boolean(h && h.reset >= Date.now() && h.count >= limit);
}
