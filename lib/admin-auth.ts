import "server-only";
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { loadSettings } from "./firestore";

/* Admin authentication.
 *
 * The Python shop kept a set of live tokens in a dict on the server, which is fine for one process
 * and wrong for two: Cloud Run runs several, so a token minted by one instance is unknown to the
 * next and the admin logs itself out at random. Tokens are SIGNED here instead — any instance can
 * verify one without shared state.
 *
 * WHERE THE PASSCODE LIVES
 * ------------------------
 * `ADMIN_PASSCODE` in the environment, falling back to `adminPasscode` in settings. The env var is
 * strongly preferred and is what production uses: the settings document is readable by anyone who
 * can read the catalog, and the old repo shipped `data/settings.json` — passcode included — into a
 * PUBLIC GitHub repository. That must not happen again, so nothing here writes the passcode to
 * disk and the seed snapshot in this repo carries no passcode at all.
 */

const TTL_SECONDS = 60 * 60 * 12;

/** Signing key. A generated fallback keeps local development working; in production an unset
 *  ADMIN_SECRET would mean every instance signs with a different key and sessions would break
 *  across instances, so it is required there. */
const SECRET = (() => {
  const s = process.env.ADMIN_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    console.warn("[admin] ADMIN_SECRET is not set — admin sessions will not survive across instances.");
  }
  return randomBytes(32).toString("hex");
})();

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export async function passcodeMatches(input: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSCODE || (await loadSettings()).adminPasscode || "";
  if (!expected || !input) return false;
  return safeEqual(input, expected);
}

/** `<expiry>.<signature>` — stateless, so any instance can check it. */
export function mintAdminToken(): string {
  const exp = String(Math.floor(Date.now() / 1000) + TTL_SECONDS);
  return `${exp}.${sign(exp)}`;
}

export async function verifyAdminToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig) return false;
  if (!safeEqual(sig, sign(exp))) return false;
  return Number(exp) > Math.floor(Date.now() / 1000);
}

export const ADMIN_TTL_SECONDS = TTL_SECONDS;
