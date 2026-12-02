"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { formatMoney } from "@/lib/money";
import { parseMinor } from "@/lib/amount";
import { formatIban, type Payout, type PayoutMethod } from "@/lib/payout";
import type { Transfer } from "@/lib/balances";
import Avatar from "@/components/Avatar";
import {
  answerGift,
  confirmGiftPlan,
  markGiftBought,
  markGiftRefunded,
} from "./actions";

export type GiftState = {
  me: string;
  my_answer: { budget: number | null; can_advance: boolean } | null;
  members: number;
  answered: number;
  min_budget: number | null;
  contributors: string[];
  volunteers: string[];
  pending: string[];
  plan: {
    per_person: number;
    payer: string;
    expense_id: string | null;
    total: number | null;
  } | null;
};

const CHIPS = [1000, 2000, 3000, 5000];

type Props = {
  groupId: string;
  currency: string;
  state: GiftState;
  names: Record<string, string>;
  transfers: Transfer[];
  payoutByMember: Record<string, Payout>;
};

// Run a server action, keep the button busy, show its error if any.
function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if ("error" in res && res.error) setError(res.error);
    });
  return { pending, error, run };
}

function Card({ children, tone }: { children: React.ReactNode; tone?: "primary" }) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl p-4 ${
        tone === "primary"
          ? "bg-primary/10 ring-1 ring-primary/30"
          : "bg-surface ring-1 ring-line/60 shadow-sm"
      }`}
    >
      {children}
    </div>
  );
}

const btn =
  "rounded-xl bg-primary py-3 font-bold text-primary-ink transition-colors hover:bg-primary-hover disabled:opacity-50";
const btnGhost =
  "rounded-xl py-2 text-sm font-semibold text-muted transition-colors hover:text-ink";

export default function GiftFlow(props: Props) {
  const { state: s } = props;
  const t = useT();
  const plan = s.plan;
  const bought = !!plan?.expense_id;
  const iAmIn = s.contributors.includes(s.me);
  const iAnswered = !!s.my_answer;
  const [editing, setEditing] = useState(false);

  const myDebts = props.transfers.filter((tr) => tr.from === s.me);
  const owedToMe = props.transfers.filter((tr) => tr.to === s.me);

  return (
    <div className="flex flex-col gap-4">
      <Steps step={bought ? 3 : plan ? 2 : 1} />

      {/* ---------- what I need to do, first ---------- */}
      {myDebts.map((d) => (
        <RefundCard key={d.to} {...props} debt={d} />
      ))}

      {!plan && (!iAnswered || editing) && (
        <SurveyCard {...props} onDone={() => setEditing(false)} />
      )}

      {plan && !iAmIn && (!iAnswered || editing) && (
        <ContributeCard {...props} onDone={() => setEditing(false)} />
      )}

      {plan && !bought && plan.payer === s.me && <BoughtCard {...props} />}

      {/* ---------- where things stand ---------- */}
      {!plan && <SummaryCard {...props} />}
      {!plan && s.contributors.length > 0 && <PlanProposal {...props} />}
      {plan && <PlanCard {...props} owedToMe={owedToMe} />}

      {iAnswered && !editing && !(bought && iAmIn) && (
        <p className="text-center text-sm text-muted">
          {s.my_answer?.budget
            ? t("giftflow.yourAnswer", {
                amount: formatMoney(
                  plan && iAmIn ? plan.per_person : s.my_answer.budget,
                  props.currency,
                ),
              })
            : t("giftflow.youPassed")}{" "}
          {!(plan?.payer === s.me) && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              {t("giftflow.change")}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function Steps({ step }: { step: 1 | 2 | 3 }) {
  const t = useT();
  const labels = [t("giftflow.step1"), t("giftflow.step2"), t("giftflow.step3")];
  return (
    <ol className="flex items-center gap-1.5 text-xs font-semibold">
      {labels.map((l, i) => (
        <li
          key={l}
          className={`flex-1 rounded-full px-2 py-1.5 text-center ${
            i + 1 === step
              ? "bg-primary text-primary-ink"
              : i + 1 < step
                ? "bg-pos/15 text-pos"
                : "bg-surface-2 text-muted"
          }`}
        >
          {i + 1 < step ? "✓ " : ""}
          {l}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- step 1
function SurveyCard({
  groupId,
  currency,
  state: s,
  onDone,
}: Props & { onDone: () => void }) {
  const t = useT();
  const [budget, setBudget] = useState<number | null>(s.my_answer?.budget ?? null);
  const [other, setOther] = useState("");
  const [advance, setAdvance] = useState<boolean>(s.my_answer?.can_advance ?? false);
  const { pending, error, run } = useAction();

  const otherMinor = other ? parseMinor(other) : NaN;
  const chosen = other ? (otherMinor > 0 ? otherMinor : null) : budget;

  return (
    <Card tone="primary">
      <p className="font-bold">{t("giftflow.surveyQ1")}</p>
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setBudget(c);
              setOther("");
            }}
            className={`rounded-full px-4 py-2 text-sm font-bold ${
              budget === c && !other
                ? "bg-primary text-primary-ink"
                : "bg-surface text-ink ring-1 ring-line"
            }`}
          >
            {formatMoney(c, currency).replace(/[,.]00/, "")}
          </button>
        ))}
        <input
          inputMode="decimal"
          placeholder={t("giftflow.other")}
          value={other}
          onChange={(e) => setOther(e.target.value)}
          className={`w-24 rounded-full bg-surface px-4 py-2 text-sm ring-1 ${
            other ? "ring-primary" : "ring-line"
          }`}
        />
      </div>

      <p className="mt-1 font-bold">{t("giftflow.surveyQ2")}</p>
      <div className="flex gap-2">
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            onClick={() => setAdvance(v)}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold ${
              advance === v
                ? "bg-primary text-primary-ink"
                : "bg-surface text-ink ring-1 ring-line"
            }`}
          >
            {v ? t("giftflow.advanceYes") : t("giftflow.advanceNo")}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{t("giftflow.anonymous")}</p>

      {error && <p className="text-sm text-neg">{error}</p>}
      <button
        type="button"
        disabled={!chosen || pending}
        onClick={() =>
          run(async () => {
            const r = await answerGift(groupId, chosen, advance);
            if ("ok" in r) onDone();
            return r;
          })
        }
        className={btn}
      >
        {chosen
          ? t("giftflow.countMeIn", { amount: formatMoney(chosen, currency) })
          : t("giftflow.pickAmount")}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const r = await answerGift(groupId, null, false);
            if ("ok" in r) onDone();
            return r;
          })
        }
        className={btnGhost}
      >
        {t("giftflow.pass")}
      </button>
    </Card>
  );
}

function SummaryCard({ state: s, names, currency }: Props) {
  const t = useT();
  return (
    <Card>
      <p className="text-sm font-semibold">
        {t("giftflow.answered", { n: String(s.answered), total: String(s.members) })}
      </p>
      <ul className="flex flex-col gap-1 text-sm text-muted">
        {s.min_budget && (
          <li>💶 {t("giftflow.minBudget", { amount: formatMoney(s.min_budget, currency) })}</li>
        )}
        <li>
          🙋{" "}
          {s.volunteers.length
            ? t("giftflow.volunteers", {
                names: s.volunteers.map((v) => names[v]).join(", "),
              })
            : t("giftflow.noVolunteer")}
        </li>
        {s.pending.length > 0 && (
          <li>
            ⏳ {t("giftflow.waitingFor", { names: s.pending.map((p) => names[p]).join(", ") })}
          </li>
        )}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- step 2
function PlanProposal({ groupId, currency, state: s, names }: Props) {
  const t = useT();
  const suggestedPayer = s.volunteers[0] ?? (s.contributors.includes(s.me) ? s.me : s.contributors[0]);
  const [payer, setPayer] = useState(suggestedPayer);
  const [amount, setAmount] = useState(((s.min_budget ?? 0) / 100).toString());
  const { pending, error, run } = useAction();
  const per = parseMinor(amount);
  const candidates = s.volunteers.length ? s.volunteers : s.contributors;

  return (
    <Card tone="primary">
      <p className="font-bold">🎁 {t("giftflow.suggested")}</p>
      <div className="flex items-center gap-2 text-sm">
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-20 rounded-lg bg-surface px-2 py-1.5 text-center font-bold ring-1 ring-line"
        />
        <span>
          {t("giftflow.eachTotal", {
            n: String(s.contributors.length),
            total: per > 0 ? formatMoney(per * s.contributors.length, currency) : "—",
          })}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t("giftflow.whoPays")}</span>
        <div className="flex flex-wrap gap-2">
          {candidates.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setPayer(c)}
              className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-semibold ${
                payer === c ? "bg-primary text-primary-ink" : "bg-surface ring-1 ring-line"
              }`}
            >
              <Avatar name={names[c]} size={22} />
              {names[c]}
            </button>
          ))}
        </div>
      </div>
      {s.pending.length > 0 && (
        <p className="text-xs text-muted">{t("giftflow.lateJoin")}</p>
      )}
      {error && <p className="text-sm text-neg">{error}</p>}
      <button
        type="button"
        disabled={!(per > 0) || !payer || pending}
        onClick={() => run(() => confirmGiftPlan(groupId, per, payer))}
        className={btn}
      >
        {t("giftflow.confirmPlan")}
      </button>
    </Card>
  );
}

function PlanCard({
  state: s,
  names,
  currency,
  owedToMe,
}: Props & { owedToMe: Transfer[] }) {
  const t = useT();
  const plan = s.plan!;
  const bought = !!plan.expense_id;
  const n = s.contributors.length;
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-bold">
          {bought
            ? t("giftflow.boughtFor", { amount: formatMoney(plan.total ?? 0, currency) })
            : t("giftflow.planLine", { amount: formatMoney(plan.per_person, currency) })}
        </p>
        {bought && n > 0 && (
          <span className="shrink-0 text-sm text-muted">
            {t("giftflow.shareEach", {
              amount: formatMoney(Math.round((plan.total ?? 0) / n), currency),
            })}
          </span>
        )}
      </div>
      <p className="text-sm text-muted">
        💳 {t("giftflow.payerLine", { name: names[plan.payer] })}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {s.contributors.map((c) => (
          <span
            key={c}
            className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2.5 text-xs font-semibold"
          >
            <Avatar name={names[c]} size={20} />
            {names[c]}
          </span>
        ))}
      </div>
      {s.pending.length > 0 && (
        <p className="text-xs text-muted">
          ⏳ {t("giftflow.notYet", { names: s.pending.map((p) => names[p]).join(", ") })}
        </p>
      )}
      {bought && plan.payer === s.me && (
        <div className="flex flex-col gap-1 border-t border-line pt-3 text-sm">
          {owedToMe.length === 0 ? (
            <p className="font-semibold text-pos">🎉 {t("giftflow.allPaid")}</p>
          ) : (
            owedToMe.map((o) => (
              <p key={o.from} className="flex justify-between">
                <span>{names[o.from]}</span>
                <span className="font-semibold text-pos">
                  {t("giftflow.owesYou", { amount: formatMoney(o.amount, currency) })}
                </span>
              </p>
            ))
          )}
        </div>
      )}
    </Card>
  );
}

function ContributeCard({ groupId, currency, state: s, names, onDone }: Props & { onDone: () => void }) {
  const t = useT();
  const plan = s.plan!;
  const bought = !!plan.expense_id;
  const { pending, error, run } = useAction();
  const n = s.contributors.length + 1;
  const myShare = bought ? Math.ceil((plan.total ?? 0) / n) : plan.per_person;
  return (
    <Card tone="primary">
      <p className="font-bold">🎁 {t("giftflow.contributeQ")}</p>
      <p className="text-sm">
        {bought
          ? t("giftflow.contributeBought", {
              amount: formatMoney(myShare, currency),
              name: names[plan.payer],
            })
          : t("giftflow.contributePlan", {
              amount: formatMoney(myShare, currency),
              name: names[plan.payer],
            })}
      </p>
      {error && <p className="text-sm text-neg">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const r = await answerGift(groupId, plan.per_person, false);
            if ("ok" in r) onDone();
            return r;
          })
        }
        className={btn}
      >
        {t("giftflow.imIn", { amount: formatMoney(myShare, currency) })}
      </button>
      {!s.my_answer && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await answerGift(groupId, null, false);
              if ("ok" in r) onDone();
              return r;
            })
          }
          className={btnGhost}
        >
          {t("giftflow.pass")}
        </button>
      )}
    </Card>
  );
}

function BoughtCard({ groupId, currency, state: s }: Props) {
  const t = useT();
  const plan = s.plan!;
  const [amount, setAmount] = useState(
    ((plan.per_person * s.contributors.length) / 100).toString(),
  );
  const { pending, error, run } = useAction();
  const minor = parseMinor(amount);
  return (
    <Card tone="primary">
      <p className="font-bold">🛍️ {t("giftflow.youBuy")}</p>
      <label className="flex items-center gap-2 text-sm">
        {t("giftflow.realPrice")}
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-24 rounded-lg bg-surface px-2 py-1.5 text-center font-bold ring-1 ring-line"
        />
        {currency}
      </label>
      {error && <p className="text-sm text-neg">{error}</p>}
      <button
        type="button"
        disabled={!(minor > 0) || pending}
        onClick={() => run(() => markGiftBought(groupId, minor))}
        className={btn}
      >
        {t("giftflow.iBoughtIt")}
      </button>
    </Card>
  );
}

// ---------------------------------------------------------------- step 3
function RefundCard({
  groupId,
  currency,
  names,
  payoutByMember,
  debt,
}: Props & { debt: Transfer }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const payout = payoutByMember[debt.to];
  return (
    <Card tone="primary">
      <p className="text-lg font-bold">
        {t("giftflow.youOwe", {
          amount: formatMoney(debt.amount, currency),
          name: names[debt.to],
        })}
      </p>
      {payout && payout.methods.length > 0 ? (
        <div className="flex flex-col gap-2">
          {payout.methods.map((m, i) => (
            <PayButton key={i} m={m} />
          ))}
          {payout.note && <p className="text-xs text-muted">{payout.note}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted">
          {t("giftflow.noPayout", { name: names[debt.to] })}
        </p>
      )}
      {error && <p className="text-sm text-neg">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(() => markGiftRefunded(groupId, debt.from, debt.to, debt.amount, currency))
        }
        className={btn}
      >
        ✓ {t("giftflow.iPaid")}
      </button>
    </Card>
  );
}

function PayButton({ m }: { m: PayoutMethod }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  const base =
    "flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-sm font-semibold ring-1 ring-line";

  if (m.kind === "revolut") {
    return (
      <a
        href={`https://revolut.me/${encodeURIComponent(m.value)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={base}
      >
        <span>{t("giftflow.payRevolut")}</span>
        <span className="text-muted">@{m.value} ↗</span>
      </a>
    );
  }
  if (m.kind === "wero") {
    return (
      <button type="button" onClick={() => copy(m.value)} className={base}>
        <span>{t("giftflow.payWero")}</span>
        <span className="text-muted">
          {copied ? t("common.copied") : `${m.value} · ${t("common.copy")}`}
        </span>
      </button>
    );
  }
  return (
    <button type="button" onClick={() => copy(m.value)} className={base}>
      <span>{t("giftflow.payIban")}</span>
      <span className="truncate font-mono text-xs text-muted">
        {copied ? t("common.copied") : formatIban(m.value)}
      </span>
    </button>
  );
}
