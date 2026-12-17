"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Announcement } from "@/lib/whats-new";
import { markWhatsNewSeen } from "@/lib/whats-new-actions";
import WhatsNewDemo from "./WhatsNewDemos";

// Popup with one slide per feature: an animated demo of the real screens plus
// an "Essayer" button that opens the feature in the user's most recent group.
// Several pending announcements are chained into one deck. In preview mode
// (/whats-new/<id>), closing saves nothing and offers a replay button.
export default function WhatsNewModal({
  announcements,
  groupId,
  preview = false,
}: {
  announcements: Announcement[];
  groupId: string | null; // fills `{group}` in slide links
  preview?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [, startTransition] = useTransition();
  const touchX = useRef<number | null>(null);

  const slides = announcements.flatMap((a) => a.slides);
  const last = step === slides.length - 1;
  const slide = slides[step];
  const ctaHref =
    slide.cta && (!slide.cta.href.includes("{group}") || groupId)
      ? slide.cta.href.replace("{group}", groupId ?? "")
      : null;

  const go = (to: number) => {
    if (to < 0 || to >= slides.length) return;
    setDir(to > step ? "next" : "prev");
    setStep(to);
  };

  const close = () => {
    setOpen(false);
    if (!preview) startTransition(() => markWhatsNewSeen());
  };

  // keyboard: Esc closes, arrows move
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") go(step + 1);
      if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    // no page scrolling behind the popup
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  });

  if (!open) {
    return preview ? (
      <button
        type="button"
        onClick={() => {
          setStep(0);
          setOpen(true);
        }}
        className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg shadow-lg"
      >
        ↺ {t("whatsNew.eyebrow")}
      </button>
    ) : null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("whatsNew.eyebrow")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-5 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        className="wn-in relative flex w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-bg shadow-2xl ring-1 ring-line/60"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (dx < -50) go(step + 1);
          if (dx > 50) go(step - 1);
        }}
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-primary">
            ✨ {t("whatsNew.eyebrow")}
          </span>
          <button
            type="button"
            onClick={close}
            aria-label={t("whatsNew.close")}
            className="-mr-2 grid h-11 w-11 place-items-center rounded-full bg-surface-2 text-ink hover:bg-line"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div
          key={step}
          className={`flex flex-col items-center px-5 pt-1 text-center ${
            dir === "next" ? "ob-next" : "ob-prev"
          }`}
        >
          <h2 className="mb-3 text-xl font-extrabold">{slide.title[locale]}</h2>
          <WhatsNewDemo id={slide.demo} captions={slide.steps.map((c) => c[locale])} />
        </div>

        {/* dots */}
        {slides.length > 1 && (
          <div className="flex justify-center gap-1.5 pb-3 pt-2">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`${i + 1}/${slides.length}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === step ? "w-5 bg-primary" : "w-2 bg-line"
                }`}
              />
            ))}
          </div>
        )}

        <div className="flex gap-2 px-5 pb-5 pt-1">
          {ctaHref && (
            <Link
              href={ctaHref}
              onClick={close}
              className="flex-1 rounded-xl bg-primary px-4 py-3 text-center font-semibold text-primary-ink hover:bg-primary-hover"
            >
              {slide.cta?.label?.[locale] ?? t("whatsNew.try")}
            </Link>
          )}
          <button
            type="button"
            onClick={last ? close : () => go(step + 1)}
            className={`flex-1 rounded-xl px-4 py-3 font-semibold ${
              ctaHref
                ? "border border-line text-ink hover:bg-surface-2"
                : "bg-primary text-primary-ink hover:bg-primary-hover"
            }`}
          >
            {last ? t("whatsNew.done") : t("whatsNew.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
