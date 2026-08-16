#!/usr/bin/env node
/* Push the shop's settings and categories into Firestore.
 *
 * WHY THIS EXISTS
 * ---------------
 * `site/storeSettings` and `site/storeCategories` do not exist in Firestore. Not "are empty" —
 * they were never created, because the old shop's writes were refused by the security rules and it
 * fell back to its own disk every time. So the shop's entire configuration (the copy overrides, the
 * hero, the delivery numbers, the six categories) has only ever existed in `data/*.json` on one
 * server, which is also why the iOS app has never seen an edit made in the admin.
 *
 * This is the one-time migration that fixes that. Run it ONCE, with credentials, before anyone
 * opens the admin against a live database — otherwise the admin loads an empty settings form,
 * and the first save writes that emptiness back as the truth.
 *
 * USAGE
 *   FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)" node scripts/seed-firestore.mjs
 *   FIREBASE_SERVICE_ACCOUNT=... node scripts/seed-firestore.mjs --force   # overwrite existing
 *
 * It REFUSES to overwrite a document that already exists unless --force is passed, because the
 * seed is a snapshot from a particular day and the live document may since have been edited by
 * someone who is not you.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeApp, cert, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(readFileSync(join(root, "seed", f), "utf8"));

const force = process.argv.includes("--force");

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
const credential = raw
  ? cert(JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")))
  : applicationDefault();

initializeApp({ credential, projectId: "ellie-lubb" });
const db = getFirestore();

const settings = read("settings.json");
const categories = read("categories.json");

// The seed deliberately carries no passcode (the old repo published one). Set ADMIN_PASSCODE in the
// environment instead; writing it into a document that anyone able to read the catalog can read
// would put it straight back where it should not be.
delete settings.adminPasscode;

async function put(docName, data, label) {
  const ref = db.collection("site").doc(docName);
  const snap = await ref.get();
  if (snap.exists && !force) {
    console.log(`SKIP  site/${docName} — already exists (${label}). Pass --force to overwrite.`);
    return;
  }
  await ref.set(data);
  console.log(`${snap.exists ? "OVERWROTE" : "CREATED"}  site/${docName} — ${label}`);
}

await put("storeSettings", settings, `${Object.keys(settings).length} keys`);
await put("storeCategories", { list: categories }, `${categories.length} categories`);

// The order counter has to start above every number already issued, or the next customer is handed
// a number an earlier one is still tracking with.
const orders = await db.collection("orders").get();
const highest = orders.docs.reduce((max, d) => {
  const m = /^[A-Z]+-(\d+)$/.exec(d.id);
  return m ? Math.max(max, Number(m[1])) : max;
}, 1000);
const counterRef = db.collection("site").doc("orderCounter");
const counter = await counterRef.get();
if (!counter.exists || force || Number(counter.data()?.value || 0) < highest) {
  await counterRef.set({ value: highest }, { merge: true });
  console.log(`SET   site/orderCounter = ${highest} (next order will be AE-${highest + 1})`);
} else {
  console.log(`SKIP  site/orderCounter — already at ${counter.data()?.value}`);
}

console.log("\nDone. The admin now edits a real document, and the iOS app can see it.");
process.exit(0);
