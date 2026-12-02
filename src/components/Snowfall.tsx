"use client";

import { useEffect, useState } from "react";
import { isHolidaySeason } from "@/lib/season";

// Gentle falling snow over the whole app during the holiday season.
// Pure CSS animation, pointer-events: none so it never blocks a tap.
const FLAKES = 40;

export default function Snowfall() {
  const [on, setOn] = useState(false);
  // Decide on the client (viewer's own date) to avoid a hydration mismatch.
  useEffect(() => {
    const season = isHolidaySeason();
    setOn(season);
    // Lets globals.css theme the whole app (background, snowy buttons, cards)
    document.documentElement.classList.toggle("xmas", season);
  }, []);
  if (!on) return null;

  return (
    <div aria-hidden className="snowfall">
      {Array.from({ length: FLAKES }, (_, i) => {
        // Deterministic pseudo-random spread so it looks natural
        const r = (n: number) => {
          const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
          return x - Math.floor(x);
        };
        return (
          <span
            key={i}
            className="snowflake"
            style={{
              left: `${r(1) * 100}%`,
              fontSize: `${10 + r(2) * 12}px`,
              opacity: 0.6 + r(3) * 0.4,
              animationDuration: `${9 + r(4) * 12}s, ${3 + r(5) * 3}s`,
              animationDelay: `-${r(6) * 20}s, -${r(7) * 4}s`,
            }}
          >
            ❄
          </span>
        );
      })}
    </div>
  );
}
