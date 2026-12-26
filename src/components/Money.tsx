import { splitMoney } from "@/lib/money";

// An amount meant to be glanced at: "40 €" when round, small cents otherwise.
// Where exact amounts matter (forms, settling up), use formatMoney instead.
export default function Money({
  amount,
  currency,
  muteCents = false,
}: {
  amount: number;
  currency: string;
  muteCents?: boolean;
}) {
  const { before, cents, after } = splitMoney(amount, currency);
  return (
    <span className="whitespace-nowrap tabular-nums">
      {before}
      {cents && (
        <span className={`text-[0.75em] font-semibold ${muteCents ? "text-muted" : ""}`}>
          {cents}
        </span>
      )}
      {after}
    </span>
  );
}
