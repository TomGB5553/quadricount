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

// Who shares an equal split: a grid of big pills, coloured when the person is
// in. The bar on top says in words who is in (or missing), so a partial
// selection can't go unnoticed. Pills never move, so taps stay predictable.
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
  const inNames = members.filter((m) => included[m.id]).map((m) => m.display_name);
  const outNames = members.filter((m) => !included[m.id]).map((m) => m.display_name);
  const all = outNames.length === 0;
  const none = inNames.length === 0;

  const list = (names: string[]) =>
    names.length === 1
      ? names[0]
      : names.length === 2
        ? t("expForm.namesTwo", { a: names[0], b: names[1] })
        : t("expForm.namesMore", { a: names[0], n: names.length - 1 });

  const summary = all
    ? t("expForm.whoEveryone")
    : none
      ? t("expForm.whoNobody")
      : outNames.length <= inNames.length
        ? t("expForm.whoWithout", { names: list(outNames) })
        : t("expForm.whoOnly", { names: list(inNames) });

  return (
    <div className="flex flex-col gap-3.5">
      <div
        className={`flex min-h-13 items-center gap-2 rounded-[26px] py-1.5 pl-4 pr-1.5 ${
          all
            ? "bg-[#CBE5D7] text-[#14573A] dark:bg-[#23483A] dark:text-[#BFE8D4]"
            : none
              ? "bg-[#F5D0CB] text-[#8C231B] dark:bg-[#532F2B] dark:text-[#F6C9C4]"
              : "bg-[#F6E2B8] text-[#5A3D0A] dark:bg-[#4F4024] dark:text-[#F3DDAE]"
        }`}
      >
        <span aria-live="polite" className="min-w-0 flex-1 break-words font-semibold leading-tight">
          {summary}
        </span>
        {members.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onChange(Object.fromEntries(members.map((m) => [m.id, !all])))
            }
            className="min-h-10 shrink-0 touch-manipulation rounded-full bg-surface px-3.5 text-xs font-semibold text-ink active:scale-[0.97]"
          >
            {all ? t("expForm.selectNone") : t("expForm.selectAll")}
          </button>
        )}
      </div>

      {note}

      <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
        {members.map((m) => (
          <PersonPill
            key={m.id}
            name={m.display_name}
            on={!!included[m.id]}
            noAlcohol={noAlcoholIds.includes(m.id)}
            onToggle={() => onChange({ ...included, [m.id]: !included[m.id] })}
          />
        ))}
      </div>

      {/* Bleeds to the edges of the surrounding p-3 card, so the result reads
          as its own panel instead of one more row of pills. */}
      <div className="-mx-3 -mb-3 mt-1.5 flex items-center justify-between gap-3 rounded-b-[23px] border-t border-line bg-surface px-4 py-4">
        <span className={`text-sm ${none ? "text-neg" : "text-muted"}`}>
          {t("expForm.peopleCount", { n: inNames.length, total: members.length })}
        </span>
        {each && (
          <span className="text-xl font-semibold tabular-nums">
            {t("expForm.each", { amount: each })}
          </span>
        )}
      </div>
    </div>
  );
}
