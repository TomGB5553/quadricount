"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useT } from "@/lib/i18n/client";

// Animated mini-screens for the "What's new" popup. Each demo is a list of
// frames: a tiny replica of a real screen plus where the finger taps on it.
// Labels come from the real dictionaries so the demo matches the app.
//
// To add a demo: write a function returning Frame[], register it in DEMOS,
// and give the slide one caption per frame in src/lib/whats-new.ts.

export type DemoId = "gift" | "recurring" | "calc" | "exact";

type Frame = {
  screen: ReactNode;
  tap?: [number, number]; // finger position, % of the screen (x, y)
};

const STEP_MS = 2300;
const LAST_STEP_MS = 3200;

export default function WhatsNewDemo({ id, captions }: { id: DemoId; captions: string[] }) {
  // `id` never changes for a mounted demo (the modal keys it by slide), so
  // the same hooks run on every render.
  const frames = DEMOS[id]();
  const [step, setStep] = useState(0);
  const count = Math.min(frames.length, captions.length || frames.length);
  const frame = frames[step];
  const next = () => setStep((s) => (s + 1) % count);

  // auto-advance, restarting the timer whenever the step changes (incl. taps)
  useEffect(() => {
    const t = setTimeout(next, step === count - 1 ? LAST_STEP_MS : STEP_MS);
    return () => clearTimeout(t);
  });

  return (
    <div className="flex w-full flex-col items-center">
      <button
        type="button"
        onClick={next}
        aria-label={captions[step]}
        className="relative h-56 w-full overflow-hidden rounded-2xl border-[5px] border-ink/85 bg-bg text-left shadow-inner"
      >
        <div key={step} className="wn-frame absolute inset-0">
          {frame.screen}
        </div>

        {/* finger: glides to the target, then presses */}
        <span
          aria-hidden
          className="pointer-events-none absolute z-10 transition-all duration-500 ease-out"
          style={{
            left: `${frame.tap?.[0] ?? 85}%`,
            top: `${frame.tap?.[1] ?? 110}%`,
            opacity: frame.tap ? 1 : 0,
          }}
        >
          {frame.tap && (
            <span
              key={`r${step}`}
              className="wn-ripple absolute left-0 top-0 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/40"
            />
          )}
          <span key={`f${step}`} className="wn-press block -translate-x-[35%] translate-y-[2px] text-[28px] drop-shadow">
            👆
          </span>
        </span>
      </button>

      {/* numbered caption for the current step */}
      <p key={step} className="wn-frame mt-3 flex min-h-[2.75rem] items-start justify-center gap-2 text-center text-[15px] font-bold leading-snug">
        <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs text-primary-ink">
          {step + 1}
        </span>
        <span>{captions[step]}</span>
      </p>

    </div>
  );
}

// ─── Building blocks for the mini-screens ────────────────────────────────────

function useSample() {
  const fr = useLocale() === "fr";
  return {
    fr,
    group: fr ? "Week-end à Lyon" : "Weekend in Lyon",
    rows: fr
      ? [["Restaurant", "84 €", "Max"], ["Courses", "36 €", "Léa"]]
      : [["Restaurant", "€84", "Max"], ["Groceries", "€36", "Léa"]],
    money: (n: number) => (fr ? `${n} €` : `€${n}`),
  };
}

function Dot({ name, tone = "bg-primary/70" }: { name: string; tone?: string }) {
  return (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${tone}`}>
      {name[0]}
    </span>
  );
}

function TopBar({ title }: { title: string }) {
  return (
    <div className="border-b border-line bg-surface px-3 py-2 text-[12px] font-extrabold">{title}</div>
  );
}

function GroupScreen({ rows, title }: { rows?: ReactNode; title?: string }) {
  const s = useSample();
  return (
    <div className="flex h-full flex-col">
      <TopBar title={title ?? s.group} />
      <div className="flex flex-col gap-1.5 p-2.5">
        {rows ??
          s.rows.map(([label, amount, who]) => (
            <div key={label} className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5 text-[11px] shadow-sm">
              <Dot name={who} />
              <span className="flex-1 font-semibold">{label}</span>
              <span className="font-bold">{amount}</span>
            </div>
          ))}
      </div>
      <span className="absolute bottom-3 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-primary text-xl font-bold text-primary-ink shadow-md">
        +
      </span>
    </div>
  );
}

function Tabs({ active }: { active?: number }) {
  const t = useT();
  const labels = [t("add.tabExpense"), t("add.tabPayment"), t("add.tabGift")];
  return (
    <div className="m-2.5 flex gap-0.5 rounded-lg bg-surface-2 p-0.5">
      {labels.map((l, i) => (
        <span
          key={l}
          className={`flex-1 truncate rounded-md px-1 py-1 text-center text-[10px] font-semibold ${
            i === active ? "bg-surface text-ink shadow-sm" : "text-muted"
          }`}
        >
          {l}
        </span>
      ))}
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 text-[10px] font-medium">
      {label}
      <span className={`rounded-md border bg-surface px-2 py-1 text-[11px] ${strong ? "border-primary ring-2 ring-primary/25" : "border-line"}`}>
        {value}
      </span>
    </div>
  );
}

function Chip({ children, on }: { children: ReactNode; on?: boolean }) {
  return (
    <span
      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        on ? "bg-primary text-primary-ink" : "bg-surface-2 text-ink"
      }`}
    >
      {children}
    </span>
  );
}

// ─── Demos ───────────────────────────────────────────────────────────────────

function useGiftFrames(): Frame[] {
  const t = useT();
  const s = useSample();
  const friends = ["Léa", "Max", "Zoé"];
  return [
    { screen: <GroupScreen />, tap: [50, 84] },
    {
      screen: (
        <div className="h-full">
          <Tabs active={0} />
          <div className="mx-2.5 flex flex-col gap-1.5 opacity-50">
            <Field label="" value="…" />
            <Field label="" value="…" />
          </div>
        </div>
      ),
      tap: [84, 12],
    },
    {
      screen: (
        <div className="h-full">
          <Tabs active={2} />
          <div className="mx-2.5 flex flex-col gap-2 rounded-xl border border-line bg-surface p-2.5">
            <span className="text-[11px] font-bold">{t("gift.whoFor")}</span>
            <span className="text-[10px] text-muted">🔒 {t("gift.hiddenFrom", { names: "Léa" })}</span>
            <div className="flex gap-1.5">
              {friends.map((f) => (
                <Chip key={f}>
                  <Dot name={f} tone="bg-ink/40" />
                  {f}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      ),
      tap: [20, 56],
    },
    {
      screen: (
        <div className="flex h-full flex-col">
          <TopBar title={t("gift.defaultName", { names: "Léa" })} />
          <div className="m-2.5 flex flex-col gap-2 rounded-xl border border-line bg-surface p-2.5">
            <span className="text-[11px] font-bold">{t("giftflow.surveyQ1")}</span>
            <div className="flex gap-1.5">
              {[10, 20, 30].map((n) => (
                <Chip key={n} on={n === 20}>
                  {s.money(n)}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      ),
      tap: [40, 42],
    },
    {
      screen: (
        <div className="flex h-full flex-col">
          <TopBar title={t("gift.defaultName", { names: "Léa" })} />
          <div className="m-2.5 flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-pos">✓ {t("giftflow.boughtFor", { amount: s.money(60) })}</span>
            {["Max", "Zoé"].map((f) => (
              <div key={f} className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5 text-[11px] shadow-sm">
                <Dot name={f} />
                <span className="flex-1 font-semibold">
                  {f} {t("giftflow.owesYou", { amount: s.money(20) })}
                </span>
                <span className="rounded bg-ink px-1.5 py-0.5 text-[9px] font-bold text-bg">Revolut</span>
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold text-primary">Wero</span>
              </div>
            ))}
          </div>
        </div>
      ),
    },
  ];
}

function useRecurringFrames(): Frame[] {
  const t = useT();
  const s = useSample();
  const rent = s.fr ? "Loyer" : "Rent";
  const flat = s.fr ? "Colocation" : "Flatshare";
  const form = (repeat: string, strong: boolean) => (
    <div className="h-full">
      <Tabs active={0} />
      <div className="mx-2.5 flex flex-col gap-1.5">
        <Field label={t("expForm.whatFor")} value={rent} />
        <div className="flex gap-1.5">
          <div className="flex-1"><Field label={t("expForm.amount")} value={s.money(800)} /></div>
          <div className="flex-1"><Field label={t("expForm.date")} value={s.fr ? "1 déc." : "Dec 1"} /></div>
        </div>
        <Field label={t("recurring.repeat")} value={`${repeat}  ▾`} strong={strong} />
      </div>
    </div>
  );
  const options = [t("recurring.never"), t("recurring.weekly"), t("recurring.monthly"), t("recurring.yearly")];
  return [
    { screen: <GroupScreen title={flat} />, tap: [50, 84] },
    { screen: form(t("recurring.never"), false), tap: [30, 80] },
    {
      screen: (
        <div className="relative h-full">
          {form(t("recurring.never"), true)}
          <div className="absolute inset-x-6 top-8 flex flex-col overflow-hidden rounded-xl border border-line bg-surface text-[11px] shadow-xl">
            {options.map((o, i) => (
              <span key={o} className={`px-3 py-2 ${i === 2 ? "bg-primary/15 font-bold text-primary" : ""}`}>
                {o}
              </span>
            ))}
          </div>
        </div>
      ),
      tap: [45, 61],
    },
    {
      screen: (
        <GroupScreen
          title={flat}
          rows={(s.fr ? ["1 déc.", "1 nov.", "1 oct."] : ["Dec 1", "Nov 1", "Oct 1"]).map((d) => (
            <div key={d} className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5 text-[11px] shadow-sm">
              <span className="text-[13px]">🔁</span>
              <span className="flex-1 font-semibold">
                {rent} <span className="font-normal text-muted">· {d}</span>
              </span>
              <span className="font-bold">{s.money(800)}</span>
            </div>
          ))}
        />
      ),
    },
  ];
}

function useCalcFrames(): Frame[] {
  const t = useT();
  const form = (amount: string, done?: boolean) => (
    <div className="h-full">
      <Tabs active={0} />
      <div className="mx-2.5 flex flex-col gap-2">
        <Field label={t("expForm.whatFor")} value="Restaurant" />
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Field label={t("expForm.amount")} value={done ? `${amount} ✓` : amount} strong={!done} />
            {!done && <span className="absolute bottom-0.5 right-2 text-[14px] font-bold text-primary">+</span>}
          </div>
          <div className="w-16"><Field label={t("expForm.currency")} value="EUR" /></div>
        </div>
        <Field label={t("expForm.paidBy")} value="Max" />
      </div>
    </div>
  );
  return [
    { screen: <GroupScreen />, tap: [50, 84] },
    { screen: form("20"), tap: [66, 58] },
    { screen: form("20+30"), tap: [40, 80] },
    { screen: form("50", true) },
  ];
}

function useExactFrames(): Frame[] {
  const t = useT();
  const s = useSample();
  const names = ["Ana", "Hugo", "Léa", "Max", "Tom"];
  const methods = [t("expForm.methodEqual"), t("expForm.methodExact"), t("expForm.methodPercent"), t("expForm.methodShares")];
  const total = 90;
  const screen = (method: number, box: number, chips: number[], owed: number[]) => {
    const left = total - owed.reduce((a, b) => a + b, 0);
    return (
      <div className="flex h-full flex-col gap-1 p-1.5">
        <div className="flex gap-0.5 rounded-lg bg-surface p-0.5">
          {methods.map((m, i) => (
            <span
              key={m}
              className={`flex-1 rounded-md py-1 text-center text-[10px] font-semibold ${i === method ? "bg-primary text-primary-ink" : "text-muted"}`}
            >
              {m}
            </span>
          ))}
        </div>
        {method === 1 && (
          <>
            <div className={`px-1 text-[10px] font-semibold ${left ? "text-[#8F5600] dark:text-[#E9B45C]" : "text-pos"}`}>
              {s.money(total - left)} / {s.money(total)}
              <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-line">
                <div className={`h-full ${left ? "bg-[#D08A1D]" : "bg-pos"}`} style={{ width: `${(100 * (total - left)) / total}%` }} />
              </div>
            </div>
            <span className={`rounded-xl border-2 border-primary bg-surface py-0.5 text-center text-[15px] font-bold ${box ? "" : "text-muted/50"}`}>
              {s.money(box)}
            </span>
            <div className="flex h-5 gap-1.5">
              {chips.map((c) => (
                <Chip key={c} on={c === box}>{s.money(c)}</Chip>
              ))}
            </div>
          </>
        )}
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {names.map((n, i) => {
            const on = method === 0 || owed[i] > 0;
            return (
              <div key={n} className="flex h-[17px] items-center gap-1.5 px-2 text-[10px]">
                <span
                  className={`grid size-3 place-items-center rounded-[3px] border text-[8px] leading-none ${on ? "border-primary bg-primary text-primary-ink" : "border-muted/50"}`}
                >
                  {on && "✓"}
                </span>
                <span className={on ? "" : "text-muted"}>{n}</span>
                {owed[i] > 0 && <b className="ml-auto">{s.money(owed[i])}</b>}
              </div>
            );
          })}
        </div>
      </div>
    );
  };
  return [
    { screen: screen(0, 0, [], []), tap: [38, 9] },
    { screen: screen(1, 20, [], []), tap: [50, 38] },
    { screen: screen(1, 20, [20], [20, 20, 20]), tap: [12, 75] },
    { screen: screen(1, 10, [10, 20], [20, 20, 20, 10]), tap: [12, 83] },
    { screen: screen(1, 20, [10, 20], [20, 20, 20, 10]), tap: [31, 51] },
    { screen: screen(1, 20, [10, 20], [20, 20, 20, 10, 20]) },
  ];
}

const DEMOS: Record<DemoId, () => Frame[]> = {
  gift: useGiftFrames,
  recurring: useRecurringFrames,
  calc: useCalcFrames,
  exact: useExactFrames,
};
