/* A small in-process rate limiter.
 *
 * A cash-on-delivery checkout has no payment gate in front of it, so `POST /api/orders` is the one
 * public write that costs the shop real stock and a real delivery run per call. Ten per ten
 * minutes per IP comfortably covers a real customer (placing one, noticing a typo, trying again)
 * while blocking a script from draining stock or flooding the order list.
 *
 * HONEST LIMITATION: this counts per SERVER INSTANCE. Cloud Run can run several, so a determined
 * caller spread across instances gets a multiple of the limit. It is a speed bump against the
 * accidental double-submit and the casual script, not a security control. The real protections are
 * the per-item stock check inside the order transaction and the phone call before anything is
 * packed.
 */

const hits = new Map<string, number[]>();

export function rateLimited(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const cutoff = now - windowSeconds * 1000;
  const list = (hits.get(key) || []).filter((t) => t > cutoff);
  list.push(now);
  hits.set(key, list);

  // Opportunistic sweep so a long-running instance does not accumulate a key per visitor forever.
  if (hits.size > 5000) {
    for (const [k, v] of hits) {
      if (!v.some((t) => t > cutoff)) hits.delete(k);
    }
  }
  return list.length > limit;
}

/** The caller's address, as far as it can be trusted behind Cloud Run's proxy. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}
