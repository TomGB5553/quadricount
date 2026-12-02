"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { isHolidaySeason } from "@/lib/season";

// Easter egg on the back of the holiday balance card (tap the card to flip it):
// a little train tries to climb a snowy hill to the Christmas tree. Each December day it gets a bit higher
// before rolling back down; on the 25th it finally makes it to the top.

// Slope from bottom-left to the tree at the top-right (SVG units)
const X0 = 44;
const Y0 = 104;
const X1 = 290;
const Y1 = 52;
const ANGLE = (Math.atan2(Y1 - Y0, X1 - X0) * 180) / Math.PI;
const at = (p: number) => ({ x: X0 + (X1 - X0) * p, y: Y0 + (Y1 - Y0) * p });

export default function ChristmasTrain() {
  const t = useT();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  if (!now || !isHolidaySeason(now)) return null;

  // Day of December (1–25); 1 January counts as "made it"
  const day = now.getMonth() === 11 ? Math.min(now.getDate(), 25) : 25;
  const arrived = day >= 25;
  const daysLeft = 25 - day;
  // Even on the 1st it gives it a small try
  const progress = arrived ? 1 : Math.max(0.06, (day - 1) / 24);
  const peak = at(progress);
  const start = at(0);

  const ticks = Array.from({ length: 25 }, (_, i) => i + 1);

  return (
    <div className="train-card relative h-full select-none overflow-hidden rounded-2xl shadow-sm ring-1 ring-line/70" aria-label={t("train.aria")}>
      <p className="absolute left-3 top-2.5 z-[1] max-w-[60%] text-xs font-bold leading-snug text-ink/80">
        {arrived
          ? t("train.arrived")
          : daysLeft === 1
            ? t("train.tomorrow")
            : t("train.daysLeft", { n: daysLeft })}
      </p>
      <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMax meet" className="absolute inset-x-0 bottom-0 block h-full w-full" aria-hidden>
        {/* hill */}
        <path
          d={`M0 120 L0 ${Y0 + 4} L${X0} ${Y0} L${X1} ${Y1} Q${X1 + 14} ${Y1 - 4} 320 ${Y1 + 6} L320 120 Z`}
          fill="url(#hill)"
          stroke="#b5c8df"
          strokeWidth="1"
        />
        <defs>
          <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#dbe6f2" />
          </linearGradient>
        </defs>

        {/* day scale along the slope */}
        {ticks.map((d) => {
          const p = at((d - 1) / 24);
          const major = d === 1 || d % 5 === 0 || d === 25;
          const past = d <= day;
          return (
            <g key={d} transform={`translate(${p.x} ${p.y + 3}) rotate(${ANGLE})`}>
              <line
                y1="0"
                y2={major ? 6 : 3.5}
                stroke={past ? "#c0392f" : "#a9bfda"}
                strokeWidth={major ? 1.4 : 1}
              />
              {major && d !== 25 && (
                <text y="14" textAnchor="middle" fontSize="7" fontWeight="700" fill={past ? "#c0392f" : "#8aa3c2"}>
                  {d}
                </text>
              )}
            </g>
          );
        })}

        {/* tree + star at the top */}
        <g transform={`translate(${X1 + 6} ${Y1 - 2})`}>
          <rect x="-2" y="-4" width="4" height="5" fill="#7a4520" />
          <path d="M0 -36 L-11 -16 H-6 L-13 -4 H13 L6 -16 H11 Z" fill="#1e7a51" />
          <circle cx="-4" cy="-12" r="1.4" fill="#e0453a" />
          <circle cx="5" cy="-8" r="1.4" fill="#f1d27a" />
          <circle cx="1" cy="-22" r="1.3" fill="#e0453a" />
          <path
            d="M0 -43 l1.8 3.6 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 z"
            fill="#f5c542"
            className={arrived ? "train-star-shine" : undefined}
          />
          <text y="12" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#c0392f">
            25
          </text>
        </g>

        {/* today's mark */}
        {!arrived && (
          <g transform={`translate(${peak.x} ${peak.y}) rotate(${ANGLE})`}>
            <line y1="-20" y2="-2" stroke="#c0392f" strokeWidth="1" strokeDasharray="2 2" />
          </g>
        )}

        {/* the train: climbs to today's mark, hesitates, rolls back down */}
        <g
          className={arrived ? undefined : "train-climb"}
          style={
            {
              "--tx": `${peak.x - start.x}px`,
              "--ty": `${peak.y - start.y}px`,
              transform: arrived ? `translate(${peak.x - start.x - 14}px, ${peak.y - start.y + 4}px)` : undefined,
            } as React.CSSProperties
          }
        >
          <g transform={`translate(${start.x} ${start.y}) rotate(${ANGLE})`}>
            <g className={arrived ? undefined : "train-wobble"}>
              {/* wagon with a present */}
              <rect x="-30" y="-11" width="15" height="9" rx="1.5" fill="#1e7a51" />
              <rect x="-27" y="-17" width="8" height="6" fill="#e0453a" />
              <rect x="-23.6" y="-17" width="1.2" height="6" fill="#f1d27a" />
              <line x1="-15" y1="-5" x2="-12" y2="-5" stroke="#7a4520" strokeWidth="1.2" />
              <circle cx="-26" cy="-1.5" r="2.4" fill="#2c2622" />
              <circle cx="-19" cy="-1.5" r="2.4" fill="#2c2622" />
              {/* engine */}
              <rect x="-12" y="-11" width="20" height="9" rx="2" fill="#c0392f" />
              <rect x="-12" y="-19" width="8" height="9" rx="1" fill="#c0392f" />
              <rect x="-10.5" y="-17.5" width="5" height="4" rx="0.8" fill="#ffd36b" />
              <rect x="-13" y="-20.5" width="10" height="2" rx="1" fill="#7a4520" />
              <rect x="2" y="-16" width="3.2" height="5" fill="#2c2622" />
              <circle cx="8" cy="-7" r="1.6" fill="#ffd36b" />
              <circle cx="-7" cy="-1.5" r="2.6" fill="#2c2622" />
              <circle cx="3" cy="-1.5" r="2.6" fill="#2c2622" />
              {/* smoke puffs */}
              <g fill="#cfd9e6">
                <circle className="train-puff" cx="3.6" cy="-19" r="2.2" />
                <circle className="train-puff train-puff-2" cx="3.6" cy="-19" r="2.6" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
