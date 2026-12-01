"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import NewExpenseForm from "./NewExpenseForm";
import SettleForm from "../../settle/new/SettleForm";
import GiftForm from "./GiftForm";

type Member = { id: string; display_name: string };
type Mode = "expense" | "payment" | "gift";
import type { Payout } from "@/lib/payout";

// One entry point for "add an expense" and "record a payment", chosen with a
// toggle at the top so there's a single place to go from the group's + button.
export default function AddEntry({
  groupId,
  currency,
  activeMembers,
  allMembers,
  defaultPayer,
  canScan,
  categories,
  noAlcoholIds,
  payoutByMember,
  initialMode = "expense",
  prefill = {},
}: {
  groupId: string;
  currency: string;
  activeMembers: Member[];
  allMembers: Member[];
  defaultPayer?: string;
  canScan?: boolean;
  categories?: string[] | null;
  noAlcoholIds?: string[];
  payoutByMember: Record<string, Payout>;
  initialMode?: Mode;
  prefill?: { from?: string; to?: string; amount?: string };
}) {
  const t = useT();
  const [mode, setMode] = useState<Mode>(initialMode);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
        {(["expense", "payment", "gift"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              mode === m
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            {m === "expense"
              ? t("add.tabExpense")
              : m === "payment"
                ? t("add.tabPayment")
                : t("add.tabGift")}
          </button>
        ))}
      </div>

      {mode === "gift" ? (
        <GiftForm
          groupId={groupId}
          members={activeMembers}
          myMemberId={defaultPayer}
        />
      ) : mode === "expense" ? (
        <NewExpenseForm
          groupId={groupId}
          currency={currency}
          members={activeMembers}
          defaultPayer={defaultPayer}
          canScan={canScan}
          categories={categories}
          noAlcoholIds={noAlcoholIds}
        />
      ) : (
        <SettleForm
          groupId={groupId}
          currency={currency}
          members={allMembers}
          payoutByMember={payoutByMember}
          prefill={prefill}
        />
      )}
    </div>
  );
}
