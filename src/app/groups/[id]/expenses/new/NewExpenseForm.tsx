"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { CURRENCIES } from "@/lib/currencies";
import SubmitButton from "@/components/SubmitButton";
import NoAlcoholIcon from "@/components/NoAlcoholIcon";
import PeoplePicker, { PersonPill } from "./PeoplePicker";
import ReceiptScanButton from "./ReceiptScanButton";
import {
  reconcile,
  type ReconciledItem,
  type ReconcileNote,
} from "@/lib/receipt/reconcile";
import type { ParsedReceipt } from "@/lib/receipt/types";
import { useT } from "@/lib/i18n/client";
import type { TFn } from "@/lib/i18n/core";
import { createExpense, updateExpense } from "../../../actions";
import { isAlcohol } from "@/lib/alcohol";
import { calcAmount, isCalculation, localToday, parseAmount, parseMinor } from "@/lib/amount";
import { CATEGORIES, guessCategory, isCategory, type CategoryKey } from "@/lib/categories";

type Member = { id: string; display_name: string };
type Method = "equal" | "exact" | "percentage" | "shares";

type Part = {
  key: string;
  method: Method;
  amount: string; // how much of the total this part covers (multi-part only)
  included: Record<string, boolean>; // equal
  values: Record<string, string>; // exact / percentage / shares
  // exact / percentage: people whose value was typed by hand. Everyone else is
  // re-balanced automatically so the part still adds up.
  locked?: Record<string, boolean>;
};

export type ExpenseInitial = {
  description: string;
  category?: string | null;
  amount: string;
  currency: string;
  spentAt: string;
  payMode: "single" | "split";
  singlePayer: string;
  payerAmounts: Record<string, string>;
  parts: Omit<Part, "key" | "locked">[];
};

// "12.34" / "12,34" -> 1234 minor units; invalid -> 0
function toMinor(raw: string): number {
  const n = parseMinor(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function toNum(raw: string): number {
  const n = parseAmount(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const METHODS: Method[] = ["equal", "exact", "percentage", "shares"];
const methodLabel = (t: TFn, m: Method) =>
  m === "exact"
    ? t("expForm.methodExact")
    : m === "percentage"
      ? t("expForm.methodPercent")
      : m === "shares"
        ? t("expForm.methodShares")
        : t("expForm.methodEqual");

// Phone number pads have no + or ×, so the amount field brings its own keys.
const CALC_KEYS = [
  { op: "+", label: "expForm.calcPlus" },
  { op: "−", label: "expForm.calcMinus" },
  { op: "×", label: "expForm.calcTimes" },
  { op: "÷", label: "expForm.calcDivide" },
  { op: "=", label: "expForm.calcEquals" },
] as const;

// "20+30" -> "50". Plain amounts, and sums that don't give a positive result,
// are left exactly as typed.
function resolveCalc(raw: string): string {
  if (!isCalculation(raw)) return raw;
  const minor = Math.round(calcAmount(raw) * 100);
  if (!Number.isFinite(minor) || minor <= 0) return raw;
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}

// The keyboard's Next / Enter key jumps to the next box you can type in,
// skipping menus, buttons and locked fields. In the last box it keeps its
// normal behaviour (submit).
function focusNextField(e: React.KeyboardEvent<HTMLFormElement>) {
  if (e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing) return;
  const typable = Array.from(
    e.currentTarget.querySelectorAll<HTMLInputElement>(
      'input:not([type]), input[type="text"]',
    ),
  ).filter((el) => !el.readOnly && !el.disabled);
  const at = typable.indexOf(e.target as HTMLInputElement);
  const next = typable[at + 1];
  if (at === -1 || !next) return;
  e.preventDefault();
  next.focus();
  next.select();
}

export default function NewExpenseForm({
  groupId,
  currency,
  members,
  expenseId,
  initial,
  defaultPayer,
  canScan,
  categories,
  noAlcoholIds,
}: {
  groupId: string;
  currency: string;
  members: Member[];
  expenseId?: string;
  initial?: ExpenseInitial;
  defaultPayer?: string;
  canScan?: boolean;
  categories?: string[] | null; // null/empty = categories off for this group
  noAlcoholIds?: string[]; // members who don't drink: unticked on alcohol (new expenses only)
}) {
  const t = useT();
  const isEdit = !!expenseId;
  const today = localToday();

  const [description, setDescription] = useState(initial?.description ?? "");
  const [spentAt, setSpentAt] = useState(initial?.spentAt ?? today);
  const [amount, setAmount] = useState(initial?.amount ?? "");
  // The + − × ÷ = keys appear on first use of the field, then stay put: hiding
  // them on blur would move the buttons below just as they're being tapped.
  const [calcOpen, setCalcOpen] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const pressCalcKey = (op: string) => {
    amountRef.current?.focus();
    setAmount((a) => {
      if (op === "=") return resolveCalc(a);
      const typed = a.replace(/[\s+\-−–*×x/÷]+$/i, "");
      return typed && typed + op;
    });
  };
  const [currencyCode, setCurrencyCode] = useState(initial?.currency ?? currency);

  // Category: a manual pick wins; otherwise follow the keyword guess as you type.
  const catList = (categories ?? []).filter(isCategory);
  const [pickedCategory, setPickedCategory] = useState<CategoryKey | null>(
    isCategory(initial?.category) && catList.includes(initial.category)
      ? initial.category
      : null,
  );
  const guessedCategory = useMemo(
    () => guessCategory(description, catList),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [description, categories],
  );
  const category = pickedCategory ?? guessedCategory;

  // Items read off a scanned receipt, and who shares each one (by item index).
  const [receiptItems, setReceiptItems] = useState<(ReconciledItem & { manual?: boolean })[] | null>(null);
  const [receiptNote, setReceiptNote] = useState<ReconcileNote | null>(null);

  const money2 = (minor: number) => (minor / 100).toFixed(2);
  function noteText(note: ReconcileNote): string {
    switch (note.kind) {
      case "noItems":
        return t("receipt.noItems");
      case "drift":
        return t("receipt.driftNote", {
          implied: money2(note.implied),
          total: money2(note.total),
        });
      case "spread":
        return t("receipt.spreadNote", { amount: money2(note.amount) });
      case "discount":
        return t("receipt.discountNote", { amount: money2(note.amount) });
    }
  }
  const [assign, setAssign] = useState<Record<number, string[]>>({});
  const receiptActive = !!receiptItems;

  const allMemberIds = useMemo(() => members.map((m) => m.id), [members]);

  // Non-drinkers in this form (new expenses only — editing never changes who's in).
  const soberIds = useMemo(
    () => (isEdit ? [] : (noAlcoholIds ?? []).filter((id) => allMemberIds.includes(id))),
    [isEdit, noAlcoholIds, allMemberIds],
  );
  const [alcoholAuto, setAlcoholAuto] = useState(false);

  // When the description starts/stops looking like alcohol, untick/re-tick the
  // non-drinkers in every equal split. Manual ticks in between are kept until
  // the next flip.
  function onDescriptionChange(next: string) {
    setDescription(next);
    if (!soberIds.length) return;
    const alc = isAlcohol(next);
    if (alc === alcoholAuto) return;
    setAlcoholAuto(alc);
    setParts((prev) =>
      prev.map((p) =>
        p.method !== "equal"
          ? p
          : {
              ...p,
              included: {
                ...p.included,
                ...Object.fromEntries(soberIds.map((id) => [id, !alc])),
              },
            },
      ),
    );
  }

  function applyReceipt(r: ParsedReceipt) {
    const rec = reconcile(r);
    setAmount((rec.total / 100).toFixed(2));
    if ((CURRENCIES as readonly string[]).includes(r.currency)) {
      setCurrencyCode(r.currency);
    }
    if (!description.trim() && r.merchant) onDescriptionChange(r.merchant);
    if (r.date) setSpentAt(r.date);
    setReceiptItems(rec.items);
    setReceiptNote(rec.note);
    // start with every item shared by everyone; the user narrows it down
    setAssign(
      Object.fromEntries(
        rec.items.map((it, i) => [
          i,
          isAlcohol(it.name) ? allMemberIds.filter((id) => !soberIds.includes(id)) : allMemberIds,
        ]),
      ),
    );
  }

  // Hand-correcting one item's price (the model sometimes misreads a single line).
  // Text being typed lives in priceDrafts; it's applied on blur / Enter.
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  function commitItemPrice(i: number) {
    const raw = priceDrafts[i];
    setPriceDrafts((p) => {
      const rest = { ...p };
      delete rest[i];
      return rest;
    });
    if (raw === undefined || !receiptItems) return;
    const minor = parseMinor(raw);
    if (!Number.isFinite(minor) || minor <= 0 || minor === receiptItems[i].share) return;
    const next = receiptItems.map((it, j) =>
      j === i ? { ...it, total: minor, share: minor } : it,
    );
    setReceiptItems(next);
    // The expense amount follows the items; the old "doesn't add up" warning
    // no longer applies once the user has fixed things by hand.
    setAmount((next.reduce((sum, it) => sum + it.share, 0) / 100).toFixed(2));
    setReceiptNote(null);
  }

  // Lines the model skipped: added by hand, with an editable name and price.
  function addItem() {
    if (!receiptItems) return;
    const i = receiptItems.length;
    setReceiptItems([...receiptItems, { name: "", qty: 1, total: 0, share: 0, manual: true }]);
    setAssign((prev) => ({ ...prev, [i]: allMemberIds }));
  }

  function renameItem(i: number, name: string) {
    setReceiptItems((prev) =>
      prev ? prev.map((it, j) => (j === i ? { ...it, name } : it)) : prev,
    );
  }

  function removeItem(i: number) {
    if (!receiptItems) return;
    const next = receiptItems.filter((_, j) => j !== i);
    setReceiptItems(next);
    // Assignments and drafts are keyed by index: shift the later ones down.
    const shift = <V,>(rec: Record<number, V>) =>
      Object.fromEntries(
        Object.entries(rec)
          .map(([k, v]) => [Number(k), v] as const)
          .filter(([k]) => k !== i)
          .map(([k, v]) => [k > i ? k - 1 : k, v]),
      ) as Record<number, V>;
    setAssign(shift);
    setPriceDrafts(shift);
    setAmount((next.reduce((sum, it) => sum + it.share, 0) / 100).toFixed(2));
  }

  function clearReceipt() {
    setPriceDrafts({});
    setReceiptItems(null);
    setReceiptNote(null);
    setAssign({});
  }

  function toggleItemMember(i: number, memberId: string) {
    setAssign((prev) => {
      const cur = prev[i] ?? [];
      return {
        ...prev,
        [i]: cur.includes(memberId)
          ? cur.filter((x) => x !== memberId)
          : [...cur, memberId],
      };
    });
  }

  function setEveryItemTo(ids: string[]) {
    if (!receiptItems) return;
    setAssign(Object.fromEntries(receiptItems.map((_, i) => [i, ids])));
  }

  // Split each item's cost equally among whoever shares it, then total per person.
  // Whole-cent remainders go to the first sharers (in member order), so the
  // per-person amounts always add back up to the receipt total exactly.
  const memberShares = useMemo(() => {
    const out: Record<string, number> = {};
    if (!receiptItems) return out;
    for (const m of members) out[m.id] = 0;
    receiptItems.forEach((it, i) => {
      const ids = allMemberIds.filter((id) => (assign[i] ?? []).includes(id));
      if (ids.length === 0) return;
      const base = Math.floor(it.share / ids.length);
      let rem = it.share - base * ids.length;
      for (const id of ids) out[id] += base + (rem-- > 0 ? 1 : 0);
    });
    return out;
  }, [receiptItems, assign, members, allMemberIds]);

  const unassignedItems = receiptItems
    ? receiptItems.filter((_, i) => (assign[i] ?? []).length === 0).length
    : 0;
  const receiptSplitValid = receiptActive && unassignedItems === 0;

  const totalMinor = toMinor(resolveCalc(amount));
  const fmt = (minor: number) => formatMoney(minor, currencyCode);

  // ---- payment ----
  const [payMode, setPayMode] = useState<"single" | "split">(
    initial?.payMode ?? "single",
  );
  const [singlePayer, setSinglePayer] = useState(
    initial?.singlePayer ?? defaultPayer ?? members[0]?.id ?? "",
  );
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>(
    initial?.payerAmounts ?? {},
  );

  const payers = useMemo(() => {
    if (payMode === "single") {
      return singlePayer && totalMinor > 0
        ? [{ member_id: singlePayer, amount: totalMinor }]
        : [];
    }
    return Object.entries(payerAmounts)
      .map(([member_id, v]) => ({ member_id, amount: toMinor(v) }))
      .filter((p) => p.amount > 0);
  }, [payMode, singlePayer, payerAmounts, totalMinor]);

  const paidMinor = payers.reduce((s, p) => s + p.amount, 0);
  const payersBalanced = payMode === "single" || paidMinor === totalMinor;

  // ---- split parts ----
  function newPart(): Part {
    return {
      key: crypto.randomUUID(),
      method: "equal",
      amount: "",
      included: Object.fromEntries(
        members.map((m) => [m.id, !(alcoholAuto && soberIds.includes(m.id))]),
      ),
      values: {},
    };
  }
  const [parts, setParts] = useState<Part[]>(
    initial?.parts?.length
      ? initial.parts.map((p) => ({ ...p, key: crypto.randomUUID() }))
      : [newPart()],
  );
  const multiPart = parts.length > 1;

  function patchPart(key: string, patch: Partial<Part>) {
    setParts((prev) =>
      prev.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    );
  }
  // Split `total` units (cents, or hundredths of a percent) equally over `ids`,
  // giving leftover units to the first ones so it adds up exactly.
  function spread(ids: string[], total: number): Record<string, string> {
    const out: Record<string, string> = {};
    if (ids.length === 0) return out;
    const base = Math.floor(total / ids.length);
    let rem = total - base * ids.length;
    for (const id of ids) out[id] = ((base + (rem-- > 0 ? 1 : 0)) / 100).toFixed(2);
    return out;
  }

  // Target the part's values must add up to, in hundredths.
  function targetOf(p: Part): number {
    return p.method === "percentage" ? 10000 : coverageOf(p);
  }

  // One person's amount / percent was typed: keep it, keep the others typed by
  // hand, and share what's left equally among the rest.
  function setPartValue(p: Part, memberId: string, raw: string) {
    const values = { ...p.values, [memberId]: raw };
    if (p.method !== "exact" && p.method !== "percentage") {
      patchPart(p.key, { values });
      return;
    }
    const locked = { ...p.locked, [memberId]: true };
    const toUnits = (v: string) => Math.round(toNum(v) * 100);
    const fixed = members
      .filter((m) => locked[m.id])
      .reduce((sum, m) => sum + toUnits(values[m.id] ?? ""), 0);
    const free = members.filter((m) => !locked[m.id]);
    // Re-balance only among people who are part of this split (non-zero);
    // if nobody is, among everyone not typed by hand.
    const active = free.filter((m) => toUnits(values[m.id] ?? "") > 0);
    const pool = (active.length > 0 ? active : free).map((m) => m.id);
    const left = Math.max(0, targetOf(p) - fixed);
    patchPart(p.key, { values: { ...values, ...spread(pool, left) }, locked });
  }

  // Switching to exact / percentage starts from an equal split over the people
  // ticked in "equal", instead of empty boxes.
  function setPartMethod(p: Part, method: Method) {
    const empty = members.every((m) => !toNum(p.values[m.id] ?? ""));
    if ((method === "exact" || method === "percentage") && empty) {
      const ids = members.filter((m) => p.included[m.id]).map((m) => m.id);
      const total = method === "percentage" ? 10000 : coverageOf(p);
      patchPart(p.key, { method, values: total > 0 ? spread(ids, total) : {}, locked: {} });
      return;
    }
    patchPart(p.key, { method, locked: {} });
  }

  function addPart() {
    setParts((prev) => [...prev, newPart()]);
  }
  function removePart(key: string) {
    setParts((prev) => prev.filter((p) => p.key !== key));
  }

  // when there are 2+ parts, each part covers an explicit amount
  const assignedMinor = multiPart
    ? parts.reduce((s, p) => s + toMinor(p.amount), 0)
    : totalMinor;
  const unassignedMinor = totalMinor - assignedMinor;

  function coverageOf(p: Part): number {
    return multiPart ? toMinor(p.amount) : totalMinor;
  }

  // amount per person of an equal part, once there is something to divide
  function equalEach(p: Part, coverage: number): string | null {
    const n = members.filter((m) => p.included[m.id]).length;
    return n > 0 && coverage > 0 ? fmt(Math.round(coverage / n)) : null;
  }

  // "Looks like alcohol: X left out", given who currently shares the cost
  function alcoholNote(sharingIds: string[]) {
    const out = members.filter(
      (m) => soberIds.includes(m.id) && !sharingIds.includes(m.id),
    );
    if (out.length === 0 || sharingIds.length === 0) return null;
    return (
      <p className="flex items-center gap-2 px-2 text-xs text-muted">
        <NoAlcoholIcon />
        <span className="min-w-0">
          {t("expForm.alcoholExcluded", {
            names: out.map((m) => m.display_name).join(", "),
          })}
        </span>
      </p>
    );
  }

  // validity + hint for one part, given its coverage
  function evalPart(p: Part, coverage: number) {
    if (p.method === "equal") {
      const n = members.filter((m) => p.included[m.id]).length;
      return {
        valid: n > 0,
        hint:
          n > 0 && coverage > 0
            ? t("expForm.hintEach", { amount: fmt(Math.round(coverage / n)), n })
            : t("expForm.hintSelected", { n }),
      };
    }
    if (p.method === "exact") {
      const sum = members.reduce((s, m) => s + toMinor(p.values[m.id] ?? ""), 0);
      return {
        valid: coverage > 0 && sum === coverage,
        hint: t("expForm.hintOf", { sum: fmt(sum), coverage: fmt(coverage) }),
      };
    }
    if (p.method === "percentage") {
      const sum = members.reduce((s, m) => s + toNum(p.values[m.id] ?? ""), 0);
      return {
        valid: Math.abs(sum - 100) < 0.01,
        hint: t("expForm.hintPercent", { sum: sum.toFixed(2) }),
      };
    }
    const totalW = members.reduce((s, m) => s + toNum(p.values[m.id] ?? ""), 0);
    return {
      valid: totalW > 0,
      hint:
        totalW > 0 && coverage > 0
          ? t("expForm.hintShares", {
              shares: totalW,
              each: fmt(Math.round(coverage / totalW)),
            })
          : t("expForm.hintNoShares"),
    };
  }

  function entriesOf(p: Part) {
    if (p.method === "equal")
      return members
        .filter((m) => p.included[m.id])
        .map((m) => ({ member_id: m.id }));
    if (p.method === "exact")
      return members
        .map((m) => ({ member_id: m.id, exact_amount: toMinor(p.values[m.id] ?? "") }))
        .filter((e) => e.exact_amount > 0);
    if (p.method === "percentage")
      return members
        .map((m) => ({ member_id: m.id, percent: toNum(p.values[m.id] ?? "") }))
        .filter((e) => e.percent > 0);
    return members
      .map((m) => ({ member_id: m.id, weight: toNum(p.values[m.id] ?? "") }))
      .filter((e) => e.weight > 0);
  }

  const components = receiptActive
    ? [
        {
          method: "exact" as Method,
          basis: "remainder",
          entries: members
            .map((m) => ({
              member_id: m.id,
              exact_amount: memberShares[m.id] ?? 0,
            }))
            .filter((e) => e.exact_amount > 0),
        },
      ]
    : parts.map((p) => ({
        method: p.method,
        basis: multiPart ? "fixed_amount" : "remainder",
        ...(multiPart ? { amount: toMinor(p.amount) } : {}),
        entries: entriesOf(p),
      }));

  const partsValid = parts.every((p) => evalPart(p, coverageOf(p)).valid);
  const coverageValid = !multiPart || assignedMinor === totalMinor;

  const canSubmit =
    totalMinor > 0 &&
    payersBalanced &&
    (receiptActive ? receiptSplitValid : partsValid && coverageValid);

  const field =
    "rounded-xl border border-line bg-surface px-3 py-2.5 w-full";
  const card = "rounded-2xl border border-line bg-surface p-4 flex flex-col gap-3";

  return (
    <form
      action={isEdit ? updateExpense : createExpense}
      onKeyDown={focusNextField}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="groupId" value={groupId} />
      {expenseId && (
        <input type="hidden" name="expenseId" value={expenseId} />
      )}
      <input type="hidden" name="payers" value={JSON.stringify(payers)} />
      <input type="hidden" name="components" value={JSON.stringify(components)} />

      {canScan && !isEdit && (
        <ReceiptScanButton currency={currencyCode} onResult={applyReceipt} />
      )}

      <div className={card}>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("expForm.whatFor")}
          <input
            name="description"
            required
            // New expense: jump straight into typing. Editing: don't pop the keyboard.
            autoFocus={!initial}
            enterKeyHint="next"
            maxLength={200}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder={t("expForm.whatForPlaceholder")}
            className={field}
          />
        </label>

        {catList.length > 0 && (
          <div
            role="radiogroup"
            aria-label={t("expForm.category")}
            className="-mx-1 -mt-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]"
          >
            <input type="hidden" name="category" value={category ?? ""} />
            {catList.map((c) => {
              const on = category === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPickedCategory(pickedCategory === c ? null : c)}
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors ${
                    on
                      ? pickedCategory
                        ? "bg-primary text-primary-ink"
                        : "bg-primary/15 text-ink ring-1 ring-primary/40"
                      : "bg-surface-2 text-muted hover:text-ink"
                  }`}
                >
                  <span aria-hidden>{CATEGORIES[c]}</span>
                  {t(`cat.${c}`)}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            {t("expForm.amount")}
            <input
              ref={amountRef}
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                const v = e.target.value;
                setAmount(v.endsWith("=") ? resolveCalc(v.slice(0, -1)) : v);
              }}
              onFocus={() => setCalcOpen(true)}
              onBlur={() => setAmount(resolveCalc)}
              onKeyDown={(e) => {
                // Enter works the sum out first, instead of submitting
                if (e.key === "Enter" && resolveCalc(amount) !== amount) {
                  e.preventDefault();
                  setAmount(resolveCalc);
                }
              }}
              placeholder="0.00"
              readOnly={receiptActive}
              title={receiptActive ? t("expForm.amountLocked") : undefined}
              className={`${field} ${receiptActive ? "opacity-60" : ""}`}
            />
          </label>
          <label className="flex w-28 flex-col gap-1 text-sm font-medium">
            {t("expForm.currency")}
            <select
              name="currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className={field}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* What gets saved: the result, even if the sum is still on screen */}
        <input
          type="hidden"
          name="amount"
          value={totalMinor > 0 ? (totalMinor / 100).toFixed(2) : amount}
        />

        {calcOpen && !receiptActive && (
          <div role="group" aria-label={t("expForm.calcLabel")} className="flex gap-1.5">
            {CALC_KEYS.map(({ op, label }) => (
              <button
                key={op}
                type="button"
                aria-label={t(label)}
                // keep the keyboard open and the cursor in the amount
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pressCalcKey(op)}
                className={`h-10 flex-1 rounded-xl text-lg font-bold ${
                  op === "="
                    ? "bg-primary/15 text-primary"
                    : "bg-surface-2 text-ink"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            {t("expForm.paidBy")}
            <select
              value={payMode === "single" ? singlePayer : "__multi__"}
              onChange={(e) => {
                if (e.target.value === "__multi__") {
                  setPayMode("split");
                } else {
                  setPayMode("single");
                  setSinglePayer(e.target.value);
                }
              }}
              className={field}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                </option>
              ))}
              <option value="__multi__">{t("expForm.multiplePaid")}</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            {t("expForm.date")}
            <input
              type="date"
              name="spentAt"
              value={spentAt}
              onChange={(e) => setSpentAt(e.target.value)}
              className={field}
            />
          </label>
        </div>
        {!isEdit && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("recurring.repeat")}
            <select name="repeat" defaultValue="" className={field}>
              <option value="">{t("recurring.never")}</option>
              <option value="weekly">{t("recurring.weekly")}</option>
              <option value="monthly">{t("recurring.monthly")}</option>
              <option value="yearly">{t("recurring.yearly")}</option>
            </select>
          </label>
        )}

        {payMode === "split" && (
          <div className="flex flex-col gap-2">
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-sm">
                <span className="flex-1">{m.display_name}</span>
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={payerAmounts[m.id] ?? ""}
                  onChange={(e) =>
                    setPayerAmounts((p) => ({ ...p, [m.id]: e.target.value }))
                  }
                  className="w-24 rounded-lg border border-line bg-surface px-2 py-1.5 text-right"
                />
              </div>
            ))}
            <p
              className={`text-xs ${payersBalanced ? "text-muted" : "text-neg"}`}
            >
              {t("expForm.paidOf", {
                paid: (paidMinor / 100).toFixed(2),
                total: (totalMinor / 100).toFixed(2),
              })}
            </p>
          </div>
        )}
      </div>

      {receiptItems && (
        <fieldset className={`${card} text-sm`}>
          <div className="flex items-center justify-between">
            <legend className="text-sm font-semibold">
              {t("expForm.assignItems", { count: receiptItems.length })}
            </legend>
            <button
              type="button"
              onClick={clearReceipt}
              className="text-xs text-muted hover:text-neg"
            >
              {t("expForm.clearReceipt")}
            </button>
          </div>

          {receiptNote && (
            <p
              className={`text-xs ${
                receiptNote.kind === "drift" || receiptNote.kind === "noItems"
                  ? "text-neg"
                  : "text-muted"
              }`}
            >
              {noteText(receiptNote)}
            </p>
          )}

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setEveryItemTo(allMemberIds)}
              className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-medium hover:bg-surface-2"
            >
              {t("expForm.everyoneShares")}
            </button>
            <button
              type="button"
              onClick={() => setEveryItemTo([])}
              className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-medium hover:bg-surface-2"
            >
              {t("expForm.clearAll")}
            </button>
          </div>

          <ul className="flex flex-col gap-2">
            {receiptItems.map((it, i) => {
              const ids = assign[i] ?? [];
              const each =
                ids.length > 0
                  ? formatMoney(Math.round(it.share / ids.length), currencyCode)
                  : null;
              return (
                <li
                  key={i}
                  className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2 p-3"
                >
                  <div className="flex justify-between gap-3">
                    {it.manual ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => removeItem(i)}
                          aria-label={t("receipt.removeItem")}
                          className="shrink-0 rounded-full px-1.5 text-muted hover:text-neg"
                        >
                          ×
                        </button>
                        <input
                          type="text"
                          value={it.name}
                          onChange={(e) => renameItem(i, e.target.value)}
                          placeholder={t("receipt.itemName")}
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1"
                        />
                      </div>
                    ) : (
                      <span className="min-w-0">
                        {it.qty > 1 && (
                          <span className="text-muted">{it.qty}× </span>
                        )}
                        {it.name}
                      </span>
                    )}
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={t("receipt.editPrice")}
                      value={priceDrafts[i] ?? (it.share / 100).toFixed(2)}
                      onChange={(e) =>
                        setPriceDrafts((p) => ({ ...p, [i]: e.target.value }))
                      }
                      onBlur={() => commitItemPrice(i)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-24 shrink-0 rounded-lg border border-line bg-surface px-2 py-1 text-right tabular-nums font-semibold"
                    />
                  </div>

                  {/* 2 columns with real gaps, so a slightly-off tap on an
                      iPhone doesn't land on the next person. */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">
                    {members.map((m) => (
                      <PersonPill
                        key={m.id}
                        name={m.display_name}
                        on={ids.includes(m.id)}
                        noAlcohol={isAlcohol(it.name) && soberIds.includes(m.id)}
                        onToggle={() => toggleItemMember(i, m.id)}
                      />
                    ))}
                  </div>

                  {isAlcohol(it.name) && alcoholNote(ids)}

                  <p
                    className={`text-xs ${
                      ids.length === 0 ? "text-neg" : "text-muted"
                    }`}
                  >
                    {ids.length === 0
                      ? t("expForm.notAssigned")
                      : t("expForm.each", { amount: each ?? "" })}
                  </p>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={addItem}
            className="rounded-xl border border-dashed border-line px-3 py-2 text-sm font-semibold text-muted hover:bg-surface-2"
          >
            {t("receipt.addItem")}
          </button>

          <div className="flex flex-col gap-1 border-t border-line pt-2 text-xs">
            {members.map((m) => (
              <div key={m.id} className="flex justify-between">
                <span>{m.display_name}</span>
                <span className="tabular-nums text-muted">
                  {formatMoney(memberShares[m.id] ?? 0, currencyCode)}
                </span>
              </div>
            ))}
            <div className="flex justify-between font-semibold">
              <span>{t("common.total")}</span>
              <span className="tabular-nums">{fmt(totalMinor)}</span>
            </div>
          </div>
        </fieldset>
      )}

      {/* ---- split (hidden while a scanned receipt drives the split) ---- */}
      {!receiptActive && (
      <fieldset className={`${card} text-sm`}>
        <legend className="text-sm font-semibold">{t("expForm.split")}</legend>

        {parts.map((p, idx) => {
          const coverage = coverageOf(p);
          const { valid, hint } = evalPart(p, coverage);
          return (
            <div
              key={p.key}
              className="flex flex-col gap-2.5 rounded-3xl border border-line bg-surface-2 p-3"
            >
              {multiPart && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted">
                    {t("expForm.part", { n: idx + 1 })}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePart(p.key)}
                    className="text-xs text-muted hover:text-neg"
                  >
                    {t("common.remove")}
                  </button>
                </div>
              )}

              <div className="flex gap-1 rounded-lg bg-surface p-1">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPartMethod(p, m)}
                    className={`flex-1 rounded-md px-1 py-1.5 text-xs font-medium ${
                      p.method === m
                        ? "bg-primary text-primary-ink"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {methodLabel(t, m)}
                  </button>
                ))}
              </div>

              {multiPart && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted">
                    {t("expForm.thisPartCovers")}
                  </span>
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={p.amount}
                    onChange={(e) =>
                      patchPart(p.key, { amount: e.target.value })
                    }
                    className="w-24 rounded-lg border border-line bg-surface px-2 py-1.5 text-right"
                  />
                  {unassignedMinor > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        patchPart(p.key, {
                          amount: (
                            (toMinor(p.amount) + unassignedMinor) /
                            100
                          ).toFixed(2),
                        })
                      }
                      className="text-primary hover:underline"
                    >
                      {t("expForm.leftShort", { amount: fmt(unassignedMinor) })}
                    </button>
                  )}
                </div>
              )}

              {p.method === "equal" ? (
                <PeoplePicker
                  members={members}
                  included={p.included}
                  onChange={(included) => patchPart(p.key, { included })}
                  noAlcoholIds={alcoholAuto ? soberIds : []}
                  note={
                    alcoholAuto &&
                    alcoholNote(members.filter((m) => p.included[m.id]).map((m) => m.id))
                  }
                  each={equalEach(p, coverage)}
                />
              ) : (
                <>
                  <div className="flex flex-col gap-2">
                    {members.map((m) => (
                      <div key={m.id} className="flex items-center gap-2">
                        <span className="flex-1">{m.display_name}</span>
                        <input
                          inputMode="decimal"
                          placeholder={p.method === "percentage" ? "%" : "0"}
                          value={p.values[m.id] ?? ""}
                          onChange={(e) => setPartValue(p, m.id, e.target.value)}
                          className="w-24 rounded-xl border border-line px-2 py-1 text-right"
                        />
                      </div>
                    ))}
                  </div>

                  <p className={`text-xs ${valid ? "text-muted" : "text-neg"}`}>
                    {hint}
                  </p>
                </>
              )}
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={addPart}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-medium hover:bg-surface-2"
          >
            {multiPart
              ? t("expForm.addPart")
              : t("expForm.splitDifferently")}
          </button>
          {multiPart && (
            <span className={coverageValid ? "text-muted" : "text-neg"}>
              {assignedMinor === totalMinor
                ? t("expForm.allAssigned", { amount: fmt(totalMinor) })
                : assignedMinor > totalMinor
                  ? t("expForm.overTotal", {
                      amount: fmt(assignedMinor - totalMinor),
                    })
                  : t("expForm.stillToAssign", {
                      amount: fmt(unassignedMinor),
                      total: fmt(totalMinor),
                    })}
            </span>
          )}
        </div>
      </fieldset>
      )}

      {isEdit ? (
      <div className="flex gap-3">
        <SubmitButton
          className="flex-1 rounded-xl bg-primary px-4 py-2.5 font-semibold text-primary-ink hover:bg-primary-hover disabled:opacity-50"
          disabled={!canSubmit}
          pendingText={t("common.saving")}
        >
          {t("common.saveChanges")}
        </SubmitButton>
        <Link
          href={
            isEdit
              ? `/groups/${groupId}/expenses/${expenseId}`
              : `/groups/${groupId}`
          }
          className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium"
        >
          {t("common.cancel")}
        </Link>
      </div>
      ) : (
        <>
          {/* spacer so the last card can scroll above the floating button */}
          <div className="h-20" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 bg-gradient-to-t from-bg via-bg/85 to-transparent" />
          <SubmitButton
            className="snow-cap snow-cap-wide fixed bottom-6 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-8 py-3.5 text-base font-bold text-primary-ink shadow-xl shadow-primary/40 ring-4 ring-bg hover:bg-primary-hover disabled:opacity-50"
            disabled={!canSubmit}
            pendingText={t("common.adding")}
          >
            {t("expForm.addExpense")}
          </SubmitButton>
        </>
      )}
    </form>
  );
}
