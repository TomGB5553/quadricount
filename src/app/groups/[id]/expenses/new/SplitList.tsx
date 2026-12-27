"use client";

import { useEffect, useRef, type ReactNode } from "react";

export type Member = { id: string; display_name: string };

// What the four split screens (equal, exact, %, shares) have in common: a line
// with a progress bar on top, one slim line per person, the result at the end.

// Alphabetical, so a name is found by reading down.
export const byName = (members: Member[]) =>
  [...members].sort((a, b) =>
    a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" }),
  );

export type Tone = "done" | "partial" | "bad"; // green, amber, red
const TONES = {
  done: { text: "text-pos", bar: "bg-pos" },
  partial: { text: "text-[#8F5600] dark:text-[#E9B45C]", bar: "bg-[#D08A1D] dark:bg-[#E9B45C]" },
  bad: { text: "text-neg", bar: "bg-neg" },
};

export function SplitHeader({
  tone,
  progress,
  action,
  children,
}: {
  tone: Tone;
  progress: number; // 0 to 1
  action?: { label: string; onClick: () => void } | false;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex min-h-10 items-center justify-between gap-2 pl-1">
        <span
          className={`flex min-w-0 items-center gap-1.5 font-semibold tabular-nums ${TONES[tone].text}`}
        >
          {children}
        </span>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="min-h-10 shrink-0 touch-manipulation px-1 text-sm font-semibold text-primary active:opacity-60"
          >
            {action.label}
          </button>
        )}
      </div>
      <div aria-hidden className="mx-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none ${TONES[tone].bar}`}
          style={{ width: `${100 * Math.min(1, Math.max(0, progress))}%` }}
        />
      </div>
    </div>
  );
}

// "10/12" with a person icon
export function PeopleCount({ n, total, label }: { n: number; total: number; label: string }) {
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        width="19"
        height="19"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <circle cx="12" cy="7.5" r="4" />
        <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
      </svg>
      <span aria-hidden>
        {n}/{total}
      </span>
      <span aria-live="polite" className="sr-only">
        {label}
      </span>
    </>
  );
}

export function SplitRows({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface">
      {children}
    </div>
  );
}

// One person with a square tick box. `amount` (exact and % splits) shows on the
// right, and the line lights up briefly when it changes.
export function TickRow({
  name,
  on,
  onToggle,
  amount,
  keepKeyboard,
  children,
}: {
  name: string;
  on: boolean;
  onToggle: () => void;
  amount?: string;
  keepKeyboard?: boolean; // tapping doesn't close the phone keyboard
  children?: ReactNode;
}) {
  const row = useRef<HTMLButtonElement>(null);
  const value = useRef<HTMLSpanElement>(null);
  const lastAmount = useRef(amount);
  useEffect(() => {
    if (lastAmount.current === amount) return;
    lastAmount.current = amount;
    if (!amount || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    row.current?.animate(
      [
        { backgroundColor: "color-mix(in srgb, var(--primary) 32%, transparent)" },
        { backgroundColor: "transparent" },
      ],
      { duration: 600, easing: "ease-out" },
    );
    value.current?.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.25)", offset: 0.35 }, { transform: "scale(1)" }],
      { duration: 380, easing: "ease-out" },
    );
  }, [amount]);

  return (
    <button
      ref={row}
      type="button"
      role="checkbox"
      aria-checked={on}
      onMouseDown={keepKeyboard ? (e) => e.preventDefault() : undefined}
      onClick={onToggle}
      className="flex min-h-10 w-full touch-manipulation items-center gap-3 px-3 py-1.5 text-left text-[15px] leading-tight active:bg-surface-2"
    >
      <span
        aria-hidden
        className={`grid size-[21px] shrink-0 place-items-center rounded-md border-[1.5px] transition-colors ${
          on ? "border-primary bg-primary text-primary-ink" : "border-muted/50"
        }`}
      >
        {on && (
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${on ? "" : "text-muted"}`}>
        {name}
      </span>
      {amount && (
        <span ref={value} className="shrink-0 origin-right font-semibold tabular-nums">
          {amount}
        </span>
      )}
      {children}
    </button>
  );
}

// Bleeds to the edges of the surrounding p-3 card, so the result reads as its
// own panel instead of one more line of the list.
export function SplitFooter({
  label,
  value,
  tone,
}: {
  label: string;
  value?: string | null;
  tone?: Tone;
}) {
  const color = tone ? TONES[tone].text : "";
  return (
    <div
      aria-live="polite"
      className="-mx-3 -mb-3 mt-1 flex items-center justify-between gap-3 rounded-b-[23px] border-t border-line bg-surface px-4 py-3.5"
    >
      <span className={`min-w-0 text-sm ${value ? "text-muted" : color || "text-muted"}`}>
        {label}
      </span>
      {value && (
        <span className={`shrink-0 text-xl font-semibold tabular-nums ${color}`}>{value}</span>
      )}
    </div>
  );
}
