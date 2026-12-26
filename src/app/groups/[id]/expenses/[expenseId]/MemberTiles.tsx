import Avatar from "@/components/Avatar";
import { tileClass, YouBadge } from "@/components/mine";

// People and their amounts as two columns of small cards, like the balances on
// the group page: a long list of members stays short.
export default function MemberTiles({
  people,
  myId,
  youLabel,
}: {
  people: { id: string; name: string; amount: string; detail?: string }[];
  myId?: string; // this person's card is highlighted
  youLabel: string;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2">
      {people.map((p) => (
        <li
          key={p.id}
          // a single card (one payer) takes the full width
          className={`${tileClass(p.id === myId)} flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2 shadow-sm only:col-span-2 only:flex-row only:items-center only:justify-between only:gap-3`}
        >
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <Avatar name={p.name} size={24} />
            <span className="truncate">{p.name}</span>
            {p.id === myId && <YouBadge label={youLabel} />}
          </span>
          <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2">
            <span className="text-lg font-extrabold tabular-nums tracking-tight">{p.amount}</span>
            {p.detail && <span className="text-xs text-muted">{p.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
