import { NextResponse } from "next/server";
import { loadSettings } from "@/lib/firestore";

/* The one endpoint that stays open behind the gate.
 *
 * The door page shows a WhatsApp link. That is public contact information, not catalogue, so it is
 * served from behind the gate — and only these three fields, never the settings document, which
 * also carries the copy overrides and (in the old shop) the admin passcode.
 */

export const revalidate = 300;

export async function GET() {
  const s = await loadSettings();
  return NextResponse.json({
    whatsapp: s.whatsapp || "",
    phone: s.phone || "",
    instagram: s.instagram || "",
  });
}
