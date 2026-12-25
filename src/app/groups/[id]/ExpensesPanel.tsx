"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/date";
import { PaidSplitAvatars } from "@/components/Avatar";
import { useT, useLocale } from "@/lib/i18n/client";
import GroupTypePicker from "@/components/GroupTypePicker";
import {
  CATEGORIES,
  categoryOf,
  isGroupType,
  type CategoryKey,
  type GroupType,
} from "@/lib/categories";
import { enableGroupCategories, stopRecurring } from "../actions";
import ConfirmSubmit from "@/components/ConfirmSubmit";

// up to this many people, a row shows their avatars; beyond, just words
const MAX_SPLIT_AVATARS = 3;

type Member = { id: string; display_name: string; status?: string };
type Recurring = {
  id: string;
  description: string;
  total_amount: number;
  currency: string | null;
  frequency: string;
  next_date: string;
};
type Expense = {
  id: string;
  description: string;
  category: string | null;
  total_amount: number;
  currency: string;
  fx_rate_to_group_currency: number;
  spent_at: string;
  recurring_id?: string | null;
  expense_payers: { member_id: string; amount: number }[];
  expense_allocations: { member_id: string; amount: number }[];
};

export default function ExpensesPanel({
  groupId,
  groupCurrency,
  members,
  expenses,
  myMemberId,
  categories,
  groupType,
  recurring = [],
}: {
  recurring?: Recurring[];
  groupId: string;
  groupCurrency: string;
  members: Member[];
  expenses: Expense[];
  myMemberId: string | null;
  categories: string[] | null; // null = categories asleep for this group
  groupType: string | null;
}) {
  const t = useT();
  const locale = useLocale();
  const [filter, setFilter] = useState<string | null>(null);
  const [recOnly, setRecOnly] = useState(false);
  const [catFilter, setCatFilter] = useState<CategoryKey | null>(null);
  const [menuOpen, setMenuOpen] = useState<"others" | "category" | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);
  const [popupType, setPopupType] = useState<GroupType | null>(
    isGroupType(groupType) ? groupType : null,
  );
  const [enabling, startEnabling] = useTransition();
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const catOn = !!categories?.length;

  // close the "Others" menu on outside tap or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);
  const nameOf = (id: string) =>
    members.find((m) => m.id === id)?.display_name ?? t("common.somebody");

  const paidBy = (e: Expense, id: string) =>
    e.expense_payers
      .filter((p) => p.member_id === id)
      .reduce((s, p) => s + p.amount, 0);
  const shareOf = (e: Expense, id: string) =>
    e.expense_allocations
      .filter((a) => a.member_id === id)
      .reduce((s, a) => s + a.amount, 0);

  // someone's net on an expense (what they paid minus their share); null if
  // they're not involved. Used for the colored left edge.
  const netOn = (e: Expense, id: string | null): number | null => {
    if (!id) return null;
    const paid = paidBy(e, id);
    const share = shareOf(e, id);
    if (paid === 0 && share === 0) return null;
    return paid - share;
  };

  const involves = (e: Expense, id: string) =>
    e.expense_payers.some((p) => p.member_id === id) ||
    e.expense_allocations.some((a) => a.member_id === id);

  const catOfE = (e: Expense) => categoryOf(e, categories);
  const visible = expenses.filter(
    (e) =>
      (!filter || involves(e, filter)) &&
      (!catFilter || catOfE(e) === catFilter) &&
      (!recOnly || !!e.recurring_id),
  );

  // categories present in this group's list, most-used first
  const catCounts = new Map<CategoryKey, number>();
  if (catOn) for (const e of expenses) {
    const c = catOfE(e);
    catCounts.set(c, (catCounts.get(c) ?? 0) + 1);
  }
  const hasRecurring = recurring.length > 0 || expenses.some((e) => e.recurring_id);
  const usedCats = [...catCounts.entries()].sort((a, b) => b[1] - a[1]);

  function enableCategories() {
    if (!popupType) return;
    startEnabling(async () => {
      await enableGroupCategories(groupId, popupType);
      setPopupOpen(false);
      router.refresh();
      setMenuOpen("category");
    });
  }

  // in the group currency, so a mixed-currency list still totals
  const inGroupCurrency = (e: Expense, minor: number) =>
    e.currency === groupCurrency
      ? minor
      : Math.round(minor * (e.fx_rate_to_group_currency || 1));

  // group the (already date-sorted) list under one header per day
  const byDate: { date: string; items: Expense[] }[] = [];
  for (const e of visible) {
    const last = byDate[byDate.length - 1];
    if (last && last.date === e.spent_at) last.items.push(e);
    else byDate.push({ date: e.spent_at, items: [e] });
  }

  // show the current user's own chip first, right after "Everyone"
  const orderedMembers = myMemberId
    ? [
        ...members.filter((m) => m.id === myMemberId),
        ...members.filter((m) => m.id !== myMemberId),
      ]
    : members;

  const meMember = orderedMembers.find((m) => m.id === myMemberId);
  const others = orderedMembers.filter((m) => m.id !== myMemberId);
  const othersActive = !!filter && filter !== myMemberId;

  const chip = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-xs ${
      active
        ? "border-primary bg-primary text-primary-ink"
        : "border-line text-muted"
    }`;

  const seg = (active: boolean) =>
    `whitespace-nowrap rounded-full px-2.5 py-1 text-xs transition-colors ${
      active ? "bg-surface font-semibold text-ink shadow-sm" : "text-muted hover:text-ink"
    }`;

  return (
    <section className="flex flex-col gap-3">
      {members.length > 0 && (
        <div ref={menuRef} className="relative flex flex-wrap items-center gap-1.5">
          {/* who-filter as one compact segmented switch: Everyone | You | 👥▾ */}
          <div className="relative flex items-center rounded-full bg-surface-2 p-0.5 ring-1 ring-line/60">
            <button
              type="button"
              onClick={() => setFilter(null)}
              aria-pressed={!filter}
              className={seg(!filter)}
            >
              {t("exp.filterEveryone")}
            </button>
            {meMember && (
              <button
                type="button"
                onClick={() => setFilter(meMember.id)}
                aria-pressed={filter === meMember.id}
                className={seg(filter === meMember.id)}
              >
                {t("exp.filterYou")}
              </button>
            )}
            {others.length > 0 && (
              <button
                type="button"
                onClick={() => setMenuOpen((o) => (o === "others" ? null : "others"))}
                aria-expanded={menuOpen === "others"}
                aria-label={t("exp.filterOthers")}
                title={t("exp.filterOthers")}
                className={`${seg(othersActive)} flex max-w-[9rem] items-center gap-0.5`}
              >
                {othersActive && filter ? (
                  <span className="truncate">{nameOf(filter)}</span>
                ) : (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                )}
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                  className="shrink-0"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            )}
            {others.length > 0 && menuOpen === "others" && (
              <ul className="absolute right-0 top-full z-30 mt-1.5 max-h-64 w-56 max-w-full overflow-auto rounded-xl bg-surface p-1 shadow-lg ring-1 ring-line">
                {others.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setFilter(m.id);
                        setMenuOpen(null);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2 ${
                        filter === m.id ? "font-bold text-primary" : ""
                      }`}
                    >
                      {m.display_name}
                      {filter === m.id && (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {hasRecurring && (
            <button
              type="button"
              onClick={() => setRecOnly((v) => !v)}
              aria-pressed={recOnly}
              title={t("recurring.filter")}
              aria-label={t("recurring.filter")}
              className={`${chip(recOnly)} ${expenses.length > 0 ? "ml-auto" : ""}`}
            >
              🔁
            </button>
          )}
          {expenses.length > 0 && (
            <div className={hasRecurring ? "" : "ml-auto"}>
              <button
                type="button"
                onClick={() =>
                  catOn
                    ? setMenuOpen((o) => (o === "category" ? null : "category"))
                    : setPopupOpen(true)
                }
                aria-expanded={menuOpen === "category"}
                className={`${chip(!!catFilter)} flex items-center gap-1`}
              >
                {catFilter
                  ? `${CATEGORIES[catFilter]} ${t(`cat.${catFilter}`)}`
                  : t("exp.filterCategory")}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {menuOpen === "category" && (
                <ul className="absolute right-0 top-full z-30 mt-1.5 max-h-72 w-56 max-w-full overflow-auto rounded-xl bg-surface p-1 shadow-lg ring-1 ring-line">
                  {[null, ...usedCats.map(([c]) => c)].map((c) => (
                    <li key={c ?? "all"}>
                      <button
                        type="button"
                        onClick={() => {
                          setCatFilter(c);
                          setMenuOpen(null);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2 ${
                          catFilter === c ? "font-bold text-primary" : ""
                        }`}
                      >
                        <span>
                          {c ? `${CATEGORIES[c]} ${t(`cat.${c}`)}` : t("exp.allCategories")}
                        </span>
                        <span className="text-xs text-muted">
                          {c ? catCounts.get(c) : expenses.length}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {popupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center"
          onClick={() => setPopupOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cat-popup-title"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-sm flex-col gap-3 rounded-2xl bg-surface p-5 shadow-xl"
          >
            <h2 id="cat-popup-title" className="text-lg font-extrabold">
              {t("catPopup.title")}
            </h2>
            <p className="text-sm text-muted">{t("catPopup.body")}</p>
            <GroupTypePicker value={popupType} onChange={setPopupType} />
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-semibold text-muted hover:text-ink"
              >
                {t("catPopup.later")}
              </button>
              <button
                type="button"
                disabled={!popupType || enabling}
                onClick={enableCategories}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-ink hover:bg-primary-hover disabled:opacity-50"
              >
                {enabling ? "…" : t("catPopup.enable")}
              </button>
            </div>
          </div>
        </div>
      )}

      {recOnly && recurring.length > 0 && (
        <div className="card flex flex-col gap-2 px-4 py-3 text-sm">
          <div className="font-semibold">{t("recurring.active")}</div>
          {recurring.map((r) => (
            <div key={r.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.description}</div>
                <div className="text-xs text-muted">
                  {formatMoney(r.total_amount, r.currency ?? groupCurrency)} ·{" "}
                  {t(`recurring.${r.frequency}` as "recurring.monthly")} ·{" "}
                  {t("recurring.next", { date: formatDate(r.next_date, locale) })}
                </div>
              </div>
              <form action={stopRecurring}>
                <input type="hidden" name="recurringId" value={r.id} />
                <input type="hidden" name="groupId" value={groupId} />
                <ConfirmSubmit
                  confirm={t("recurring.stopConfirm", { name: r.description })}
                  className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-neg"
                >
                  {t("recurring.stop")}
                </ConfirmSubmit>
              </form>
            </div>
          ))}
        </div>
      )}

      {catFilter && !filter && visible.length > 0 && (
        <p className="text-sm font-semibold">
          {t("exp.categoryTotal", {
            total: formatMoney(
              visible.reduce((s, e) => s + inGroupCurrency(e, e.total_amount), 0),
              groupCurrency,
            ),
            count: visible.length,
          })}
        </p>
      )}

      {visible.length > 0 ? (
        <div className="flex flex-col gap-4">
          {byDate.map(({ date, items }) => (
            <div key={date} className="flex flex-col gap-1.5">
              <h3 className="px-1 pt-1 text-sm font-semibold text-muted">
                {formatDate(date, locale)}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {items.map((e) => {
                  const payerNames = e.expense_payers.map((p) =>
                    nameOf(p.member_id),
                  );
                  const splitNames = e.expense_allocations.map((a) =>
                    nameOf(a.member_id),
                  );
                  const splitIds = new Set(
                    e.expense_allocations.map((a) => a.member_id),
                  );
                  const forText =
                    splitIds.size <= MAX_SPLIT_AVATARS
                      ? undefined
                      : members.every(
                            (m) => m.status === "inactive" || splitIds.has(m.id),
                          )
                        ? t("exp.forEveryone")
                        : t("exp.forCount", { n: splitIds.size });
                  const converted =
                    e.currency !== groupCurrency
                      ? formatMoney(
                          Math.round(
                            e.total_amount * (e.fx_rate_to_group_currency || 1),
                          ),
                          groupCurrency,
                        )
                      : null;
                  // when a person is selected, show the list through their eyes
                  const lens = filter;
                  const net = netOn(e, lens ?? myMemberId);
                  const edge =
                    net && net > 0
                      ? "border-l-4 border-l-pos"
                      : net && net < 0
                        ? "border-l-4 border-l-neg"
                        : "";
                  return (
                    <li key={e.id}>
                      <Link
                        href={`/groups/${groupId}/expenses/${e.id}`}
                        className={`flex items-center justify-between gap-3 rounded-lg bg-surface px-3.5 py-2.5 shadow-sm ring-1 ring-line/60 hover:bg-surface-2 ${edge}`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">
                            {catOn && (
                              <span aria-hidden className="mr-1.5">
                                {CATEGORIES[catOfE(e)]}
                              </span>
                            )}
                            {e.description}
                            {e.recurring_id && (
                              <span
                                title={t("recurring.badge")}
                                aria-label={t("recurring.badge")}
                                className="ml-1.5 inline-block rounded-full bg-surface-2 px-1.5 text-[0.7rem] font-semibold text-muted align-middle"
                              >
                                🔁
                              </span>
                            )}
                          </div>
                          <div className="mt-1">
                            <PaidSplitAvatars
                              payers={payerNames}
                              participants={splitNames}
                              paidLabel={t("exp.paidBy")}
                              forLabel={t("exp.for")}
                              forText={forText}
                            />
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {lens ? (
                            <>
                              <div className="font-bold">
                                {formatMoney(shareOf(e, lens), e.currency)}
                              </div>
                              <div className="text-xs text-muted">
                                {t("exp.of", {
                                  amount: formatMoney(
                                    e.total_amount,
                                    e.currency,
                                  ),
                                })}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-bold">
                                {formatMoney(e.total_amount, e.currency)}
                              </div>
                              {converted && (
                                <div className="text-xs text-muted">
                                  ≈ {converted}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line px-3.5 py-6 text-center text-sm text-muted">
          {filter
            ? t("exp.noneInvolving", { name: nameOf(filter) })
            : t("exp.noneYet")}
        </div>
      )}
    </section>
  );
}
