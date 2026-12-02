"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isHolidaySeason } from "@/lib/season";

// A short burst of snow each time someone lands on the home page during the
// holiday season: new flakes start falling for ~3 s, the last ones finish
// their fall, then it stops. Pure CSS, pointer-events: none (never blocks a tap).
const FLAKES = 40;
const SPAWN_WINDOW = 3; // seconds during which flakes start falling
const MAX_FALL = 5; // slowest fall, in seconds
const HOME_PATHS = ["/", "/balances"];

export default function Snowfall() {
  const pathname = usePathname();
  const [season, setSeason] = useState(false);
  const [burst, setBurst] = useState(0); // 0 = no snow showing

  // Decide on the client (viewer's own date) to avoid a hydration mismatch.
  useEffect(() => {
    const on = isHolidaySeason();
    setSeason(on);
    // Lets globals.css theme the whole app (background, snowy buttons, cards)
    document.documentElement.classList.toggle("xmas", on);
  }, []);

  // New burst on every arrival on the home page; clear it once it's done.
  useEffect(() => {
    if (!season || !HOME_PATHS.includes(pathname)) {
      setBurst(0);
      return;
    }
    setBurst((b) => b + 1);
    const done = setTimeout(() => setBurst(0), (SPAWN_WINDOW + MAX_FALL + 0.5) * 1000);
    return () => clearTimeout(done);
  }, [season, pathname]);

  if (!burst) return null;

  return (
    <div aria-hidden className="snowfall" key={burst}>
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
              animationDuration: `${3 + r(4) * (MAX_FALL - 3)}s, ${2 + r(5) * 2}s`,
              animationDelay: `${r(6) * SPAWN_WINDOW}s, -${r(7) * 3}s`,
            }}
          >
            ❄
          </span>
        );
      })}
    </div>
  );
}
