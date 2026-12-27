"use client";

import FreshInput from "@/components/FreshInput";
import { useT } from "@/lib/i18n/client";
import { parseMinor } from "@/lib/amount";
import { formatMoney } from "@/lib/money";
import {
  byName,
  PeopleCount,
  SplitFooter,
  SplitHeader,
  SplitRows,
  type Member,
} from "./SplitList";

// Shares split: − and + on each line. The number itself can be tapped to type
// another one (1,5). A red zero marks whoever isn't part of the expense.
export default function SharesPicker({
  members,
  values,
  onChange,
  total,
  currency,
}: {
  members: Member[];
  values: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  total: number; // cents being split
  currency: string;
}) {
  const t = useT();
  // Counted in hundredths of a share, so that 0.1 + 0.2 stays exact
  const shares = (id: string) => {
    const n = parseMinor(values[id] ?? "");
    return n > 0 ? n : 0; // NaN > 0 is false
  };
  const text = (n: number) => (n / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const set = (id: string, n: number) =>
    onChange({ ...values, [id]: n > 0 ? String(n / 100) : "" });

  const sum = members.reduce((s, m) => s + shares(m.id), 0);
  const count = members.filter((m) => shares(m.id) > 0).length;
  const step =
    "grid size-9 shrink-0 touch-manipulation place-items-center rounded-full bg-surface-2 text-xl font-semibold leading-none text-primary active:scale-90 disabled:opacity-35";

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <SplitHeader
        tone={count === 0 ? "bad" : count === members.length ? "done" : "partial"}
        progress={count / Math.max(1, members.length)}
        action={
          members.some((m) => shares(m.id) !== 100) && {
            label: t("expForm.allOneShare"),
            onClick: () => onChange(Object.fromEntries(members.map((m) => [m.id, "1"]))),
          }
        }
      >
        <PeopleCount
          n={count}
          total={members.length}
          label={t("expForm.peopleCount", { n: count, total: members.length })}
        />
      </SplitHeader>

      <SplitRows>
        {byName(members).map((m) => {
          const n = shares(m.id);
          return (
            <div key={m.id} className="flex min-h-11 items-center gap-1 py-1 pl-3 pr-1.5 text-[15px]">
              <span
                className={`min-w-0 flex-1 leading-tight [overflow-wrap:anywhere] ${n ? "" : "text-muted"}`}
              >
                {m.display_name}
              </span>
              <button
                type="button"
                disabled={n === 0}
                aria-label={t("expForm.fewerShares", { name: m.display_name })}
                onClick={() => set(m.id, n - 100)}
                className={step}
              >
                −
              </button>
              <FreshInput
                aria-label={t("expForm.sharesOf", { name: m.display_name })}
                value={text(n)}
                onValue={(raw) => onChange({ ...values, [m.id]: raw })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault(); // closes the keyboard, never submits
                  e.currentTarget.blur();
                }}
                className={`h-8 w-11 shrink-0 rounded-lg text-center font-bold tabular-nums outline-none focus:ring-2 focus:ring-primary ${
                  n ? "bg-transparent" : "bg-neg-bg text-neg ring-1 ring-neg/40"
                }`}
              />
              <button
                type="button"
                aria-label={t("expForm.moreShares", { name: m.display_name })}
                onClick={() => set(m.id, n + 100)}
                className={step}
              >
                +
              </button>
            </div>
          );
        })}
      </SplitRows>

      {sum === 0 ? (
        <SplitFooter label={t("expForm.pickOne")} tone="bad" />
      ) : (
        total > 0 && (
          <SplitFooter
            label={t("expForm.perShare")}
            value={formatMoney(Math.round((total * 100) / sum), currency)}
          />
        )
      )}
    </div>
  );
}
