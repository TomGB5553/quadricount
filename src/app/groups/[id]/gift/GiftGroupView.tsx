import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";
import {
  computeGroupBalances,
  settleUp,
  type ExpenseForBalance,
  type SettlementForBalance,
} from "@/lib/balances";
import { buildPayouts, type Payout } from "@/lib/payout";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { deleteGroup } from "../../actions";
import GiftFlow, { type GiftState } from "./GiftFlow";

type Member = {
  id: string;
  display_name: string;
  user_id: string | null;
  status: string;
  role?: string;
};

// A gift group gets its own, much simpler screen: survey -> plan -> buy ->
// refunds. No tabs, no categories, no opening balances.
export default async function GiftGroupView({
  group,
  members,
  expenses,
  settlements,
  isOwner = false,
}: {
  group: { id: string; name: string; default_currency: string };
  members: Member[];
  expenses: ExpenseForBalance[];
  settlements: SettlementForBalance[];
  isOwner?: boolean;
}) {
  const supabase = await createClient();
  const t = await getT();

  const { data: state, error } = await supabase.rpc("gift_state", {
    p_group_id: group.id,
  });
  if (error || !state) throw new Error(error?.message ?? "gift_state failed");
  const s = state as GiftState;

  const { net } = computeGroupBalances(expenses, settlements);
  const transfers = settleUp(net);

  // payout details of everyone who's owed something
  const creditorUserIds = members
    .filter((m) => transfers.some((tr) => tr.to === m.id) && m.user_id)
    .map((m) => m.user_id as string);
  const payoutByMember: Record<string, Payout> = {};
  if (creditorUserIds.length) {
    const [{ data: methodRows }, { data: noteRows }] = await Promise.all([
      supabase
        .from("payout_methods")
        .select("user_id, kind, value, label, position")
        .in("user_id", creditorUserIds),
      supabase
        .from("payout_details")
        .select("user_id, payment_note")
        .in("user_id", creditorUserIds),
    ]);
    const byUser = buildPayouts(methodRows, noteRows);
    for (const m of members) {
      if (m.user_id && byUser[m.user_id]) payoutByMember[m.id] = byUser[m.user_id];
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 p-6 pb-16">
      <div>
        <Link
          href="/balances"
          className="text-sm text-muted transition-colors hover:underline active:text-ink"
        >
          ← {t("nav.overall")}
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{group.name}</h1>
        <p className="text-sm text-muted">🔒 {t("gift.secretLine")}</p>
      </div>

      <GiftFlow
        groupId={group.id}
        currency={group.default_currency}
        state={s}
        names={Object.fromEntries(members.map((m) => [m.id, m.display_name]))}
        transfers={transfers}
        payoutByMember={payoutByMember}
      />

      {isOwner && (
        <div className="mt-4 border-t border-line pt-5">
          <form action={deleteGroup} className="flex flex-col gap-1">
            <input type="hidden" name="groupId" value={group.id} />
            <ConfirmSubmit
              confirm={t("group.deleteConfirm")}
              className="w-full rounded-2xl border border-neg py-3 text-sm font-bold text-neg hover:bg-surface-2 disabled:opacity-50"
            >
              {t("group.delete")}
            </ConfirmSubmit>
            <p className="text-xs text-muted">{t("group.deleteHint")}</p>
          </form>
        </div>
      )}
    </main>
  );
}
