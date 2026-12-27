"use client";

import type { ReactNode } from "react";
import NoAlcoholIcon from "@/components/NoAlcoholIcon";
import { useT } from "@/lib/i18n/client";
import {
  byName,
  PeopleCount,
  SplitFooter,
  SplitHeader,
  SplitRows,
  TickRow,
  type Member,
} from "./SplitList";
import SwipeDeck from "./SwipeDeck";

// One person as a big rounded button, coloured when they're in (receipt items).
// 44px+ tall, and touch-action: manipulation stops two quick taps being read as
// a zoom.
export function PersonPill({
  name,
  on,
  noAlcohol,
  onToggle,
}: {
  name: string;
  on: boolean;
  noAlcohol: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`relative flex min-h-14 min-w-0 touch-manipulation flex-col items-center justify-center rounded-[28px] border-2 px-2.5 py-1.5 text-[15px] leading-[1.15] transition-colors ${
        on
          ? "border-primary bg-primary/30 font-semibold text-ink"
          : "border-line bg-surface text-muted"
      }`}
    >
      <span className="max-w-full text-center [overflow-wrap:anywhere]">{name}</span>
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
  swiping,
  onSwipeEnd,
}: {
  members: Member[];
  included: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  noAlcoholIds: string[]; // people to badge (empty when it isn't alcohol)
  note?: ReactNode;
  each: string | null; // formatted amount per person, once there is one
  swiping: boolean; // easter egg: choose people by swiping cards
  onSwipeEnd: () => void;
}) {
  const t = useT();
  const count = members.filter((m) => included[m.id]).length;
  const all = count === members.length;
  const none = count === 0;

  return (
    <div className="flex flex-col gap-2.5">
      <SplitHeader
        tone={all ? "done" : none ? "bad" : "partial"}
        progress={count / Math.max(1, members.length)}
        action={
          members.length > 1 && {
            label: all ? t("expForm.selectNone") : t("expForm.selectAll"),
            onClick: () => onChange(Object.fromEntries(members.map((m) => [m.id, !all]))),
          }
        }
      >
        <PeopleCount
          n={count}
          total={members.length}
          label={t("expForm.peopleCount", { n: count, total: members.length })}
        />
      </SplitHeader>
      {swiping && (
        <SwipeDeck
          members={byName(members)}
          noAlcoholIds={noAlcoholIds}
          onClose={onSwipeEnd}
          onDone={(next) => {
            onChange(next);
            onSwipeEnd();
          }}
        />
      )}

      {note}

      <SplitRows>
        {byName(members).map((m) => (
          <TickRow
            key={m.id}
            name={m.display_name}
            on={!!included[m.id]}
            onToggle={() => onChange({ ...included, [m.id]: !included[m.id] })}
          >
            {noAlcoholIds.includes(m.id) && (
              <NoAlcoholIcon size={20} title={t("members.noAlcoholShort")} className="shrink-0" />
            )}
          </TickRow>
        ))}
      </SplitRows>

      {none ? (
        <SplitFooter label={t("expForm.pickOne")} tone="bad" />
      ) : (
        each && <SplitFooter label={t("expForm.perPerson")} value={each} />
      )}
    </div>
  );
}
