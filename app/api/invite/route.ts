import { NextResponse } from "next/server";
import { INVITE_COOKIE } from "@/lib/constants";
import { codeMatches } from "@/lib/gate";
import { clientIp, rateLimited } from "@/lib/rate-limit";

/* The door. `POST {code}` → an invite cookie good for a year.
 *
 * Rate limited because this is a guessable secret typed into a public form; without a limit the
 * code is only as strong as the time it takes to script it.
 */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (rateLimited("invite:" + clientIp(req), 12, 600)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let code = "";
  try {
    code = String(((await req.json()) as { code?: string }).code || "");
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (!codeMatches(code)) return NextResponse.json({ ok: false }, { status: 401 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(INVITE_COOKIE, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
