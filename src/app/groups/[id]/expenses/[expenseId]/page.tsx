import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/date";
import { EXPENSE_SELECT, type FullExpense } from "@/lib/expense";
import { getT, getLocale } from "@/lib/i18n/server";
import { deleteExpense } from "../../../actions";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import ExpenseHeader from "./ExpenseHeader";
import MemberTiles from "./MemberTiles";

export default async function ExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string; expenseId: string }>;
}) {
  const { id, expenseId } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const t = await getT();
  const locale = await getLocale();

  const methodLabel: Record<string, string> = {
    equal: t("expDetail.methodEqual"),
    exact: t("expDetail.methodExact"),
    percentage: t("expDetail.methodPercentage"),
    shares: t("expDetail.methodShares"),
  };

  const { data: expense } = await supabase
    .from("expenses")
    .select(EXPENSE_SELECT)
    .eq("id", expenseId)
    .maybeSingle<FullExpense>();
  if (!expense || expense.group_id !== id) notFound();

  const [{ data: group }, { data: members }] = await Promise.all([
    supabase
      .from("groups")
      .select("id, name, default_currency")
      .eq("id", id)
      .single(),
    supabase
      .from("group_members")
      .select("id, display_name, user_id, role")
      .eq("group_id", id),
  ]);

  const nameOf = (memberId: string) =>
    members?.find((m) => m.id === memberId)?.display_name ?? t("common.somebody");
  // Any member of the group can edit an expense (the ledger is shared);
  // deleting stays with whoever added it, or the group owner.
  const isMember = !!members?.some((m) => m.user_id === user.id);
  const isOwner = !!members?.some(
    (m) => m.user_id === user.id && m.role === "owner",
  );
  const canEdit = isMember;
  const canDelete = expense.created_by === user.id || isOwner;

  const cur = expense.currency;
  const gc = group?.default_currency ?? cur;
  const converted =
    cur !== gc
      ? formatMoney(
          Math.round(expense.total_amount * (expense.fx_rate_to_group_currency || 1)),
          gc,
        )
      : null;

  const myMemberId = members?.find((m) => m.user_id === user.id)?.id;
  const myPaid = expense.expense_payers
    .filter((p) => p.member_id === myMemberId)
    .reduce((s, p) => s + p.amount, 0);
  const myShare = expense.expense_allocations
    .filter((a) => a.member_id === myMemberId)
    .reduce((s, a) => s + a.amount, 0);

  const components = [...expense.expense_split_components].sort(
    (a, b) => a.seq - b.seq,
  );
  // "25 %", "2 shares" or an exact amount: what was typed for this person
  const entryText = (
    method: string,
    en: FullExpense["expense_split_components"][number]["expense_split_entries"][number],
  ) =>
    method === "exact"
      ? formatMoney(en.exact_amount ?? 0, cur)
      : method === "percentage"
        ? `${en.percent} %`
        : method === "shares"
          ? `${en.weight} ${en.weight === 1 ? t("expDetail.share") : t("expDetail.shares")}`
          : "";

  // One part split by % or shares: that goes on each person's card. Several
  // parts are listed one by one above the cards instead.
  const single = components.length === 1 ? components[0] : null;
  const detailOf = (memberId: string) => {
    if (single?.method !== "percentage" && single?.method !== "shares") return undefined;
    const en = single.expense_split_entries.find((x) => x.member_id === memberId);
    return en && entryText(single.method, en);
  };

  const tiles = (rows: { member_id: string; amount: number }[]) =>
    rows
      .map((x) => ({ ...x, name: nameOf(x.member_id) }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
      .map((x) => ({ id: x.member_id, name: x.name, amount: formatMoney(x.amount, cur) }));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 p-5">
      <ExpenseHeader
        groupId={id}
        groupName={group?.name ?? ""}
        description={expense.description}
        date={formatDate(expense.spent_at, locale)}
        balance={myPaid - myShare}
        share={myShare}
        total={expense.total_amount}
        currency={cur}
        converted={converted}
        labels={{ balance: t("group.myBalance"), share: t("expDetail.myShare") }}
      />

      <section className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold text-muted">
          {t("expDetail.paidBy")}
        </h2>
        <MemberTiles people={tiles(expense.expense_payers)} />
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold text-muted">
          {t("expDetail.split")}
        </h2>

        {/* several parts: how each one was split */}
        {components.length > 1 &&
          components.map((c, idx) => (
            <div
              key={c.id}
              className="flex flex-col gap-1 rounded-xl border border-line bg-surface-2 p-3 text-sm"
            >
              <div className="text-xs text-muted">
                {`${t("expForm.part", { n: idx + 1 })} · `}
                {methodLabel[c.method] ?? c.method}
                {c.basis === "fixed_amount" &&
                  t("expDetail.covers", {
                    amount: formatMoney(c.amount ?? 0, cur),
                  })}
              </div>
              <ul className="flex flex-col gap-0.5">
                {c.expense_split_entries.map((en) => (
                  <li key={en.member_id} className="flex justify-between">
                    <span>{nameOf(en.member_id)}</span>
                    <span className="text-muted">
                      {entryText(c.method, en)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

        <MemberTiles
          people={tiles(expense.expense_allocations).map((p) => ({
            ...p,
            detail: detailOf(p.id),
          }))}
        />
      </section>

      {canDelete && (
        <form action={deleteExpense} className="self-center">
          <input type="hidden" name="groupId" value={id} />
          <input type="hidden" name="expenseId" value={expenseId} />
          <ConfirmSubmit
            confirm={t("expense.deleteConfirm")}
            className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-medium text-neg disabled:opacity-50"
            pendingText={t("common.deleting")}
          >
            {t("common.delete")}
          </ConfirmSubmit>
        </form>
      )}

      {/* floating like the group page's + button: always in reach */}
      {canEdit && (
        <>
          <div className="h-20 shrink-0" />
          <div
            aria-hidden
            className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 bg-gradient-to-t from-bg via-bg/85 to-transparent"
          />
          <Link
            href={`/groups/${id}/expenses/${expenseId}/edit`}
            className="snow-cap snow-cap-wide fixed bottom-6 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-8 py-3.5 text-base font-bold text-primary-ink shadow-xl shadow-primary/40 ring-4 ring-bg transition-transform hover:bg-primary-hover active:scale-95"
          >
            {t("common.edit")}
          </Link>
        </>
      )}
    </main>
  );
}
