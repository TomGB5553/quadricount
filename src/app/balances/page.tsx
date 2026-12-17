import Image from "next/image";
import Link from "next/link";
import GroupsHeader from "./GroupsHeader";
import ChristmasTrain from "@/components/ChristmasTrain";
import XmasFlip from "@/components/XmasFlip";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { computeGroupBalances, settleUp } from "@/lib/balances";
import { getFxRate } from "@/lib/fx";
import { formatMoney } from "@/lib/money";
import { getT } from "@/lib/i18n/server";
import { serverToday } from "@/lib/amount";
import Avatar from "@/components/Avatar";
import { dismissArchivePrompt } from "@/app/groups/actions";
import { daysSince, dismissalResets, lastActivity, shouldSuggestArchive } from "@/lib/inactivity";

// "Overall" balance across every group the user belongs to, converted to their
// preferred currency. Members are matched across groups by account (user_id),
// so a counterparty only aggregates when they have an account in each group.
export default async function BalancesPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const t = await getT();

  const { data: profile } = await supabase
    .from("profiles")
    .select("preferred_currency")
    .eq("id", user.id)
    .maybeSingle();
  const pc = profile?.preferred_currency ?? "EUR";

  const { data: groups } = await supabase
    .from("groups")
    .select(
      "id, name, default_currency, archived_at, created_at, archive_prompt_dismissed_at, archive_prompt_dismissals, parent_group_id",
    )
    .order("name", { ascending: true });

  const archivedGroups = (groups ?? []).filter((g) => g.archived_at);

  const { data: members } = await supabase
    .from("group_members")
    .select("id, group_id, user_id, display_name, role, status");

  const { data: expenses } = await supabase
    .from("expenses")
    .select(
      "group_id, created_at, currency, fx_rate_to_group_currency, expense_payers(member_id, amount), expense_allocations(member_id, amount)",
    );

  const { data: settlements } = await supabase
    .from("settlements")
    .select(
      "group_id, created_at, currency, fx_rate_to_group_currency, from_member, to_member, amount",
    );

  // gift groups waiting on me (survey / contribute / buy) — see gift flow
  const { data: giftTodosRaw } = await supabase.rpc("my_gift_todos");
  const giftTodos = (giftTodosRaw ?? []) as {
    group_id: string;
    answered: boolean;
    has_plan: boolean;
    bought: boolean;
    is_payer: boolean;
  }[];

  const today = serverToday();
  const rateCache = new Map<string, number>();
  async function toPreferred(minor: number, from: string): Promise<number> {
    if (from === pc) return minor;
    let r = rateCache.get(from);
    if (r === undefined) {
      r = await getFxRate(from, pc, today);
      rateCache.set(from, r);
    }
    return Math.round(minor * r);
  }

  type GroupRow = {
    id: string;
    parentId: string | null;
    name: string;
    currency: string;
    myNet: number; // group currency
    myNetPc: number; // preferred currency
    suggestArchive: boolean; // dead group, owner only
    inactiveDays: number;
    resetDismissals: boolean;
  };
  const perGroup: GroupRow[] = [];
  let overall = 0;
  let converted = false;
  // key by user_id (aggregates across groups); people who haven't joined yet
  // (placeholders) are group-local, so they get their own per-group row
  const counterparties = new Map<
    string,
    {
      id: string;
      name: string;
      net: number;
      groupName: string | null; // set for placeholders only
      href: string; // where "Régler" goes
    }
  >();

  for (const g of (groups ?? []).filter((g) => !g.archived_at)) {
    const myMember = (members ?? []).find(
      (m) => m.group_id === g.id && m.user_id === user.id,
    );
    if (!myMember) continue;

    const gExp = (expenses ?? []).filter((e) => e.group_id === g.id);
    const gSet = (settlements ?? []).filter((s) => s.group_id === g.id);
    const { net } = computeGroupBalances(gExp, gSet);

    const myNet = net.get(myMember.id) ?? 0;
    const myNetPc = await toPreferred(myNet, g.default_currency);
    const last = lastActivity(g.created_at, [
      ...gExp.map((e) => e.created_at),
      ...gSet.map((s) => s.created_at),
    ]);
    const isOwner = myMember.role === "owner" && myMember.status === "active";
    perGroup.push({
      id: g.id,
      parentId: g.parent_group_id as string | null,
      name: g.name,
      currency: g.default_currency,
      myNet,
      myNetPc,
      suggestArchive:
        isOwner &&
        shouldSuggestArchive({
          lastActivity: last,
          dismissedAt: g.archive_prompt_dismissed_at,
          dismissals: g.archive_prompt_dismissals,
        }),
      inactiveDays: daysSince(last),
      resetDismissals: dismissalResets(last, g.archive_prompt_dismissed_at),
    });
    overall += myNetPc;
    if (g.default_currency !== pc) converted = true;

    for (const t of settleUp(net)) {
      let otherId: string | null = null;
      let sign = 0;
      if (t.from === myMember.id) {
        otherId = t.to;
        sign = -1; // I pay them -> I owe
      } else if (t.to === myMember.id) {
        otherId = t.from;
        sign = 1; // they pay me -> they owe me
      }
      if (!otherId) continue;

      const om = (members ?? []).find((m) => m.id === otherId);
      if (!om) continue;
      const amt = (await toPreferred(t.amount, g.default_currency)) * sign;
      // People with an account aggregate across groups. A placeholder can't
      // be matched across groups, so it stays its own row, settled in-group.
      const key = om.user_id ?? `m:${om.id}`;
      const entry = counterparties.get(key) ?? {
        id: key,
        name: om.display_name,
        net: 0,
        groupName: om.user_id ? null : g.name,
        href: om.user_id
          ? `/balances/settle/${om.user_id}`
          : `/groups/${g.id}/expenses/new?mode=payment&from=${t.from}&to=${t.to}&amount=${(
              t.amount / 100
            ).toFixed(2)}`,
      };
      entry.net += amt;
      entry.name = om.display_name;
      counterparties.set(key, entry);
    }
  }
  perGroup.sort((a, b) => Math.abs(b.myNet) - Math.abs(a.myNet));

  const people = [...counterparties.values()]
    .filter((p) => p.net !== 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  // Truly settled: in at least one group, and no balance left anywhere
  const allSettled =
    perGroup.length > 0 &&
    people.length === 0 &&
    perGroup.every((r) => r.myNet === 0);

  const tone = (n: number) =>
    n > 0 ? "text-pos" : n < 0 ? "text-neg" : "text-muted";

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-5">
      {allSettled && (
        // Jean Claude celebrates when nobody owes anybody. The picture has a
        // transparent background, so it sits on the themed card in both modes.
        <section className="xmas-snowtop relative flex flex-col items-center gap-1 rounded-2xl bg-pos-bg px-5 pb-5 pt-3 text-center shadow-sm ring-1 ring-pos/25">
          <Image
            src="/jean-claude-all-settled.png"
            alt="Jean Claude"
            width={800}
            height={780}
            priority
            className="no-xmas h-auto w-56 max-w-full"
          />
          <Image
            src="/jean-claude-xmas-settled.png"
            alt="Jean Claude"
            width={738}
            height={682}
            className="xmas-only h-auto w-56 max-w-full"
          />
          <span className="text-2xl font-extrabold tracking-tight text-pos">
            {t("overall.settledUp")}
          </span>
        </section>
      )}

      {perGroup.length > 0 && !allSettled && overall !== 0 && (
        // Holiday version (shown only when <html> has the "xmas" class):
        // Santa Jean Claude standing in the snow, the amount in a bauble hanging
        // from the top edge of the card.
        <XmasFlip back={<ChristmasTrain />}>
        <section
          className={`xmas-balance relative h-full overflow-hidden rounded-2xl shadow-sm ring-1 ${
            overall > 0 ? "xmas-balance-pos ring-pos/30" : "xmas-balance-neg ring-neg/30"
          }`}
        >
          <div className="relative flex items-end gap-2 pb-4 pl-2 pr-3">
            <Image
              src={overall > 0 ? "/jean-claude-xmas-owed.png" : "/jean-claude-xmas-owe.png"}
              alt=""
              width={715}
              height={680}
              className="relative z-[2] -mb-5 mt-3 h-auto w-[5.5rem] shrink-0"
            />
            <div className="relative z-[4] flex min-w-0 flex-1 flex-col self-center">
              <span className={`text-lg font-extrabold leading-tight ${tone(overall)}`}>
                {overall > 0 ? t("home.owed") : t("home.owe")}
              </span>
              <span className="text-xs font-semibold text-muted">
                {overall > 0 ? t("holiday.owedHint") : t("holiday.oweHint")}
              </span>
            </div>
            <div className="relative z-[4] flex shrink-0 flex-col items-center self-start pb-3">
              <span className="bauble-string" aria-hidden />
              <span className="bauble-cap" aria-hidden />
              <div className={`bauble ${overall > 0 ? "bauble-pos" : "bauble-neg"}`}>
                <span className="relative text-base font-extrabold leading-none tracking-tight">
                  {formatMoney(Math.abs(overall), pc)}
                </span>
              </div>
            </div>
          </div>
          <div className="snow-ground" aria-hidden />
        </section>
        </XmasFlip>
      )}

      {perGroup.length > 0 && !allSettled && (
        <section
          className={`${overall !== 0 ? "no-xmas" : ""} flex items-center justify-between gap-3 rounded-2xl p-5 shadow-sm ring-1 ${
            overall > 0
              ? "bg-pos-bg ring-pos/25"
              : overall < 0
                ? "bg-neg-bg ring-neg/25"
                : "bg-surface ring-line/60"
          }`}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className={`text-sm font-semibold ${tone(overall)}`}>
              {overall > 0
                ? t("home.owed")
                : overall < 0
                  ? t("home.owe")
                  : t("overall.settledUp")}
            </span>
            {overall !== 0 && (
              <span
                className={`text-3xl font-extrabold tracking-tight ${tone(overall)}`}
              >
                {formatMoney(Math.abs(overall), pc)}
              </span>
            )}
          </div>
          {overall !== 0 && (
            // Jean Claude, smaller here: happy when you're owed, sweating when you owe
            <Image
              src={overall > 0 ? "/jean-claude-owed.png" : "/jean-claude-owe.png"}
              alt=""
              width={820}
              height={720}
              priority
              className="-my-3 h-auto w-28 shrink-0"
            />
          )}
        </section>
      )}

      {(() => {
        const cards = giftTodos.flatMap((g) => {
          const row = perGroup.find((r) => r.id === g.group_id);
          if (!row) return [];
          const href = `/groups/${g.group_id}`;
          if (g.bought && row.myNet < 0)
            return [{ key: g.group_id, href, name: row.name,
              text: t("giftflow.todoRefund", { amount: formatMoney(-row.myNet, row.currency) }),
              cta: t("giftflow.todoRefundCta") }];
          if (!g.answered && !g.has_plan)
            return [{ key: g.group_id, href, name: row.name,
              text: t("giftflow.todoSurvey"), cta: t("giftflow.todoSurveyCta") }];
          if (!g.answered && g.has_plan)
            return [{ key: g.group_id, href, name: row.name,
              text: t("giftflow.todoContribute"), cta: t("giftflow.todoContributeCta") }];
          if (g.is_payer && !g.bought)
            return [{ key: g.group_id, href, name: row.name,
              text: t("giftflow.todoBuy"), cta: t("giftflow.todoBuyCta") }];
          return [];
        });
        if (!cards.length) return null;
        return (
          <section className="flex flex-col gap-2">
            {cards.map((c) => (
              <Link
                key={c.key}
                href={c.href}
                data-tap
                className="flex items-center gap-3 rounded-2xl border-2 border-primary bg-linear-to-r from-primary/25 via-primary/10 to-surface px-3 py-3 shadow-md shadow-primary/25 transition-transform active:scale-[0.98]"
              >
                <span className="gift-wiggle grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-2xl shadow-sm">
                  🎁
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-primary">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                    </span>
                    {t("giftflow.todoBadge")}
                  </span>
                  <span className="line-clamp-2 font-bold leading-tight">{c.name.replace(/^🎁\s*/u, "")}</span>
                  <span className="text-sm leading-snug text-ink/80">{c.text}</span>
                </span>
                <span className="shrink-0 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-primary-ink shadow-sm">
                  {c.cta}
                </span>
              </Link>
            ))}
          </section>
        );
      })()}

      <section className="flex flex-col gap-3">
        <GroupsHeader title={t("groups.title")} />

        {perGroup.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
            {t("groups.empty")}
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {nestSubgroups(perGroup).map(({ row: r, nested }) => (
              <li key={r.id} className={nested ? "-mt-1 ml-6 flex items-center gap-1.5" : undefined}>
                {nested && (
                  <span aria-hidden className="shrink-0 text-muted">
                    ↳
                  </span>
                )}
                <Link
                  href={`/groups/${r.id}`}
                  className={`group flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border-l-4 bg-surface px-4 shadow-sm ${nested ? "py-2.5 text-sm" : "py-3.5"} ring-1 ring-line/60 transition-colors hover:bg-surface-2 active:bg-surface-2 ${
                    r.myNet > 0
                      ? "border-l-pos"
                      : r.myNet < 0
                        ? "border-l-neg"
                        : "border-l-line"
                  }`}
                >
                  <span className="min-w-0 truncate font-semibold">
                    {r.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`text-sm ${tone(r.myNet)} ${
                        r.myNet !== 0 ? "font-bold" : ""
                      }`}
                    >
                      {r.myNet > 0
                        ? `+${formatMoney(r.myNet, r.currency)}`
                        : r.myNet < 0
                          ? `−${formatMoney(-r.myNet, r.currency)}`
                          : t("overall.settled")}
                      {r.currency !== pc &&
                        r.myNet !== 0 &&
                        ` (≈ ${formatMoney(Math.abs(r.myNetPc), pc)})`}
                    </span>
                    <svg
                      aria-hidden
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5"
                    >
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </span>
                </Link>
                {r.suggestArchive && (
                  <div className="mx-2 flex items-center justify-between gap-2 rounded-b-lg bg-surface-2 px-3 py-2 text-xs ring-1 ring-line/60">
                    <span className="min-w-0 text-muted">
                      🗄️ {t("groups.inactive", { days: String(r.inactiveDays) })}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <form action={dismissArchivePrompt}>
                        <input type="hidden" name="groupId" value={r.id} />
                        <input type="hidden" name="reset" value={r.resetDismissals ? "1" : "0"} />
                        <button className="rounded-md px-2 py-1 font-semibold text-muted hover:text-ink">
                          {t("groups.notNow")}
                        </button>
                      </form>
                      <Link
                        href={`/groups/${r.id}/archive`}
                        className="rounded-md bg-primary/10 px-2.5 py-1 font-bold text-primary ring-1 ring-primary/25 hover:bg-primary/15"
                      >
                        {t("groups.archiveAction")}
                      </Link>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {archivedGroups.length > 0 && (
        <details className="group/arch flex flex-col gap-2">
          <summary className="cursor-pointer list-none text-sm font-semibold text-muted hover:text-ink">
            <span className="inline-block transition-transform group-open/arch:rotate-90">›</span>{" "}
            {t("groups.archived", { count: String(archivedGroups.length) })}
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {archivedGroups.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/groups/${g.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted ring-1 ring-line/60 hover:text-ink"
                >
                  <span className="truncate font-semibold">{g.name}</span>
                  <span className="shrink-0 text-xs">{t("groups.archivedTag")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {people.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold tracking-tight">
            {t("overall.acrossEveryone")}
          </h2>
          <ul className="flex flex-col gap-2.5">
            {people.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-xl bg-surface px-3.5 py-3 shadow-sm ring-1 ring-line/60"
              >
                <Avatar name={p.name} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    {p.name}
                  </div>
                  <div className="truncate text-sm">
                    <span className={`font-bold ${tone(p.net)}`}>
                      {p.net > 0
                        ? t("overall.owesYou", {
                            amount: formatMoney(p.net, pc),
                          })
                        : t("overall.youOweShort", {
                            amount: formatMoney(-p.net, pc),
                          })}
                    </span>
                    {p.groupName && (
                      <span className="text-xs text-muted">
                        {" "}
                        · {p.groupName}
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  href={p.href}
                  className="shrink-0 rounded-lg bg-primary/10 px-3.5 py-2 text-sm font-bold text-primary ring-1 ring-primary/25 transition-all hover:bg-primary/15 active:scale-[0.97]"
                >
                  {t("settleAll.button")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {converted && (
        <p className="text-xs text-muted">
          {t("overall.fxNote", { currency: pc })}
        </p>
      )}
    </main>
  );
}

// Put each sub-group (e.g. a gift group) right under its parent. A sub-group
// whose parent you're not in (or that's archived) just shows as a normal row.
function nestSubgroups<T extends { id: string; parentId: string | null }>(
  rows: T[],
): { row: T; nested: boolean }[] {
  const ids = new Set(rows.map((r) => r.id));
  const isChild = (r: T) => !!r.parentId && ids.has(r.parentId);
  const out: { row: T; nested: boolean }[] = [];
  for (const r of rows) {
    if (isChild(r)) continue;
    out.push({ row: r, nested: false });
    for (const c of rows) {
      if (c.parentId === r.id) out.push({ row: c, nested: true });
    }
  }
  return out;
}
