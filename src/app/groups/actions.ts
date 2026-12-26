"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getFxRate } from "@/lib/fx";
import { getT } from "@/lib/i18n/server";
import type { TFn } from "@/lib/i18n/core";
import { buildSettlePlan } from "@/lib/settle-plan";
import { GROUP_TYPES, isCategory, isGroupType } from "@/lib/categories";
import { computeGroupBalances, settleUp } from "@/lib/balances";
import { parseMinor, serverToday } from "@/lib/amount";
import { isFrequency, nextOccurrence, type Frequency } from "@/lib/recurring";

const todayStr = () => serverToday();

// A Server Action: this function runs on the server when the form is submitted.
export async function createGroup(formData: FormData) {
  await requireUser();

  const name = String(formData.get("name") ?? "").trim();
  const currency = String(formData.get("currency") ?? "EUR").trim();
  const myName = String(formData.get("myName") ?? "").trim();
  const groupType = formData.get("groupType");

  if (!name) return;

  const supabase = await createClient();
  const { data: groupId, error } = await supabase.rpc("create_group", {
    p_name: name,
    p_default_currency: currency || "EUR",
  });
  if (error) throw new Error(error.message);

  // Set the owner's name for this group (defaults to the profile name otherwise).
  if (myName) {
    await supabase.rpc("update_my_group_name", {
      p_group_id: groupId as string,
      p_display_name: myName,
    });
  }

  // Optional: picking a group type turns categories on with its preset list.
  if (isGroupType(groupType)) {
    await supabase.rpc("set_group_categories", {
      p_group_id: groupId as string,
      p_group_type: groupType,
      p_categories: [...GROUP_TYPES[groupType].categories],
    });
  }

  redirect(`/groups/${groupId}`);
}

// "Gift" tab: copy this group's members minus the recipients into a new
// gift group, then open it (survey -> plan -> refunds).
export async function createSubgroup(
  parentId: string,
  excludedMemberIds: string[],
  name: string,
) {
  await requireUser();
  const supabase = await createClient();
  const { data: groupId, error } = await supabase.rpc("create_subgroup", {
    p_parent_id: parentId,
    p_name: name.trim().slice(0, 100) || "🎁",
    p_excluded_member_ids: excludedMemberIds,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/balances");
  redirect(`/groups/${groupId}`);
}

// Turn categories on later (from the Expenses tab's category filter).
export async function enableGroupCategories(groupId: string, groupType: string) {
  await requireUser();
  if (!isGroupType(groupType)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_group_categories", {
    p_group_id: groupId,
    p_group_type: groupType,
    p_categories: [...GROUP_TYPES[groupType].categories],
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/groups/${groupId}`);
}

// Parse a user-typed amount like "12.34" or "12,34" into integer minor units.
function toMinorUnits(raw: string, t: TFn): number {
  const minor = parseMinor(raw);
  if (!Number.isFinite(minor) || minor <= 0) throw new Error(t("err.validAmount"));
  return minor;
}

// Shared parsing/validation for the create and edit expense forms.
function readExpenseForm(formData: FormData, t: TFn) {
  const groupId = String(formData.get("groupId") ?? "");
  const expenseId = String(formData.get("expenseId") ?? "") || null;
  const description = String(formData.get("description") ?? "").trim();
  const amount = toMinorUnits(String(formData.get("amount") ?? ""), t);
  const spentAt = String(formData.get("spentAt") ?? "") || null;
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const rawCategory = formData.get("category");
  // undefined = the form had no category field (leave the stored value alone)
  const category =
    rawCategory === null ? undefined : isCategory(rawCategory) ? rawCategory : null;

  let payers: { member_id: string; amount: number }[];
  let components: unknown;
  try {
    payers = JSON.parse(String(formData.get("payers") ?? "[]"));
    components = JSON.parse(String(formData.get("components") ?? "[]"));
  } catch {
    throw new Error(t("err.readSplit"));
  }
  payers = payers.filter((p) => p && p.member_id && p.amount > 0);

  if (!groupId || !description) throw new Error(t("err.fillDescription"));
  if (payers.length === 0) throw new Error(t("err.recordWhoPaid"));
  if (!Array.isArray(components) || components.length === 0) {
    throw new Error(t("err.addSplit"));
  }

  const payerSum = payers.reduce((s, p) => s + p.amount, 0);
  if (payerSum !== amount) {
    throw new Error(
      t("expForm.payerMismatch", {
        paid: (payerSum / 100).toFixed(2),
        total: (amount / 100).toFixed(2),
      }),
    );
  }

  return { groupId, expenseId, description, amount, spentAt, currency, category, payers, components };
}

export async function createExpense(formData: FormData) {
  await requireUser();
  const f = readExpenseForm(formData, await getT());

  const supabase = await createClient();
  const { data: expenseId, error } = await supabase.rpc(
    "create_expense_with_splits",
    {
      p_group_id: f.groupId,
      p_description: f.description,
      p_total_amount: f.amount,
      p_currency: f.currency || null,
      p_spent_at: f.spentAt,
      p_payers: f.payers,
      p_components: f.components,
    },
  );

  if (error) throw new Error(error.message);

  if (f.category) {
    await supabase.rpc("set_expense_category", {
      p_expense_id: expenseId as string,
      p_category: f.category,
    });
  }

  await lockFxRate(
    supabase,
    "expenses",
    expenseId as string,
    f.groupId,
    f.currency,
    f.spentAt,
  );

  // "Repeat": save a template; later copies are created by runDueRecurring()
  const repeat = formData.get("repeat");
  if (isFrequency(repeat)) {
    const start = f.spentAt ?? todayStr();
    const { data: rec, error: recErr } = await supabase.from("recurring_expenses").insert({
      group_id: f.groupId,
      description: f.description,
      total_amount: f.amount,
      currency: f.currency || null,
      category: f.category ?? null,
      payers: f.payers,
      components: f.components,
      frequency: repeat,
      anchor_day: Number(start.slice(8, 10)),
      next_date: nextOccurrence(start, repeat, Number(start.slice(8, 10))),
    }).select("id").single();
    if (recErr) throw new Error(recErr.message);
    await supabase.rpc("set_expense_recurring", {
      p_expense_id: expenseId as string,
      p_recurring_id: rec.id,
    });
  }

  redirect(`/groups/${f.groupId}`);
}

/**
 * Create every recurring expense that has come due in this group (called when
 * the group page loads). Each step "claims" an occurrence by moving next_date
 * forward only if nobody else did first, so two people opening the group at
 * the same moment never create the same rent twice.
 */
export async function runDueRecurring(groupId: string) {
  const supabase = await createClient();
  const today = todayStr();
  const { data: due } = await supabase
    .from("recurring_expenses")
    .select("id, description, total_amount, currency, category, payers, components, frequency, anchor_day, next_date")
    .eq("group_id", groupId)
    .is("stopped_at", null)
    .lte("next_date", today);

  let created = 0;
  for (const r of due ?? []) {
    const freq = r.frequency as Frequency;
    let date = r.next_date as string;
    // safety cap: at most a year's worth of catch-up per load
    for (let i = 0; i < 60 && date <= today; i++) {
      const next = nextOccurrence(date, freq, r.anchor_day);
      const { data: claimed } = await supabase
        .from("recurring_expenses")
        .update({ next_date: next })
        .eq("id", r.id)
        .eq("next_date", date)
        .select("id");
      if (!claimed || claimed.length === 0) break; // someone else got it

      const { data: expenseId, error } = await supabase.rpc("create_expense_with_splits", {
        p_group_id: groupId,
        p_description: r.description,
        p_total_amount: r.total_amount,
        p_currency: r.currency,
        p_spent_at: date,
        p_payers: r.payers,
        p_components: r.components,
      });
      if (error) {
        // e.g. a member in the template was removed: put the date back and stop
        await supabase.from("recurring_expenses").update({ next_date: date }).eq("id", r.id);
        console.error("recurring expense failed", r.id, error.message);
        break;
      }
      await supabase.rpc("set_expense_recurring", {
        p_expense_id: expenseId as string,
        p_recurring_id: r.id,
      });
      if (r.category) {
        await supabase.rpc("set_expense_category", {
          p_expense_id: expenseId as string,
          p_category: r.category,
        });
      }
      await lockFxRate(supabase, "expenses", expenseId as string, groupId, r.currency ?? "", date);
      created++;
      date = next;
    }
  }
  return created;
}

export async function stopRecurring(formData: FormData) {
  await requireUser();
  const id = String(formData.get("recurringId") ?? "");
  const groupId = String(formData.get("groupId") ?? "");
  const supabase = await createClient();
  // soft stop: past expenses keep their 🔁 link
  const { error } = await supabase
    .from("recurring_expenses")
    .update({ stopped_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/groups/${groupId}`);
}

export async function updateExpense(formData: FormData) {
  await requireUser();
  const t = await getT();
  const f = readExpenseForm(formData, t);
  if (!f.expenseId) throw new Error(t("err.missingExpense"));

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_expense_with_splits", {
    p_expense_id: f.expenseId,
    p_description: f.description,
    p_total_amount: f.amount,
    p_currency: f.currency || null,
    p_spent_at: f.spentAt,
    p_payers: f.payers,
    p_components: f.components,
  });

  if (error) throw new Error(error.message);

  if (f.category !== undefined) {
    await supabase.rpc("set_expense_category", {
      p_expense_id: f.expenseId,
      p_category: f.category,
    });
  }

  await lockFxRate(
    supabase,
    "expenses",
    f.expenseId,
    f.groupId,
    f.currency,
    f.spentAt,
  );

  redirect(`/groups/${f.groupId}/expenses/${f.expenseId}`);
}

export async function deleteExpense(formData: FormData) {
  await requireUser();
  const groupId = String(formData.get("groupId") ?? "");
  const expenseId = String(formData.get("expenseId") ?? "");
  if (!groupId || !expenseId) throw new Error((await getT())("err.invalidRequest"));

  const supabase = await createClient();
  // Hidden rather than erased: whoever added it is told and can put it back.
  const { error } = await supabase.rpc("delete_expense", { p_expense_id: expenseId });
  // "not found" = someone else just deleted it: nothing left to do
  if (error && !/expense not found/.test(error.message)) throw new Error(error.message);

  redirect(`/groups/${groupId}`);
}

// Put back an expense I added that someone else deleted.
export async function restoreExpense(
  expenseId: string,
  groupId: string,
): Promise<{ error: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_expense", { p_expense_id: expenseId });
  if (error) {
    const t = await getT();
    return {
      error: t(/archived/.test(error.message) ? "deleted.errArchived" : "deleted.errRestore"),
    };
  }

  // the rate was reset if the group changed currency in the meantime
  const { data: e } = await supabase
    .from("expenses")
    .select("currency, spent_at, fx_rate_to_group_currency")
    .eq("id", expenseId)
    .maybeSingle();
  if (e && Number(e.fx_rate_to_group_currency) === 1) {
    await lockFxRate(supabase, "expenses", expenseId, groupId, e.currency, e.spent_at);
  }

  revalidatePath("/", "layout");
  return { error: "" };
}

// "OK" on the deleted-expenses popup: don't mention these again.
export async function ackDeletedExpenses(ids: string[]) {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("ack_deleted_expenses", { p_ids: ids });
}

// For a foreign-currency expense/settlement, look up the conversion rate to the
// group's default currency (on the transaction date) and store it on the row.
async function lockFxRate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  table: "expenses" | "settlements",
  rowId: string,
  groupId: string,
  currency: string,
  date: string | null,
) {
  const { data: group } = await supabase
    .from("groups")
    .select("default_currency")
    .eq("id", groupId)
    .single();
  const groupCurrency = group?.default_currency;
  const rowCurrency = currency || groupCurrency;
  if (!groupCurrency || !rowCurrency || rowCurrency === groupCurrency) return;

  const rate = await getFxRate(rowCurrency, groupCurrency, date ?? todayStr());
  if (rate !== 1) {
    await supabase
      .from(table)
      .update({ fx_rate_to_group_currency: rate })
      .eq("id", rowId);
  }
}

export async function updateGroup(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();

  if (!groupId || !name)
    throw new Error((await getT())("err.groupNeedsName"));

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_group", {
    p_group_id: groupId,
    p_name: name,
    p_description: description,
    p_default_currency: currency || null,
  });
  if (error) throw new Error(error.message);

  redirect(`/groups/${groupId}`);
}

// Record a payment in every shared group at once, clearing your position with
// one person everywhere. Each group is settled in its own currency; the plan
// is recomputed here so what gets recorded is always current.
export async function settleUpEverywhere(formData: FormData) {
  const user = await requireUser();
  const otherUserId = String(formData.get("userId") ?? "");
  if (!otherUserId) return;

  const supabase = await createClient();
  const t = await getT();
  const plan = await buildSettlePlan(user.id, otherUserId);
  const today = todayStr();

  for (const line of plan) {
    const { error } = await supabase.rpc("record_settlement", {
      p_group_id: line.groupId,
      p_from_member: line.fromMemberId,
      p_to_member: line.toMemberId,
      p_amount: line.amount,
      p_currency: line.currency,
      p_settled_at: today,
      p_note: t("settleAll.note"),
    });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/", "layout");
  redirect("/balances");
}

export async function archiveGroup(formData: FormData) {
  await requireUser();
  const t = await getT();
  const sourceGroup = String(formData.get("sourceGroup") ?? "");
  const targetGroup = String(formData.get("targetGroup") ?? "");
  if (!sourceGroup) return;

  const supabase = await createClient();
  const [{ data: expenses }, { data: settlements }] = await Promise.all([
    supabase
      .from("expenses")
      .select(
        "total_amount, currency, fx_rate_to_group_currency, expense_payers(member_id, amount), expense_allocations(member_id, amount)",
      )
      .eq("group_id", sourceGroup),
    supabase
      .from("settlements")
      .select("from_member, to_member, amount, currency, fx_rate_to_group_currency")
      .eq("group_id", sourceGroup),
  ]);
  const debts = settleUp(computeGroupBalances(expenses ?? [], settlements ?? []).net)
    .map((d) => ({ ...d, amount: Math.round(d.amount) }))
    .filter((d) => d.amount > 0);

  if (debts.length > 0) {
    if (!targetGroup) throw new Error(t("err.pickTargetGroup"));
    if (targetGroup === sourceGroup) throw new Error(t("err.pickDifferentGroup"));
    const target = (id: string) => String(formData.get(`map_${id}`) ?? "");
    for (const d of debts) {
      if (!target(d.from) || !target(d.to)) throw new Error(t("err.chooseOwesWhom"));
      if (target(d.from) === target(d.to)) throw new Error(t("err.transferTwoPeople"));
    }
    for (const d of debts) {
      const { error } = await supabase.rpc("transfer_balance", {
        p_source_group: sourceGroup,
        p_target_group: targetGroup,
        p_src_from: d.from,
        p_src_to: d.to,
        p_tgt_from: target(d.from),
        p_tgt_to: target(d.to),
        p_amount: d.amount,
        p_note: null,
      });
      if (error) throw new Error(error.message);
    }
  }

  const { error } = await supabase.rpc("set_group_archived", {
    p_group_id: sourceGroup,
    p_archived: true,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
  redirect("/balances");
}

export async function deleteGroup(formData: FormData) {
  await requireUser();
  const groupId = String(formData.get("groupId") ?? "");
  if (!groupId) return;
  const supabase = await createClient();
  // owner-only RPC: clears expenses + settlements, then the group (members,
  // invitations, transfers and gift data cascade)
  const { error } = await supabase.rpc("delete_group", { p_group_id: groupId });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/balances");
}

export async function unarchiveGroup(formData: FormData) {
  await requireUser();
  const groupId = String(formData.get("groupId") ?? "");
  if (!groupId) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_group_archived", {
    p_group_id: groupId,
    p_archived: false,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect(`/groups/${groupId}`);
}

export async function transferBalance(formData: FormData) {
  await requireUser();
  const t = await getT();

  const sourceGroup = String(formData.get("sourceGroup") ?? "");
  const targetGroup = String(formData.get("targetGroup") ?? "");
  const srcFrom = String(formData.get("srcFrom") ?? "");
  const srcTo = String(formData.get("srcTo") ?? "");
  const tgtFrom = String(formData.get("tgtFrom") ?? "");
  const tgtTo = String(formData.get("tgtTo") ?? "");
  const amount = toMinorUnits(String(formData.get("amount") ?? ""), t);
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!sourceGroup || !targetGroup)
    throw new Error(t("err.pickTargetGroup"));
  if (targetGroup === sourceGroup) {
    throw new Error(t("err.pickDifferentGroup"));
  }
  if (!srcFrom || !srcTo || !tgtFrom || !tgtTo) {
    throw new Error(t("err.chooseOwesWhom"));
  }
  if (srcFrom === srcTo || tgtFrom === tgtTo) {
    throw new Error(t("err.transferTwoPeople"));
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_balance", {
    p_source_group: sourceGroup,
    p_target_group: targetGroup,
    p_src_from: srcFrom,
    p_src_to: srcTo,
    p_tgt_from: tgtFrom,
    p_tgt_to: tgtTo,
    p_amount: amount,
    p_note: note,
  });

  if (error) throw new Error(error.message);

  redirect(`/groups/${sourceGroup}`);
}

export async function setMemberStatus(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!groupId || !memberId || !["active", "inactive"].includes(status)) {
    throw new Error((await getT())("err.invalidRequest"));
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_status", {
    p_member_id: memberId,
    p_status: status,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/groups/${groupId}`);
}

export async function mergeMembers(
  _prev: { error: string },
  formData: FormData,
): Promise<{ error: string }> {
  await requireUser();
  const groupId = String(formData.get("groupId") ?? "");
  const keep = String(formData.get("keep") ?? "");
  const remove = String(formData.get("remove") ?? "");
  if (!groupId || !keep || !remove) {
    return { error: (await getT())("err.invalidRequest") };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("merge_members", {
    p_group_id: groupId,
    p_keep: keep,
    p_remove: remove,
  });
  if (error) return { error: error.message };

  revalidatePath(`/groups/${groupId}`);
  return { error: "" };
}

export async function deleteSettlement(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const settlementId = String(formData.get("settlementId") ?? "");
  if (!groupId || !settlementId) return;

  const supabase = await createClient();
  // RLS lets the creator or a group owner delete; the source guard stops this
  // from touching the paired settlements a group transfer creates.
  const { error } = await supabase
    .from("settlements")
    .delete()
    .eq("id", settlementId)
    .eq("source", "manual_payment");
  if (error) throw new Error(error.message);

  revalidatePath(`/groups/${groupId}`);
}

export async function updateMyGroupName(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const name = String(formData.get("displayName") ?? "").trim();
  if (!groupId || !name) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_group_name", {
    p_group_id: groupId,
    p_display_name: name,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/groups/${groupId}`);
}

export async function setMemberNoAlcohol(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const noAlcohol = formData.get("noAlcohol") === "on";
  if (!groupId || !memberId) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_no_alcohol", {
    p_member_id: memberId,
    p_no_alcohol: noAlcohol,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/groups/${groupId}`);
}

export async function recordSettlement(formData: FormData) {
  await requireUser();
  const t = await getT();

  const groupId = String(formData.get("groupId") ?? "");
  const fromMember = String(formData.get("fromMember") ?? "");
  const toMember = String(formData.get("toMember") ?? "");
  const amount = toMinorUnits(String(formData.get("amount") ?? ""), t);
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const settledAt = String(formData.get("settledAt") ?? "") || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!groupId || !fromMember || !toMember) {
    throw new Error(t("err.pickPaidReceived"));
  }
  if (fromMember === toMember) {
    throw new Error(t("err.paymentTwoPeople"));
  }

  const supabase = await createClient();
  const { data: settlementId, error } = await supabase.rpc("record_settlement", {
    p_group_id: groupId,
    p_from_member: fromMember,
    p_to_member: toMember,
    p_amount: amount,
    p_currency: currency || null,
    p_settled_at: settledAt,
    p_note: note,
  });

  if (error) throw new Error(error.message);

  await lockFxRate(
    supabase,
    "settlements",
    settlementId as string,
    groupId,
    currency,
    settledAt,
  );

  // Back to the Balances tab so the payer sees the updated numbers.
  redirect(`/groups/${groupId}?tab=balances&paid=1`);
}

export async function addMember(formData: FormData) {
  await requireUser();

  const groupId = String(formData.get("groupId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!groupId || !name) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_group_member", {
    p_group_id: groupId,
    p_display_name: name,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/groups/${groupId}`);
}

export type Contact = {
  user_id: string;
  display_name: string;
  username: string | null;
  shared_groups: number;
};

// People from the caller's other groups who aren't in this one yet.
export async function getContacts(groupId: string): Promise<Contact[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_contacts", {
    p_group_id: groupId,
  });
  if (error) return [];
  return (data ?? []) as Contact[];
}

// Add a contact (linked to their account), optionally onto an open spot.
export async function addContact(
  groupId: string,
  userId: string,
  memberId: string | null,
): Promise<{ error: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_contact_to_group", {
    p_group_id: groupId,
    p_user_id: userId,
    p_member_id: memberId ?? undefined,
  });
  if (error) return { error: error.message };
  revalidatePath(`/groups/${groupId}`);
  return { error: "" };
}

// Opening balances for a brand-new group (e.g. carried over from another
// app). Balances are always derived from the ledger, so this records ONE
// entry: people who get money back are the "payers", people who owe are the
// exact-split participants. Only allowed while the group is still empty.
export async function setOpeningBalances(formData: FormData) {
  await requireUser();
  const t = await getT();
  const groupId = String(formData.get("groupId") ?? "");
  if (!groupId) throw new Error(t("err.invalidRequest"));

  const supabase = await createClient();
  const [{ count: nExpenses }, { count: nSettlements }, { data: members }] =
    await Promise.all([
      supabase
        .from("expenses")
        .select("id", { count: "exact", head: true })
        .eq("group_id", groupId),
      supabase
        .from("settlements")
        .select("id", { count: "exact", head: true })
        .eq("group_id", groupId),
      supabase.from("group_members").select("id").eq("group_id", groupId),
    ]);
  if ((nExpenses ?? 0) > 0 || (nSettlements ?? 0) > 0) {
    throw new Error(t("opening.errNotEmpty"));
  }

  const payers: { member_id: string; amount: number }[] = [];
  const entries: { member_id: string; exact_amount: number }[] = [];
  for (const m of members ?? []) {
    const raw = String(formData.get(`bal_${m.id}`) ?? "").trim();
    if (!raw) continue;
    const minor = parseMinor(raw);
    if (!Number.isFinite(minor)) throw new Error(t("err.validAmount"));
    if (minor > 0) payers.push({ member_id: m.id, amount: minor });
    else if (minor < 0) entries.push({ member_id: m.id, exact_amount: -minor });
  }

  const owed = payers.reduce((s, p) => s + p.amount, 0);
  const owes = entries.reduce((s, e) => s + e.exact_amount, 0);
  if (owed === 0 && owes === 0) throw new Error(t("opening.errNone"));
  if (owed !== owes) {
    throw new Error(
      t("opening.errUnbalanced", {
        diff: (Math.abs(owed - owes) / 100).toFixed(2),
      }),
    );
  }

  const { error } = await supabase.rpc("create_expense_with_splits", {
    p_group_id: groupId,
    p_description: t("opening.expenseTitle"),
    p_total_amount: owed,
    p_currency: null,
    p_spent_at: todayStr(),
    p_payers: payers,
    p_components: [{ method: "exact", basis: "remainder", entries }],
  });
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
  redirect(`/groups/${groupId}`);
}

// The group's reusable invite token, created on first use. Called when the
// Members tab expands the invite link; returns the error instead of throwing
// so the message survives the server-action boundary in production.
export async function getGroupInviteToken(
  groupId: string,
): Promise<{ token?: string; error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_group_invite", {
    p_group_id: groupId,
  });
  if (error) return { error: error.message };
  return { token: data as string };
}

// "Not now" on the archive suggestion: snooze it (30 days, then every 90).
export async function dismissArchivePrompt(formData: FormData) {
  await requireUser();
  const groupId = String(formData.get("groupId") ?? "");
  if (!groupId) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_archive_prompt", {
    p_group_id: groupId,
    p_reset: formData.get("reset") === "1",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/balances");
}
