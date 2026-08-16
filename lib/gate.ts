import "server-only";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, INVITE_CODE, INVITE_COOKIE } from "./constants";
import { loadSettings } from "./firestore";
import { verifyAdminToken } from "./admin-auth";

/* The pre-launch gate.
 *
 * The shop is SHUT unless `gateOpen` in settings is exactly `true` — an absent key means shut, so
 * the shop cannot be opened by a document that lost a field. Behind the gate, every storefront page
 * redirects to the door and every public API refuses, which means the catalogue never leaves the
 * server rather than merely being hidden from the nav.
 *
 * To open the shop for good: set `gateOpen: true` in settings. No code change, no redeploy.
 */

/** The code compared case- and dash-insensitively, so "loom2299" and "LOOM-2299" both work — it
 *  gets typed from a WhatsApp message on a phone. */
export function codeMatches(input: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return !!input && norm(input) === norm(INVITE_CODE);
}

export interface GateState {
  /** The shop is open to everyone. */
  open: boolean;
  /** This visitor may see the shop: it is open, or they hold an invite, or they are the admin. */
  allowed: boolean;
}

export async function gateState(): Promise<GateState> {
  const settings = await loadSettings();
  const open = settings.gateOpen === true;
  if (open) return { open, allowed: true };

  const jar = await cookies();
  if (jar.get(INVITE_COOKIE)?.value === "1") return { open, allowed: true };

  // A signed-in admin is treated as invited: locking the owner out of her own shop while she is
  // adding products to it is the kind of gate nobody uses twice.
  const admin = jar.get(ADMIN_COOKIE)?.value;
  if (admin && (await verifyAdminToken(admin))) return { open, allowed: true };

  return { open, allowed: false };
}

/** Guard for the public API routes. Returns a 403 Response when the caller may not see the shop,
 *  or null when they may. The catalogue must not be reachable through the API while the door is
 *  shut — otherwise the gate only hides the pages, and the data walks out anyway. */
export async function gateBlocked(): Promise<Response | null> {
  const { allowed } = await gateState();
  if (allowed) return null;
  return Response.json({ error: "The shop is not open yet." }, { status: 403 });
}
