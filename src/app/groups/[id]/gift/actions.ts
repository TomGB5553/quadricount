"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

// All gift-flow writes go through security-definer RPCs (see
// supabase/migrations/20261202100000_gift_flow.sql). Amounts are minor units.

function refresh(groupId: string) {
  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/balances");
}

// budget null = "I'll pass"
export async function answerGift(
  groupId: string,
  budget: number | null,
  canAdvance: boolean,
) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("gift_answer", {
    p_group_id: groupId,
    p_budget: budget,
    p_can_advance: canAdvance,
  });
  if (error) return { error: error.message };
  refresh(groupId);
  return { ok: true };
}

export async function confirmGiftPlan(groupId: string, perPerson: number, payer: string) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("gift_confirm_plan", {
    p_group_id: groupId,
    p_per_person: perPerson,
    p_payer: payer,
  });
  if (error) return { error: error.message };
  refresh(groupId);
  return { ok: true };
}

export async function markGiftBought(groupId: string, amount: number) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("gift_mark_bought", {
    p_group_id: groupId,
    p_amount: amount,
  });
  if (error) return { error: error.message };
  refresh(groupId);
  return { ok: true };
}

// "I've paid ✓": records the refund as a normal payment.
export async function markGiftRefunded(
  groupId: string,
  fromMember: string,
  toMember: string,
  amount: number,
  currency: string,
) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_settlement", {
    p_group_id: groupId,
    p_from_member: fromMember,
    p_to_member: toMember,
    p_amount: amount,
    p_currency: currency,
    p_settled_at: null,
    p_note: null,
  });
  if (error) return { error: error.message };
  refresh(groupId);
  return { ok: true };
}
