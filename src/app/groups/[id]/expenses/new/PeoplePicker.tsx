"use client";

import { useEffect, useRef, type ReactNode } from "react";
import NoAlcoholIcon from "@/components/NoAlcoholIcon";
import { useT } from "@/lib/i18n/client";

type Member = { id: string; display_name: string };

// One person as a big rounded button, coloured when they're in. The name is the
// whole content: initials next to it added nothing. 44px+ tall, and
// touch-action: manipulation stops two quick taps being read as a zoom.
export function PersonPill({
  name,
  on,
  noAlcohol,
  onToggle,
  amount,
  keepKeyboard,
}: {
  name: string;
  on: boolean;
  noAlcohol: boolean;
  onToggle: () => void;
  amount?: string; // shown under the name (exact split)
  keepKeyboard?: boolean; // tapping doesn't close the phone keyboard
}) {
  const t = useT();
  const button = useRef<HTMLButtonElement>(null);

  // Exact split: the tile pops when it gets an amount, dips when it loses it.
  const lastAmount = useRef(amount);
  useEffect(() => {
    if (lastAmount.current === amount) return;
    lastAmount.current = amount;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ring = "color-mix(in srgb, var(--primary) 55%, transparent)";
    button.current?.animate(
      amount
        ? [
            { transform: "scale(1)", boxShadow: `0 0 0 0 ${ring}` },
            { transform: "scale(1.16)", boxShadow: `0 0 0 5px ${ring}`, offset: 0.35 },
            { transform: "scale(0.97)", offset: 0.7 },
            { transform: "scale(1)", boxShadow: "0 0 0 12px transparent" },
          ]
        : [{ transform: "scale(1)" }, { transform: "scale(0.88)" }, { transform: "scale(1)" }],
      { duration: amount ? 420 : 220, easing: "ease-out" },
    );
  }, [amount]);

  return (
    <button
      ref={button}
      type="button"
      aria-pressed={on}
      onMouseDown={keepKeyboard ? (e) => e.preventDefault() : undefined}
      onClick={onToggle}
      className={`relative flex min-h-14 min-w-0 touch-manipulation flex-col items-center justify-center rounded-[28px] border-2 px-2.5 py-1.5 text-[15px] leading-[1.15] transition-colors ${
        on
          ? "border-primary bg-primary/30 font-semibold text-ink"
          : "border-line bg-surface text-muted"
      }`}
    >
      <span className="max-w-full text-center [overflow-wrap:anywhere]">{name}</span>
      {amount && <span className="text-sm font-bold tabular-nums">{amount}</span>}
      {noAlcohol && (
        <NoAlcoholIcon
          size={22}
          title={t("members.noAlcoholShort")}
          className="absolute -top-2 right-0"
        />
      )}
    </button>
  );
}

// Who shares an equal split: one slim line per person in alphabetical order, so
// a name is found by reading down. The count and its bar say at a glance if
// everyone is in (green), someone is missing (amber) or nobody is ticked (red).
export default function PeoplePicker({
  members,
  included,
  onChange,
  noAlcoholIds,
  note,
  each,
}: {
  members: Member[];
  included: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  noAlcoholIds: string[]; // people to badge (empty when it isn't alcohol)
  note?: ReactNode;
  each: string | null; // formatted amount per person, once there is one
}) {
  const t = useT();
  const sorted = [...members].sort((a, b) =>
    a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" }),
  );
  const count = members.filter((m) => included[m.id]).length;
  const all = count === members.length;
  const none = count === 0;
  const tone = all
    ? { text: "text-pos", bar: "bg-pos" }
    : none
      ? { text: "text-neg", bar: "bg-neg" }
      : { text: "text-[#8F5600] dark:text-[#E9B45C]", bar: "bg-[#D08A1D] dark:bg-[#E9B45C]" };

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <div className="flex min-h-10 items-center justify-between gap-2 pl-1">
          <span className={`flex items-center gap-1.5 font-semibold tabular-nums ${tone.text}`}>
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
              {count}/{members.length}
            </span>
            <span aria-live="polite" className="sr-only">
              {t("expForm.peopleCount", { n: count, total: members.length })}
            </span>
          </span>
          {members.length > 1 && (
            <button
              type="button"
              onClick={() => onChange(Object.fromEntries(members.map((m) => [m.id, !all])))}
              className="min-h-10 touch-manipulation px-1 text-sm font-semibold text-primary active:opacity-60"
            >
              {all ? t("expForm.selectNone") : t("expForm.selectAll")}
            </button>
          )}
        </div>
        <div aria-hidden className="mx-1 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none ${tone.bar}`}
            style={{ width: `${(100 * count) / Math.max(1, members.length)}%` }}
          />
        </div>
      </div>

      {note}

      <div className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface">
        {sorted.map((m) => {
          const on = !!included[m.id];
          return (
            <button
              key={m.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => onChange({ ...included, [m.id]: !on })}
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
                {m.display_name}
              </span>
              {noAlcoholIds.includes(m.id) && (
                <NoAlcoholIcon size={20} title={t("members.noAlcoholShort")} className="shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Bleeds to the edges of the surrounding p-3 card, so the result reads
          as its own panel instead of one more line of the list. */}
      {(none || each) && (
        <div className="-mx-3 -mb-3 mt-1 flex items-center justify-between gap-3 rounded-b-[23px] border-t border-line bg-surface px-4 py-3.5">
          <span className={`text-sm ${none ? "text-neg" : "text-muted"}`}>
            {t(none ? "expForm.pickOne" : "expForm.perPerson")}
          </span>
          {!none && <span className="text-xl font-semibold tabular-nums">{each}</span>}
        </div>
      )}
    </div>
  );
}
