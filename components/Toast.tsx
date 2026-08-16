"use client";

import { useEffect, useRef, useState } from "react";

/* The confirmation that appears when something is added to the cart.
 *
 * `role="status"` + `aria-live="polite"` are load-bearing, not decoration: every call site is a
 * confirmation a sighted user watches appear near the button they just pressed, and a screen
 * reader user gets nothing at all from a plain div update. "polite" so it queues behind whatever
 * is already being read instead of interrupting it, the way "assertive" would.
 */

const EVENT = "ae:toast";

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export default function Toast() {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const onToast = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      setShow(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShow(false), 2200);
    };
    window.addEventListener(EVENT, onToast);
    return () => {
      window.removeEventListener(EVENT, onToast);
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <div id="toast" className={show ? "show" : ""} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
