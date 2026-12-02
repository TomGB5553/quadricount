"use client";

import { useState } from "react";

// Holiday easter egg: tap the balance card and it flips over to reveal
// whatever is on the back (the Christmas train). Tap again to flip back.
export default function XmasFlip({
  children,
  back,
}: {
  children: React.ReactNode;
  back: React.ReactNode;
}) {
  const [flipped, setFlipped] = useState(false);
  const toggle = () => setFlipped((f) => !f);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      className="xmas-only flip cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className={`flip-inner ${flipped ? "is-flipped" : ""}`}>
        <div className="flip-face" aria-hidden={flipped}>{children}</div>
        <div className="flip-face flip-back" aria-hidden={!flipped}>
          {back}
        </div>
      </div>
    </div>
  );
}
