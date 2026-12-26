"use client";

import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { ackDeletedExpenses, restoreExpense } from "@/app/groups/actions";
import { useT } from "@/lib/i18n/client";
import { formatMoney } from "@/lib/money";

export type DeletedExpense = {
  id: string;
  group_id: string;
  group_name: string;
  description: string;
  total_amount: number;
  currency: string;
  deleted_by_name: string | null;
};

type Answer = "restored" | "left";

// An alert, not a notice: no close button and no tapping outside. It goes away
// once each expense has been put back or knowingly left deleted.
export default function DeletedNoticeModal({ expenses }: { expenses: DeletedExpense[] }) {
  const t = useT();
  // Restoring refreshes the page data, which drops the expense from
  // `expenses`: keep our own list so its "put back" confirmation stays.
  const [items, setItems] = useState(expenses);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [open, setOpen] = useState(expenses.length > 0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  const fresh = expenses.filter((e) => !items.some((i) => i.id === e.id));
  if (fresh.length > 0) {
    // deleted while the app was open
    setItems(open ? [...items, ...fresh] : fresh);
    setOpen(true);
  }

  // no page scrolling behind the alert
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const allAnswered = items.every((e) => answers[e.id]);

  const restore = (e: DeletedExpense) => {
    setBusy(e.id);
    setError("");
    startTransition(async () => {
      const res = await restoreExpense(e.id, e.group_id);
      if (res.error) setError(res.error);
      else setAnswers((a) => ({ ...a, [e.id]: "restored" }));
      setBusy(null);
    });
  };

  const leave = (e: DeletedExpense) => {
    setError("");
    const next: Record<string, Answer> = { ...answers, [e.id]: "left" };
    setAnswers(next);
    if (items.every((i) => next[i.id])) setOpen(false);
    startTransition(() => ackDeletedExpenses([e.id]));
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="deleted-notice-title"
      aria-describedby="deleted-notice-intro"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-5 backdrop-blur-[3px]"
    >
      <div className="wn-in flex max-h-full w-full max-w-sm flex-col">
        <div className="alert-shake flex min-h-0 flex-col overflow-hidden rounded-3xl bg-bg shadow-2xl ring-4 ring-[#f5b833]">
          {/* same cream as the picture's own background, in dark mode too */}
          <div className="flex shrink-0 justify-center border-b-4 border-[#f5b833] bg-[#fafaf5] pt-4">
            <Image src="/beaver-alert.webp" alt="" width={596} height={470} priority className="h-40 w-auto" />
          </div>

          <div className="flex min-h-0 flex-col gap-3.5 p-5">
            <div className="flex flex-col gap-1 text-center">
              <h2 id="deleted-notice-title" className="text-xl font-extrabold leading-tight">
                {t("deleted.title")}
              </h2>
              <p id="deleted-notice-intro" className="leading-snug">
                {items.length > 1
                  ? t("deleted.introMany", { n: items.length })
                  : t("deleted.introOne")}
              </p>
            </div>

            <ul className="-mx-1 flex min-h-0 flex-col gap-2.5 overflow-y-auto p-1">
              {items.map((e) => (
                <li
                  key={e.id}
                  className="flex shrink-0 flex-col gap-3 rounded-xl bg-surface p-3.5 shadow-sm ring-1 ring-line/60"
                >
                  <div className="flex flex-col">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words font-semibold leading-snug">
                        {e.description}
                      </span>
                      <span className="shrink-0 text-lg font-extrabold tabular-nums">
                        {formatMoney(e.total_amount, e.currency)}
                      </span>
                    </div>
                    <span className="break-words text-sm text-muted">
                      {t("deleted.by", { name: e.deleted_by_name ?? t("common.somebody") })}
                    </span>
                    <span className="break-words text-sm text-muted">{e.group_name}</span>
                  </div>
                  {answers[e.id] ? (
                    <span
                      role="status"
                      className={`text-center font-bold ${
                        answers[e.id] === "restored" ? "text-pos" : "text-muted"
                      }`}
                    >
                      {answers[e.id] === "restored"
                        ? `✓ ${t("deleted.restored")}`
                        : t("deleted.left")}
                    </span>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => restore(e)}
                        className="min-h-12 rounded-xl bg-primary px-4 font-bold text-primary-ink hover:bg-primary-hover disabled:opacity-50"
                      >
                        {busy === e.id ? "…" : t("deleted.restore")}
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => leave(e)}
                        className="min-h-11 rounded-xl border border-line px-4 font-semibold text-neg hover:bg-neg-bg disabled:opacity-50"
                      >
                        {t("deleted.leave")}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {error && (
              <p role="alert" className="text-center text-sm text-neg">
                {error}
              </p>
            )}
            {allAnswered && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-12 rounded-xl border border-line bg-surface px-4 font-semibold text-ink hover:bg-surface-2"
              >
                {t("common.close")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
