import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, INVITE_CODE } from "@/lib/constants";

/* Next 16 renamed `middleware` to `proxy`. Same position in the request path, clearer name.
 *
 * This does ONE thing: honour `?code=` on any URL, so an invitation can be sent as a plain link
 * rather than as "go here, then type this". Everything else about the gate — whether it is open at
 * all, whether this visitor holds an invite — needs the settings document from Firestore, which
 * this layer has no business fetching on every request for every asset. That decision lives in the
 * root layout (lib/gate.ts), which already loads settings for the page it is about to render.
 */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function proxy(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.next();
  if (norm(code) !== norm(INVITE_CODE)) return NextResponse.next();

  // Strip the code from the URL before redirecting, so it does not end up in the address bar, in
  // a shared screenshot, or in every subsequent Referer header.
  const url = req.nextUrl.clone();
  url.searchParams.delete("code");

  const res = NextResponse.redirect(url);
  res.cookies.set(INVITE_COOKIE, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export const config = {
  // Skip Next's own internals and anything with a file extension: an invite link is a page link,
  // and running this for every font and image is wasted work.
  matcher: ["/((?!_next/|.*\\.).*)"],
};
