import Link from "next/link";
import { formatMoney } from "@/lib/money";

const box =
  "flex min-w-0 flex-col gap-0.5 rounded-2xl border border-line bg-surface px-4 py-3";
const boxLabel = "text-xs font-semibold uppercase tracking-wide text-muted";

// Top of the expense page: title, then "my balance" and "my share / total".
export default function ExpenseHeader({
  groupId,
  groupName,
  description,
  date,
  balance,
  share,
  total,
  currency,
  converted,
  labels,
}: {
  groupId: string;
  groupName: string;
  description: string;
  date: string;
  balance: number; // what I paid minus my share, in cents
  share: number;
  total: number;
  currency: string;
  converted: string | null; // total in the group's currency, if different
  labels: { balance: string; share: string };
}) {
  const balanceText = (balance > 0 ? "+" : "") + formatMoney(balance, currency);
  const shareText = formatMoney(share, currency);
  // long amounts ("+1 234,56 CHF") get smaller so they stay inside the box
  const size =
    Math.max(balanceText.length, shareText.length) > 10 ? "text-lg" : "text-2xl";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
          <Link
            href={`/groups/${groupId}`}
            className="min-w-0 truncate transition-colors hover:underline active:text-ink"
          >
            ← {groupName}
          </Link>
          <span className="shrink-0">{date}</span>
        </div>
        <h1 className="break-words text-2xl font-extrabold tracking-tight">
          {description}
        </h1>
      </div>

      {/* same two boxes as the top of the group page */}
      <div className="grid grid-cols-2 gap-3">
        <div className={box}>
          <span className={boxLabel}>{labels.balance}</span>
          <span
            className={`${size} font-extrabold tabular-nums ${
              balance > 0 ? "text-pos" : balance < 0 ? "text-neg" : "text-ink"
            }`}
          >
            {balanceText}
          </span>
        </div>
        <div className={box}>
          <span className={boxLabel}>{labels.share}</span>
          <span className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
            <span className={`${size} font-extrabold`}>{shareText}</span>
            <span className="text-sm font-semibold text-muted">
              / {formatMoney(total, currency)}
            </span>
          </span>
          {converted && (
            <span className="text-xs text-muted">≈ {converted}</span>
          )}
        </div>
      </div>
    </div>
  );
}
