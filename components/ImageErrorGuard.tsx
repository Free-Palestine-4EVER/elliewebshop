"use client";

import { useEffect } from "react";

/* Broken decorative images remove themselves.
 *
 * PORTED FROM store.js, and still needed for the same reason: every photograph on this site is
 * client-editable, so every one of them can end up pointing at a file that was renamed or deleted.
 * A broken-image icon in the middle of a shop reads as neglect, so a decorative photo that fails
 * to load takes itself out and the layout falls back to the emoji or the plain card it was
 * designed to work as.
 *
 * Capture phase, because `error` on an <img> does not bubble.
 *
 * This is DOM surgery inside a React app, which is normally a mistake. It is right here because
 * the failure it handles is a network event on an element React has already committed, the fix is
 * purely visual, and the alternative — an onError handler and a piece of state on every one of the
 * ~14 image slots across five pages — would put a `useState` in a dozen otherwise-static server
 * components. React never re-renders these nodes afterwards, so nothing fights over them.
 */
export default function ImageErrorGuard() {
  useEffect(() => {
    const onError = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLImageElement)) return;

      const step = el.closest(".step.has-img");
      if (step) {
        step.classList.remove("has-img");
        el.remove();
        return;
      }
      if (el.classList.contains("av")) {
        el.remove(); // review pet portrait
        return;
      }
      const emptyBox = el.closest(".empty");
      if (emptyBox) {
        const emoji = emptyBox.querySelector<HTMLElement>(".e");
        if (emoji) emoji.hidden = false;
        el.remove();
        return;
      }
      if (el.closest(".bundle") || el.closest(".mini") || el.closest(".cat") || el.classList.contains("ic")) {
        const holder = el.closest(".cat");
        if (holder) holder.classList.remove("has-img");
        el.remove();
      }
    };

    document.addEventListener("error", onError, true);
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
