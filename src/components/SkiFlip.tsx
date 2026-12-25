"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

// Tap the ski banner and it flips over to the piste map of the week. Tap again
// to flip back.
export default function SkiFlip({
  children,
  back,
}: {
  children: React.ReactNode;
  back: React.ReactNode;
}) {
  const t = useT();
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="flip relative">
      <div className={`flip-inner ${flipped ? "is-flipped" : ""}`}>
        <div className="flip-face" aria-hidden={flipped}>{children}</div>
        <div className="flip-face flip-back" aria-hidden={!flipped}>{back}</div>
      </div>
      {/* covers the card, so the amount stays readable by screen readers */}
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? t("ski.flipBack") : t("ski.flip")}
        className="absolute inset-0 z-10 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
    </div>
  );
}
