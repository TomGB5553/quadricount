"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

// Touch users get a big animated "swipe" card under the expenses until they
// switch tabs once (or close it). The page only enables it for small groups
// (< 4 expenses) where there's room for it.
const HINT_KEY = "swipeHint";

// Client-side tab switch: all three panels are server-rendered and passed in,
// so switching is instant with no network round-trip. The panels sit side by
// side on a track; on touch screens the track follows the finger, so a
// half-done swipe shows a piece of both tabs, and letting go snaps to the
// nearest one. The track is moved with `left` (not `transform`) so that
// position:fixed elements inside panels (e.g. modals) keep working.
export default function GroupTabs({
  labels,
  panels,
  // rendered only while the first tab (Expenses) is active
  firstTabAction,
  // extra control at the end of the tab bar (e.g. the Settings button)
  trailing,
  initialTab = 0,
  showSwipeCue = false,
}: {
  labels: string[];
  panels: React.ReactNode[];
  firstTabAction?: React.ReactNode;
  trailing?: React.ReactNode;
  initialTab?: number;
  showSwipeCue?: boolean;
}) {
  const [active, setActive] = useState(initialTab);
  const activeRef = useRef(active);
  const t = useT();
  const [hint, setHint] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const panelEls = useRef<(HTMLDivElement | null)[]>([]);
  const goRef = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    if (!showSwipeCue || !window.matchMedia("(pointer: coarse)").matches)
      return;
    // localStorage is browser-only, so decide after mount (deferred a tick).
    const id = setTimeout(() => {
      try {
        if (localStorage.getItem(HINT_KEY) === "done") return;
        setHint(true);
      } catch {}
    }, 0);
    return () => clearTimeout(id);
  }, [showSwipeCue]);

  function dismissHint() {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, "done");
    } catch {}
  }

  function go(i: number) {
    if (i === active) return;
    setActive(i);
    if (hint) dismissHint();
  }
  useEffect(() => {
    activeRef.current = active;
    goRef.current = go;
  });

  // The viewport takes the height of the active panel (others are clipped),
  // so a short tab doesn't inherit the long expenses list's height.
  useEffect(() => {
    const el = panelEls.current[active];
    const vp = viewport.current;
    if (!el || !vp) return;
    const fit = () => (vp.style.height = `${el.offsetHeight}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  // Snap the track to the active tab (animated).
  useEffect(() => {
    const tr = track.current;
    if (!tr) return;
    tr.style.transition = "left 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)";
    tr.style.left = pos(active);
  }, [active]);

  // Finger-following drag. Native listeners so touchmove can be non-passive
  // and stop the page from scrolling once we know the gesture is horizontal.
  useEffect(() => {
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;
    const count = panels.length;
    let startX = 0,
      startY = 0,
      dx = 0,
      mode: "idle" | "pending" | "drag" | "scroll" = "idle";

    function onStart(e: TouchEvent) {
      // Don't hijack swipes inside horizontally scrollable bits (chip rows…)
      // or form fields.
      let el = e.target as HTMLElement | null;
      while (el && el !== vp) {
        if (
          el.scrollWidth > el.clientWidth + 1 &&
          getComputedStyle(el).overflowX !== "visible"
        )
          return;
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
        el = el.parentElement;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      mode = "pending";
    }

    function onMove(e: TouchEvent) {
      if (mode === "idle" || mode === "scroll") return;
      const x = e.touches[0].clientX - startX;
      const y = e.touches[0].clientY - startY;
      if (mode === "pending") {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        mode = Math.abs(x) > Math.abs(y) ? "drag" : "scroll";
        if (mode === "scroll") return;
        tr!.style.transition = "none";
        startX += x > 0 ? 8 : -8; // no jump when the drag kicks in
      }
      e.preventDefault();
      dx = e.touches[0].clientX - startX;
      const a = activeRef.current;
      // Rubber-band at the first/last tab.
      if ((a === 0 && dx > 0) || (a === count - 1 && dx < 0)) dx /= 3;
      tr!.style.left = pos(a, dx);
    }

    function onEnd() {
      if (mode !== "drag") {
        mode = "idle";
        return;
      }
      mode = "idle";
      const a = activeRef.current;
      const w = vp!.clientWidth;
      // Past a quarter of the width (or a quick flick) → change tab.
      let next = a;
      if (Math.abs(dx) > Math.min(80, w / 4)) next = dx < 0 ? a + 1 : a - 1;
      next = Math.max(0, Math.min(count - 1, next));
      tr!.style.transition = "left 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)";
      tr!.style.left = pos(next);
      if (next !== a) {
        goRef.current(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }

    vp.addEventListener("touchstart", onStart, { passive: true });
    vp.addEventListener("touchmove", onMove, { passive: false });
    vp.addEventListener("touchend", onEnd);
    vp.addEventListener("touchcancel", onEnd);
    return () => {
      vp.removeEventListener("touchstart", onStart);
      vp.removeEventListener("touchmove", onMove);
      vp.removeEventListener("touchend", onEnd);
      vp.removeEventListener("touchcancel", onEnd);
    };
  }, [panels.length]);

  return (
    <>
      <div className="flex items-center gap-1 rounded-xl bg-tab-track p-1">
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => go(i)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm transition-colors ${
              active === i
                ? "bg-surface font-semibold text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
        {trailing}
      </div>
      {/* this box clips its content: panels keep a small padding (cancelled by
          the negative margins) so card outlines and shadows are not cut off */}
      <div
        ref={viewport}
        className="relative -mx-2 -my-1 min-h-[50vh] overflow-hidden"
        style={{ touchAction: "pan-y" }}
      >
        <div
          ref={track}
          className="relative flex items-start gap-2"
          style={{ left: pos(initialTab) }}
        >
          {panels.map((panel, i) => (
            <div
              key={i}
              ref={(el) => {
                panelEls.current[i] = el;
              }}
              aria-hidden={i !== active}
              inert={i !== active}
              className="flex w-full shrink-0 flex-col px-2 py-1"
            >
              {panel}
              {i === 0 && hint && (
                <SwipeCue
                  title={t("group.swipeCueTitle")}
                  body={t("group.swipeCueBody")}
                  tabA={labels[0]}
                  tabB={labels[1]}
                  closeLabel={t("common.close")}
                  onOpen={() => go(1)}
                  onClose={dismissHint}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      {active === 0 && firstTabAction}
    </>
  );
}

// Track offset for tab i (panels are 100% wide with a 0.5rem gap), plus an
// optional live drag offset in px.
function pos(i: number, dx = 0) {
  return `calc(${-i} * (100% + 0.5rem) + ${dx}px)`;
}

// Mini animated mock-up: a little screen sliding from an expenses list to a
// balances view while a finger drags across it.
function SwipeCue({
  title,
  body,
  tabA,
  tabB,
  closeLabel,
  onOpen,
  onClose,
}: {
  title: string;
  body: string;
  tabA: string;
  tabB: string;
  closeLabel: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <div className="relative mt-4 rounded-2xl border-2 border-dashed border-primary/40 bg-surface px-4 pb-4 pt-5">
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-lg text-muted active:bg-surface-2"
      >
        ×
      </button>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col items-center gap-3 text-center"
      >
        <div className="relative h-32 w-44 overflow-hidden rounded-xl border border-line bg-surface-2 shadow-sm">
          <div className="swipe-cue-track flex h-full w-[200%]">
            {/* Expenses screen */}
            <div className="flex w-1/2 flex-col gap-1.5 p-2.5">
              <span className="text-[10px] font-semibold text-ink">{tabA}</span>
              {[70, 55, 80].map((w, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-md bg-surface px-1.5 py-1"
                >
                  <span className="h-1.5 rounded bg-line" style={{ width: `${w}%` }} />
                  <span className="h-1.5 w-4 rounded bg-muted/50" />
                </div>
              ))}
            </div>
            {/* Balances screen */}
            <div className="flex w-1/2 flex-col gap-2 p-2.5">
              <span className="text-[10px] font-semibold text-ink">{tabB}</span>
              {[
                [60, "bg-emerald-500"],
                [35, "bg-primary"],
                [45, "bg-emerald-500"],
              ].map(([w, c], i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full bg-line" />
                  <span className={`h-2 rounded ${c}`} style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </div>
          <span className="swipe-cue-finger pointer-events-none absolute bottom-3 text-3xl drop-shadow">
            👆
          </span>
        </div>
        <span className="text-base font-semibold text-ink">{title}</span>
        <span className="-mt-2 text-sm text-muted">{body}</span>
      </button>
    </div>
  );
}
