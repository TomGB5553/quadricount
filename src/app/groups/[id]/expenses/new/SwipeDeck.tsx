"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useMemberPhotos } from "@/components/MemberPhotos";
import NoAlcoholIcon from "@/components/NoAlcoholIcon";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Member } from "./SplitList";
import { makeProfiles, type Profile } from "./swipe-profiles";

// Easter egg: choose who shares the expense like on a dating app. Right = pays,
// left = spared. Opened by tapping the people count three times.

const FAR = 90; // px a card must be dragged to count
const HOLD_MS = 750; // the stamp stays readable before the card leaves
const FLY_MS = 450;

type Choice = { yes: boolean; flying: boolean };

const Heart = ({ size = 28 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 21s-7.5-4.9-10-9.4C.3 8.3 2 4.5 5.7 4.1 8.2 3.8 10.6 5 12 7.2 13.4 5 15.8 3.8 18.3 4.1 22 4.5 23.7 8.3 22 11.6 19.5 16.1 12 21 12 21z" />
  </svg>
);
const Cross = ({ size = 28 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

// Hearts flying up: a small burst on each "pays", a shower on the last screen.
function Hearts({ count, shower }: { count: number; shower?: boolean }) {
  const [hearts] = useState(() =>
    Array.from({ length: count }, () => ({
      x: shower ? Math.random() * 100 : 50 + (Math.random() - 0.5) * 30,
      dx: (Math.random() - 0.5) * (shower ? 80 : 260),
      size: 16 + Math.random() * 26,
      delay: Math.random() * (shower ? 1800 : 180),
      time: (shower ? 2600 : 900) + Math.random() * 700,
      color: ["#ff4d6d", "#ff8fa3", "#ffb347", "#f06595"][Math.floor(Math.random() * 4)],
    })),
  );
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${shower ? "z-0" : "z-20"}`}
    >
      {hearts.map((h, i) => (
        <span
          key={i}
          className={shower ? "swipe-shower" : "swipe-burst"}
          style={
            {
              left: `${h.x}%`,
              color: h.color,
              animationDelay: `${h.delay}ms`,
              animationDuration: `${h.time}ms`,
              "--dx": `${h.dx}px`,
            } as CSSProperties
          }
        >
          <Heart size={h.size} />
        </span>
      ))}
    </div>
  );
}

function Card({
  member,
  profile,
  noAlcohol,
  lean = 0,
}: {
  member: Member;
  profile: Profile;
  noAlcohol: boolean;
  lean?: number; // -1 (spared) to 1 (pays): how strongly the stamp shows
}) {
  const t = useT();
  const photo = useMemberPhotos().cardById[member.id];
  return (
    <div
      className="relative flex h-full flex-col justify-end overflow-hidden rounded-[28px] text-white shadow-xl"
      style={{ background: `linear-gradient(155deg, ${profile.from}, ${profile.to})` }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, already sized
        <img
          src={photo}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="absolute inset-x-0 top-[8%] text-center text-[min(46vw,190px)] font-extrabold leading-none text-white/90"
        >
          {[...member.display_name.trim()][0]?.toUpperCase()}
        </span>
      )}
      {/* green or red veil while leaning to one side */}
      <span
        aria-hidden
        className="absolute inset-0"
        style={{ background: lean > 0 ? "#12b886" : "#e03131", opacity: Math.abs(lean) * 0.35 }}
      />
      <div className="relative bg-gradient-to-t from-black/75 via-black/45 to-transparent px-5 pb-5 pt-16">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1 text-xs font-bold">
          <Heart size={13} /> {t("swipe.compatible", { n: profile.match })}
        </span>
        <p className="mt-2 flex items-center gap-2 text-[28px] font-extrabold leading-tight">
          <span className="min-w-0 [overflow-wrap:anywhere]">{member.display_name}</span>
          {noAlcohol && <NoAlcoholIcon size={24} title={t("members.noAlcoholShort")} className="shrink-0" />}
        </p>
        <p className="mt-0.5 text-[15px] leading-snug text-white/95">{profile.bio}</p>
      </div>
    </div>
  );
}

function Stamp({ yes, strength, landed }: { yes: boolean; strength: number; landed: boolean }) {
  const t = useT();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute top-[34%] z-10 rounded-2xl border-[5px] bg-white/95 px-4 py-1.5 text-[34px] font-black leading-none tracking-wide ${
        yes ? "left-1/2 border-[#0ca678] text-[#087f5b]" : "left-1/2 border-[#e03131] text-[#c92a2a]"
      } ${landed ? "swipe-stamp" : ""}`}
      style={
        {
          "--tilt": yes ? "-12deg" : "12deg",
          transform: `translateX(-50%) rotate(${yes ? -12 : 12}deg) scale(${0.7 + 0.3 * strength})`,
          opacity: strength,
        } as CSSProperties
      }
    >
      {t(yes ? "swipe.pays" : "swipe.spared")}
    </span>
  );
}

export default function SwipeDeck({
  members,
  noAlcoholIds,
  onDone,
  onClose,
}: {
  members: Member[];
  noAlcoholIds: string[];
  onDone: (included: Record<string, boolean>) => void;
  onClose: () => void; // leaves without changing anything
}) {
  const t = useT();
  const locale = useLocale();
  const { faceById } = useMemberPhotos();
  const [profiles] = useState(() => makeProfiles(members.length, locale));
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [drag, setDrag] = useState<number | null>(null); // px, null = not dragging
  const [choice, setChoice] = useState<Choice | null>(null);
  const start = useRef({ x: 0, time: 0 });
  const dialog = useRef<HTMLDivElement>(null);

  const i = answers.length;
  const member = members[i];
  const paying = members.filter((_, j) => answers[j]);

  function choose(yes: boolean) {
    if (choice || !member) return;
    setDrag(null);
    setChoice({ yes, flying: false });
    navigator.vibrate?.(yes ? [15, 60, 25] : 20); // Android only
  }

  // stamp, pause so it can be read, then off it goes
  useEffect(() => {
    if (!choice) return;
    const timer = setTimeout(
      () => {
        if (!choice.flying) setChoice({ ...choice, flying: true });
        else {
          setAnswers((a) => [...a, choice.yes]);
          setChoice(null);
        }
      },
      choice.flying ? FLY_MS : HOLD_MS,
    );
    return () => clearTimeout(timer);
  }, [choice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") choose(true);
      if (e.key === "ArrowLeft") choose(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const lean = choice ? (choice.yes ? 1 : -1) : Math.max(-1, Math.min(1, (drag ?? 0) / FAR));
  const x = choice ? (choice.yes ? 1 : -1) * (choice.flying ? 640 : 46) : (drag ?? 0);
  const round =
    "grid shrink-0 touch-manipulation place-items-center rounded-full bg-surface shadow-lg ring-1 ring-line transition-transform active:scale-90 disabled:opacity-40";

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={t("swipe.title")}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-bg px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] text-ink outline-none"
    >
      <div className="flex w-full max-w-sm items-center justify-between">
        <span className="flex items-center gap-1.5 text-lg font-extrabold text-[#d6336c] dark:text-[#ff8fa3]">
          <span className="swipe-beat">
            <Heart size={22} />
          </span>
          {t("swipe.title")}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.cancel")}
          className="-mr-1 grid size-11 place-items-center rounded-full text-muted"
        >
          <Cross size={22} />
        </button>
      </div>

      {member ? (
        <>
          <div aria-hidden className="mt-1 flex w-full max-w-sm gap-1">
            {members.map((m, j) => (
              <span
                key={m.id}
                className={`h-1 flex-1 rounded-full ${
                  j < i ? (answers[j] ? "bg-[#f06595]" : "bg-muted/60") : "bg-line"
                }`}
              />
            ))}
          </div>

          <div className="relative my-5 min-h-0 w-full max-w-sm flex-1">
            {members[i + 1] && (
              <div
                key={members[i + 1].id}
                className="absolute inset-0 transition-transform duration-300"
                style={{
                  transform: choice?.flying ? "none" : `scale(${0.93 + 0.04 * Math.abs(lean)}) translateY(14px)`,
                }}
              >
                <Card
                  member={members[i + 1]}
                  profile={profiles[i + 1]}
                  noAlcohol={noAlcoholIds.includes(members[i + 1].id)}
                />
              </div>
            )}
            <div
              key={member.id}
              data-swipe-card
              onPointerDown={(e) => {
                if (choice || !e.isPrimary) return;
                start.current = { x: e.clientX, time: e.timeStamp };
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag(0);
              }}
              onPointerMove={(e) => drag !== null && setDrag(e.clientX - start.current.x)}
              onPointerUp={(e) => {
                if (drag === null) return;
                const dx = e.clientX - start.current.x;
                const speed = dx / Math.max(1, e.timeStamp - start.current.time);
                if (Math.abs(dx) > FAR || (Math.abs(dx) > 30 && Math.abs(speed) > 0.5)) choose(dx > 0);
                else setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
              className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
              style={{
                transform: `translateX(${x}px) rotate(${x * 0.045}deg)`,
                transition:
                  drag !== null
                    ? "none"
                    : choice?.flying
                      ? `transform ${FLY_MS}ms cubic-bezier(0.5, 0, 0.9, 0.6)`
                      : "transform 320ms cubic-bezier(0.2, 1.5, 0.4, 1)",
              }}
            >
              <Card
                member={member}
                profile={profiles[i]}
                noAlcohol={noAlcoholIds.includes(member.id)}
                lean={lean}
              />
              {lean !== 0 && (
                <Stamp key={String(!!choice)} yes={lean > 0} strength={Math.abs(lean)} landed={!!choice} />
              )}
            </div>
            {choice?.yes && <Hearts key={i} count={14} />}
          </div>

          <p aria-live="polite" className="sr-only">
            {choice
              ? `${member.display_name}: ${t(choice.yes ? "swipe.pays" : "swipe.spared")}`
              : `${member.display_name}, ${i + 1}/${members.length}`}
          </p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              disabled={!!choice}
              onClick={() => choose(false)}
              aria-label={t("swipe.leaveOut", { name: member.display_name })}
              className={`${round} size-16 text-[#e03131]`}
            >
              <Cross size={30} />
            </button>
            <button
              type="button"
              disabled={!!choice || i === 0}
              onClick={() => setAnswers((a) => a.slice(0, -1))}
              aria-label={t("swipe.undo")}
              className={`${round} size-12 text-[#e8960c]`}
            >
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9h10a5.5 5.5 0 0 1 0 11H9M4 9l4.5-4.5M4 9l4.5 4.5" />
              </svg>
            </button>
            <button
              type="button"
              disabled={!!choice}
              onClick={() => choose(true)}
              aria-label={t("swipe.include", { name: member.display_name })}
              className={`${round} size-16 text-[#e64980]`}
            >
              <Heart size={32} />
            </button>
          </div>
        </>
      ) : (
        <>
          {paying.length > 0 && <Hearts count={36} shower />}
          <div className="relative z-10 flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="swipe-match text-[40px] font-black italic leading-none text-[#d6336c] dark:text-[#ff8fa3]">
              {t(
                paying.length === 0
                  ? "swipe.noMatch"
                  : paying.length === members.length
                    ? "swipe.allMatch"
                    : "swipe.match",
              )}
            </p>
            {paying.length > 0 && (
              <div className="flex flex-wrap justify-center gap-y-2 pl-3">
                {members.map(
                  (m, j) =>
                    answers[j] && (
                      <span
                        key={m.id}
                        aria-hidden
                        className="-ml-3 grid size-14 place-items-center rounded-full border-4 border-bg text-xl font-extrabold text-white"
                        style={{ background: `linear-gradient(155deg, ${profiles[j].from}, ${profiles[j].to})` }}
                      >
                        {faceById[m.id] ? (
                          // eslint-disable-next-line @next/next/no-img-element -- private, already small
                          <img src={faceById[m.id]} alt="" className="size-full rounded-full object-cover" />
                        ) : (
                          [...m.display_name.trim()][0]?.toUpperCase()
                        )}
                      </span>
                    ),
                )}
              </div>
            )}
            <p className="text-[15px] text-muted">
              {paying.length === 0
                ? t("swipe.noMatchText")
                : t("swipe.matchText", { names: paying.map((m) => m.display_name).join(", ") })}
            </p>
          </div>
          <div className="relative z-10 flex w-full max-w-sm flex-col gap-2">
            {paying.length > 0 && (
              <button
                type="button"
                onClick={() => onDone(Object.fromEntries(members.map((m, j) => [m.id, answers[j]])))}
                className="min-h-13 rounded-full bg-primary px-5 font-semibold text-primary-ink active:scale-[0.98]"
              >
                {t("swipe.done")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAnswers([])}
              className="min-h-12 rounded-full px-5 font-semibold text-primary"
            >
              {t("swipe.again")}
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
