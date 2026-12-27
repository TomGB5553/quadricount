"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { formatMoney } from "@/lib/money";
import { calcAmount, parseMinor, pressOperator } from "@/lib/amount";
import { byName, SplitFooter, SplitHeader, SplitRows, TickRow, type Member } from "./SplitList";

// Everything is counted in hundredths: cents or hundredths of a percent.
export type Unit = "money" | "percent";

const toText = (n: number) => (n / 100).toFixed(2);
const plain = (n: number) =>
  (n / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

// Exact and percentage splits: type an amount in the box, then tick everyone who
// owes it (or takes that percentage).
// The amount stays ready after a tap (so three people = three taps), and typing
// again simply starts a new one. Amounts already used stay one tap away.
export default function AmountAssigner({
  members,
  values,
  onChange,
  unit,
  total: cost,
  currency,
}: {
  members: Member[];
  values: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  unit: Unit;
  total: number; // cents being split
  currency: string;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const fmt = (n: number) =>
    unit === "money" ? formatMoney(n, currency) : `${plain(n)}\u00a0%`;

  const owed = (id: string) => {
    const n = parseMinor(values[id] ?? "");
    return n > 0 ? n : 0; // NaN > 0 is false
  };
  const sum = members.reduce((s, m) => s + owed(m.id), 0);
  const total = unit === "money" ? cost : 10000; // what it has to add up to
  const left = total - sum;
  const others = members.filter((m) => owed(m.id) === 0);

  // What's in the box: the text being typed, or else the amount kept ready.
  const [typing, setTyping] = useState("");
  const [ready, setReady] = useState(0);
  const typed = Math.round(calcAmount(typing) * 100);
  const amount = typing ? (typed > 0 ? typed : 0) : ready;

  // Amounts used so far, newest first.
  const [memory, setMemory] = useState<number[]>(() => [
    ...new Set(members.map((m) => owed(m.id)).filter((n) => n > 0)),
  ]);

  function load(minor: number) {
    setReady(minor);
    setTyping("");
  }

  function tapPerson(id: string) {
    const current = owed(id);
    if (amount === 0) {
      // Nothing in the box: pick up this person's amount, or ask for one.
      if (current > 0) load(current);
      else input.current?.focus();
      return;
    }
    load(amount);
    if (!memory.includes(amount)) setMemory([amount, ...memory]);
    onChange({ ...values, [id]: current === amount ? "" : toText(amount) });
  }

  // Share what's left between everyone without an amount, to the exact cent.
  function shareRest() {
    const base = Math.floor(left / others.length);
    const extra = left - base * others.length;
    onChange({
      ...values,
      ...Object.fromEntries(others.map((m, i) => [m.id, toText(base + (i < extra ? 1 : 0))])),
    });
  }

  const done = total > 0 && left === 0;
  const chip =
    "min-h-10 shrink-0 touch-manipulation rounded-full px-3.5 text-sm font-semibold tabular-nums active:scale-[0.97]";
  // Buttons that must not close the phone keyboard while you're assigning.
  const keepKeyboard = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <SplitHeader
        tone={done ? "done" : left < 0 ? "bad" : "partial"}
        progress={total > 0 ? sum / total : 0}
        action={sum > 0 && { label: t("expForm.clearAmounts"), onClick: () => onChange({}) }}
      >
        <span className="min-w-0">
          {fmt(sum)} <span className="font-normal">/ {fmt(total)}</span>
        </span>
      </SplitHeader>

      <div className="relative">
        <input
          ref={input}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          aria-label={t("expForm.amountToAssign")}
          value={typing}
          // The amount kept ready is shown as the placeholder: it reads as the
          // box's content, yet the next digit typed replaces it.
          placeholder={ready > 0 ? fmt(ready) : fmt(0)}
          onChange={(e) => {
            setTyping(e.target.value);
            setReady(0);
          }}
          // Tapping the box always empties it, ready for a new amount (the old
          // one is still a chip below). Half-typed text is left alone.
          onClick={() => setReady(0)}
          onBlur={() => typing && amount > 0 && load(amount)}
          onKeyDown={(e) => {
            // The ready amount isn't real text, so delete has to clear it here
            if (e.key === "Backspace" && !typing) setReady(0);
            // Enter keeps the amount and closes the keyboard, never submits
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.blur();
          }}
          className={`h-14 w-full rounded-2xl border-2 bg-surface px-14 text-center text-2xl font-bold tabular-nums outline-none focus:border-primary ${
            amount > 0 ? "border-primary" : "border-line"
          } ${ready > 0 ? "caret-transparent placeholder:text-ink placeholder:opacity-100" : "placeholder:text-muted placeholder:opacity-50"}`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={t("expForm.calcOperator")}
          onMouseDown={keepKeyboard}
          onClick={() => {
            if (amount === 0) return;
            setTyping(pressOperator(typing || toText(ready)));
            setReady(0);
            input.current?.focus();
          }}
          className="absolute inset-y-0 right-0 grid w-14 touch-manipulation place-items-center text-2xl font-bold text-primary"
        >
          +
        </button>
      </div>

      {/* One line of fixed height that scrolls sideways: the names below must
          not move while you're tapping them. */}
      <div className="-mx-3 flex h-12 items-center gap-2 overflow-x-auto px-3 [scrollbar-width:none]">
        {sum > 0 && left > 0 && !memory.includes(left) && (
          <button
            type="button"
            aria-pressed={amount === left}
            onMouseDown={keepKeyboard}
            onClick={() => load(left)}
            className={`${chip} border border-dashed border-primary text-primary`}
          >
            {t("expForm.restChip", { amount: fmt(left) })}
          </button>
        )}
        {memory.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={amount === m}
            onMouseDown={keepKeyboard}
            onClick={() => load(m)}
            className={`${chip} ${
              amount === m ? "bg-primary text-primary-ink" : "bg-surface text-ink ring-1 ring-line"
            }`}
          >
            {fmt(m)}
          </button>
        ))}
        {memory.length === 0 && (
          <p className="w-full text-center text-sm text-muted">{t(unit === "percent" ? "expForm.typePercent" : "expForm.typeAmount")}</p>
        )}
      </div>

      <SplitRows>
        {byName(members).map((m) => {
          const n = owed(m.id);
          return (
            <TickRow
              key={m.id}
              name={m.display_name}
              on={n > 0}
              amount={n > 0 ? fmt(n) : undefined}
              keepKeyboard
              onToggle={() => tapPerson(m.id)}
            />
          );
        })}
      </SplitRows>

      {left > 0 && sum > 0 && others.length > 1 && left >= others.length && (
        <button
          type="button"
          onClick={shareRest}
          className="min-h-11 touch-manipulation rounded-full border border-dashed border-primary px-4 py-2 text-sm font-semibold text-primary active:scale-[0.98]"
        >
          {t("expForm.shareRest", { amount: fmt(left), n: others.length })}
        </button>
      )}

      {total <= 0 ? (
        <SplitFooter label={t("expForm.totalFirst")} />
      ) : done ? (
        <SplitFooter label={t("expForm.allShared")} value={fmt(total)} tone="done" />
      ) : left < 0 ? (
        <SplitFooter label={t("expForm.over")} value={fmt(-left)} tone="bad" />
      ) : (
        <SplitFooter label={t("expForm.leftToShare")} value={fmt(left)} tone="partial" />
      )}
    </div>
  );
}
