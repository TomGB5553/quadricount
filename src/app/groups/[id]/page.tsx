import Link from "next/link";
import KeyboardLink from "@/components/KeyboardLink";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getPhotoIds } from "@/lib/member-photos";
import MemberPhotos from "@/components/MemberPhotos";
import { formatMoney, formatMoneyShort } from "@/lib/money";
import { getT } from "@/lib/i18n/server";
import { computeGroupBalances, settleUp } from "@/lib/balances";
import { suggestNextPayer } from "@/lib/next-payer";
import SubmitButton from "@/components/SubmitButton";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { tileClass, YouBadge } from "@/components/mine";
import Avatar from "@/components/Avatar";
import Money from "@/components/Money";
import GroupTabs from "./GroupTabs";
import ExpensesPanel from "./ExpensesPanel";
import MembersToolbar from "./MembersToolbar";
import MergeMembers from "./MergeMembers";
import NoAlcoholIcon from "@/components/NoAlcoholIcon";
import NoAlcoholToggle from "./NoAlcoholToggle";
import GiftGroupView from "./gift/GiftGroupView";
import {
  deleteSettlement,
  runDueRecurring,
  setMemberStatus,
  updateMyGroupName,
} from "../actions";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; paid?: string }>;
}) {
  const { id } = await params;
  const { tab, paid } = await searchParams;
  const initialTab = tab === "balances" ? 1 : tab === "members" ? 2 : 0;
  const user = await requireUser();
  const supabase = await createClient();
  const t = await getT();

  // create any rent/subscription that has come due since the last visit
  await runDueRecurring(id);

  const [{ data: group }, { data: members }, { data: expenses }, { data: settlements }, { data: recurring }, photoIds] =
    await Promise.all([
      supabase
        .from("groups")
        .select("id, name, description, default_currency, group_type, categories, archived_at, parent_group_id, is_gift")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("group_members")
        .select("id, display_name, role, status, user_id, no_alcohol")
        .eq("group_id", id)
        .order("joined_at", { ascending: true }),
      supabase
        .from("expenses")
        .select(
          "id, description, category, total_amount, currency, fx_rate_to_group_currency, spent_at, recurring_id, expense_payers(member_id, amount), expense_allocations(member_id, amount)",
        )
        .eq("group_id", id)
        .order("spent_at", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("settlements")
        .select(
          "id, from_member, to_member, amount, currency, fx_rate_to_group_currency, settled_at, note, source, created_by",
        )
        .eq("group_id", id)
        .order("settled_at", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("recurring_expenses")
        .select("id, description, total_amount, currency, frequency, next_date")
        .eq("group_id", id)
        .is("stopped_at", null)
        .order("next_date", { ascending: true }),
      getPhotoIds(supabase, id),
    ]);

  if (!group) notFound();

  // gift groups get their own simple screen (survey -> plan -> refunds)
  if (group.is_gift) {
    return (
      <GiftGroupView
        group={group}
        members={members ?? []}
        expenses={expenses ?? []}
        settlements={settlements ?? []}
        isOwner={members?.some(
          (m) => m.user_id === user.id && m.role === "owner" && m.status === "active",
        )}
      />
    );
  }

  const isOwner = members?.some(
    (m) => m.user_id === user.id && m.role === "owner" && m.status === "active",
  );
  const myMember = members?.find((m) => m.user_id === user.id) ?? null;
  const myMemberId = myMember?.id ?? null;
  const nameOf = (memberId: string) =>
    members?.find((m) => m.id === memberId)?.display_name ?? t("common.somebody");

  const isEmptyGroup =
    (expenses?.length ?? 0) === 0 && (settlements?.length ?? 0) === 0;
  const gc = group.default_currency;
  const { net: balances, currencies } = computeGroupBalances(
    expenses ?? [],
    settlements ?? [],
  );
  const hasConversions = currencies.some((c) => c !== gc);
  const byNetDesc = (a: { id: string }, b: { id: string }) =>
    (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0);
  const activeMembers = (members ?? []).filter((m) => m.status === "active");
  const inactiveMembers = (members ?? []).filter((m) => m.status === "inactive");
  const orderedForBalances = [
    ...[...activeMembers].sort(byNetDesc),
    ...inactiveMembers
      .filter((m) => (balances.get(m.id) ?? 0) !== 0)
      .sort(byNetDesc),
    ...inactiveMembers.filter((m) => (balances.get(m.id) ?? 0) === 0),
  ];
  const maxAbsNet = Math.max(
    0,
    ...orderedForBalances.map((m) => Math.abs(balances.get(m.id) ?? 0)),
  );
  const transfers = settleUp(balances);
  const mine = transfers.filter(
    (tr) => tr.from === myMemberId || tr.to === myMemberId,
  );
  const others = transfers.filter(
    (tr) => tr.from !== myMemberId && tr.to !== myMemberId,
  );
  const myNet = myMemberId ? (balances.get(myMemberId) ?? 0) : null;
  const totalSpent = (expenses ?? []).reduce(
    (s, e) => s + e.total_amount * (e.fx_rate_to_group_currency || 1),
    0,
  );
  // my consumption: my slice of every expense, in the group currency
  const myShare = myMemberId
    ? (expenses ?? []).reduce(
        (s, e) =>
          s +
          e.expense_allocations
            .filter((a) => a.member_id === myMemberId)
            .reduce((x, a) => x + a.amount, 0) *
            (e.fx_rate_to_group_currency || 1),
        0,
      )
    : 0;

  // "Whose turn to pay?" — see suggestNextPayer for the heuristics.
  const nextPayerHit = suggestNextPayer({
    members: activeMembers,
    netByMember: balances,
    expenseAmounts: (expenses ?? []).map((e) =>
      Math.round(e.total_amount * (e.fx_rate_to_group_currency || 1)),
    ),
  });
  const nextPayers = nextPayerHit
    ? nextPayerHit.memberIds
        .map((mid) => activeMembers.find((m) => m.id === mid))
        .filter((m): m is (typeof activeMembers)[number] => !!m)
    : [];

  function nextPayerMessage(): string | null {
    if (nextPayers.length === 1) {
      const m = nextPayers[0];
      const amount = formatMoney(-(balances.get(m.id) ?? 0), gc);
      return m.id === myMemberId
        ? t("bal.nextPayerYou", { amount })
        : t("bal.nextPayerOther", { name: m.display_name, amount });
    }
    if (nextPayers.length === 2) {
      const mine = nextPayers.find((m) => m.id === myMemberId);
      if (mine) {
        const other = nextPayers.find((m) => m.id !== myMemberId)!;
        return t("bal.nextPayerYouAnd", { name: other.display_name });
      }
      return t("bal.nextPayerPair", {
        a: nextPayers[0].display_name,
        b: nextPayers[1].display_name,
      });
    }
    return null;
  }
  const nextPayerText = nextPayerMessage();

  const card = "rounded-2xl bg-surface shadow-sm ring-1 ring-line/60";
  const row =
    "flex items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-sm shadow-sm ring-1 ring-line/60";

  const settleHref = (tr: { from: string; to: string; amount: number }) =>
    `/groups/${group.id}/expenses/new?mode=payment&from=${tr.from}&to=${tr.to}&amount=${(
      tr.amount / 100
    ).toFixed(2)}`;

  /* ---------- BALANCES PANEL (server-rendered) ---------- */
  const balancesPanel = (
    <section key="balances" className="flex flex-col gap-5">
      {nextPayerText && (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-sm text-muted">
          <span aria-hidden>💡</span>
          <p>{nextPayerText}</p>
        </div>
      )}

      {mine.length > 0 && (
        <div className="flex flex-col gap-2">
          {mine.map((tr, i) => {
            const iOwe = tr.from === myMemberId;
            const other = nameOf(iOwe ? tr.to : tr.from);
            return (
              <Link
                key={i}
                href={settleHref(tr)}
                className={`${card} flex items-center gap-3 p-4 hover:bg-surface-2`}
              >
                <Avatar name={other} size={40} />
                <div className="flex-1">
                  <div className="text-sm text-muted">
                    {iOwe ? t("bal.iOwe") : t("bal.owesYou", { name: other })}
                  </div>
                  <div
                    className={`text-lg font-extrabold ${iOwe ? "text-neg" : "text-pos"}`}
                  >
                    {formatMoney(tr.amount, gc)}
                    {iOwe && (
                      <span className="text-sm font-semibold text-ink">
                        {" "}
                        {t("bal.to", { name: other })}
                      </span>
                    )}
                  </div>
                </div>
                <span className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-ink">
                  {t("bal.settleUp")}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold text-muted">{t("bal.everyone")}</h3>
        <div className="grid grid-cols-2 gap-2.5">
          {orderedForBalances.map((m) => {
            const net = balances.get(m.id) ?? 0;
            const pct =
              net !== 0 && maxAbsNet > 0
                ? Math.max(6, Math.round((Math.abs(net) / maxAbsNet) * 100))
                : 0;
            return (
              <div
                key={m.id}
                className={`${tileClass(m.id === myMemberId)} flex min-w-0 flex-col gap-1.5 rounded-xl px-3 py-2.5 shadow-sm ${
                  m.status === "inactive" ? "opacity-50" : ""
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                  <Avatar name={m.display_name} size={24} />
                  <span className="truncate">{m.display_name}</span>
                  {m.id === myMemberId && <YouBadge label={t("exp.filterYou")} />}
                  {m.status === "inactive" && (
                    <span className="shrink-0 text-xs text-muted">
                      ({t("bal.inactive")})
                    </span>
                  )}
                </span>
                {net === 0 ? (
                  <span className="text-sm text-muted">{t("bal.settled")}</span>
                ) : (
                  <span
                    className={`flex items-baseline gap-0.5 ${
                      net > 0 ? "text-pos" : "text-neg"
                    }`}
                  >
                    <span className="text-base font-medium opacity-70">
                      {net > 0 ? "+" : "−"}
                    </span>
                    <span className="truncate text-lg font-extrabold tracking-tight">
                      {formatMoney(Math.abs(net), gc)}
                    </span>
                  </span>
                )}
                <div className="h-1 rounded-full bg-surface-2">
                  <div
                    className={`h-1 rounded-full ${net > 0 ? "bg-pos" : "bg-neg"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {others.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-muted">
            {t("bal.betweenOthers")}
          </h3>
          {others.map((tr, i) => (
            <Link
              key={i}
              href={settleHref(tr)}
              className={`${row} hover:bg-surface-2`}
            >
              <span className="flex items-center gap-2">
                <Avatar name={nameOf(tr.from)} size={22} />
                <span className="font-medium">{nameOf(tr.from)}</span>
                <span className="text-muted">{t("bal.owesWord")}</span>
                <span className="font-semibold">
                  {formatMoney(tr.amount, gc)}
                </span>
                <span className="text-muted">{t("bal.toWord")}</span>
                <Avatar name={nameOf(tr.to)} size={22} />
                <span className="font-medium">{nameOf(tr.to)}</span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {transfers.length > 0 && (
        <Link
          href={`/groups/${group.id}/transfer/new`}
          className="text-xs text-muted underline"
        >
          {t("bal.moveToGroup")}
        </Link>
      )}

      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold text-muted">{t("bal.payments")}</h3>
        {settlements && settlements.length > 0 ? (
          settlements.map((s) => {
            const canDelete =
              s.source === "manual_payment" &&
              (s.created_by === user.id || isOwner);
            return (
              <div key={s.id} className={row}>
                <span className="flex items-center gap-2">
                  <Avatar name={nameOf(s.from_member)} size={22} />
                  {nameOf(s.from_member)}
                  <span className="text-muted">{t("bal.paidWord")}</span>
                  <Avatar name={nameOf(s.to_member)} size={22} />
                  {nameOf(s.to_member)}
                  {s.note && (
                    <span className="text-xs text-muted"> · {s.note}</span>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-muted">
                    {formatMoney(s.amount, s.currency)}
                  </span>
                  {canDelete && (
                    <form action={deleteSettlement}>
                      <input type="hidden" name="groupId" value={group.id} />
                      <input
                        type="hidden"
                        name="settlementId"
                        value={s.id}
                      />
                      <ConfirmSubmit
                        confirm={t("bal.deletePaymentConfirm", {
                          amount: formatMoney(s.amount, s.currency),
                        })}
                      >
                        {t("common.delete")}
                      </ConfirmSubmit>
                    </form>
                  )}
                </span>
              </div>
            );
          })
        ) : (
          <p className="text-sm text-muted">{t("bal.noPayments")}</p>
        )}
      </div>

      {hasConversions && (
        <p className="text-xs text-muted">
          {t("bal.fxNote", { currency: gc })}
        </p>
      )}
    </section>
  );

  /* ---------- MEMBERS PANEL (server-rendered) ---------- */
  const membersPanel = (
    <section key="members" className="flex flex-col gap-3">
      {myMember && (
        <form
          action={updateMyGroupName}
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
        >
          <input type="hidden" name="groupId" value={group.id} />
          <label className="text-sm font-semibold">
            {t("members.yourName")}
          </label>
          <div className="flex gap-2">
            <input
              name="displayName"
              required
              maxLength={100}
              defaultValue={myMember.display_name}
              className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm"
            />
            <SubmitButton
              className="rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:bg-surface-2 disabled:opacity-50"
              pendingText="…"
            >
              {t("common.save")}
            </SubmitButton>
          </div>
          <p className="text-xs text-muted">{t("members.yourNameHint")}</p>
        </form>
      )}
      {myMember && (
        <NoAlcoholToggle
          groupId={group.id}
          memberId={myMember.id}
          checked={!!myMember.no_alcohol}
        />
      )}

      <MembersToolbar
        groupId={group.id}
        openSpots={(members ?? [])
          .filter((m) => !m.user_id && m.status === "active")
          .map((m) => ({ id: m.id, display_name: m.display_name }))}
      />
      <div className="flex flex-col gap-1.5">
        {members?.map((m) => (
          <div
            key={m.id}
            className={`${row} ${m.status === "inactive" ? "opacity-50" : ""}`}
          >
            <span className="flex flex-1 items-center gap-2.5 font-medium">
              <Avatar name={m.display_name} />
              {m.display_name}
              {m.id === myMemberId && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                  {t("members.me")}
                </span>
              )}
            </span>
            <div className="flex items-center gap-3 text-xs">
              {m.no_alcohol && m.user_id && (
                <NoAlcoholIcon title={t("members.noAlcohol")} />
              )}
              {m.role === "owner" && (
                <span className="text-muted">{t("members.owner")}</span>
              )}
              {!m.user_id && m.status === "active" && (
                <span className="text-muted">{t("members.notJoined")}</span>
              )}
              {m.status === "inactive" && (
                <span className="text-muted">{t("members.inactive")}</span>
              )}
              {!m.user_id && m.status === "active" && (
                <Link
                  href={`/groups/${group.id}/members/${m.id}/invite`}
                  className="font-semibold text-primary hover:underline"
                >
                  {t("members.inviteWord")}
                </Link>
              )}
              {isOwner && m.role !== "owner" && (
                <form action={setMemberStatus}>
                  <input type="hidden" name="groupId" value={group.id} />
                  <input type="hidden" name="memberId" value={m.id} />
                  <input
                    type="hidden"
                    name="status"
                    value={m.status === "active" ? "inactive" : "active"}
                  />
                  <SubmitButton
                    className="text-muted hover:text-ink disabled:opacity-50"
                    pendingText="…"
                  >
                    {m.status === "active"
                      ? t("common.remove")
                      : t("members.reactivate")}
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>
        ))}
      </div>
      {isOwner && (members?.length ?? 0) > 1 && (
        <MergeMembers
          groupId={group.id}
          members={(members ?? []).map((m) => ({
            id: m.id,
            display_name: m.display_name,
            role: m.role,
            user_id: m.user_id,
          }))}
        />
      )}

    </section>
  );

  return (
    <MemberPhotos groupId={id} members={members ?? []} photoIds={photoIds}>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 p-5 pb-28">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 flex-1 truncate text-2xl font-extrabold tracking-tight">
              {group.name}
            </h1>
            {group.archived_at && (
              <span
                title={t("archive.banner")}
                className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted ring-1 ring-line/60"
              >
                🗄️ {t("group.archivedPill")}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5 rounded-2xl border border-line bg-surface px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t("group.myBalance")}
              </span>
              <span
                className={`text-2xl font-extrabold tabular-nums ${
                  myNet && myNet > 0
                    ? "text-pos"
                    : myNet && myNet < 0
                      ? "text-neg"
                      : "text-ink"
                }`}
              >
                {myNet && myNet > 0 ? "+" : ""}
                <Money amount={myNet ?? 0} currency={gc} />
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-2xl border border-line bg-surface px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t("group.myShare")}
              </span>
              <span className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
                <span className="text-2xl font-extrabold">
                  <Money amount={Math.round(myShare)} currency={gc} />
                </span>
                <span className="text-sm font-semibold text-muted">
                  / {formatMoneyShort(totalSpent, gc)}
                </span>
              </span>
            </div>
          </div>
        </div>

        {paid === "1" && (
          <p role="status" className="rounded-xl bg-pos-bg px-3.5 py-2.5 text-sm font-medium text-pos">
            {t("group.paymentSaved")}
          </p>
        )}

        <GroupTabs
          initialTab={initialTab}
          showSwipeCue={(expenses?.length ?? 0) < 4}
          labels={[
            t("group.tabExpenses"),
            t("group.tabBalances"),
            t("group.tabMembers"),
          ]}
          panels={[
            <div key="expenses" className="flex flex-col gap-3">
              {isEmptyGroup && !group.parent_group_id && (
                <Link
                  href={`/groups/${group.id}/opening-balances`}
                  className="flex flex-col gap-0.5 rounded-xl border border-dashed border-line bg-surface-2 px-3.5 py-3 text-sm hover:bg-surface"
                >
                  <span className="font-semibold">{t("opening.cardTitle")}</span>
                  <span className="text-muted">{t("opening.cardBody")}</span>
                  <span className="font-semibold text-primary">
                    {t("opening.cardLink")}
                  </span>
                </Link>
              )}
              <ExpensesPanel
                recurring={recurring ?? []}
                groupId={group.id}
                groupCurrency={gc}
                members={(members ?? []).map((m) => ({
                  id: m.id,
                  display_name: m.display_name,
                }))}
                expenses={expenses ?? []}
                myMemberId={myMemberId}
                categories={group.categories}
                groupType={group.group_type}
              />
            </div>,
            balancesPanel,
            membersPanel,
          ]}
          trailing={
            isOwner && (
              <Link
                href={`/groups/${group.id}/edit`}
                aria-label={t("group.settings")}
                title={t("group.settings")}
                className="flex items-center rounded-lg px-2.5 py-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </Link>
            )
          }
          firstTabAction={
            !group.archived_at && (
            <>
              {/* fade the list out under the floating button so it sits on top */}
              <div
                aria-hidden
                className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-32 bg-gradient-to-t from-bg via-bg/85 to-transparent"
              />
              <KeyboardLink
                href={`/groups/${group.id}/expenses/new`}
                aria-label={t("group.fabAdd")}
                className="snow-cap snow-cap-wide fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary py-3.5 pl-4 pr-5 text-base font-bold text-primary-ink shadow-xl shadow-primary/40 ring-4 ring-bg transition-transform hover:bg-primary-hover active:scale-95"
              >
                <span className="text-2xl font-light leading-none">+</span>
                {t("group.fabAddShort")}
              </KeyboardLink>
            </>
            )
          }
        />
      </main>
    </MemberPhotos>
  );
}
