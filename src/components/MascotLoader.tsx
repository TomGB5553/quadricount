"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

import { MASCOT_POSES } from "@/lib/mascot";

// Loading screen with Jean-Claude. The images are preloaded from the root
// layout, so he is already on the phone when a loading screen appears.
//
// One wait can show several loading screens in a row: e.g. opening an expense
// first shows the group's loading screen, then the expense's one. Each would
// pick its own random pose, so Jean-Claude "jumped". Instead, the pose is
// remembered for the whole wait and only re-rolled once no loader has been on
// screen for a moment.
let currentPose: string | null = null;
let mountedLoaders = 0;
let resetTimer: ReturnType<typeof setTimeout> | undefined;

function choosePose(): { src: string; continuing: boolean } {
  const random = () =>
    MASCOT_POSES[Math.floor(Math.random() * MASCOT_POSES.length)];
  if (typeof window === "undefined") return { src: random(), continuing: false };
  if (currentPose) return { src: currentPose, continuing: true };
  // after a full page load, keep the pose the server already drew
  const onScreen = document
    .querySelector("img.mascot-bob")
    ?.getAttribute("src");
  if (onScreen && MASCOT_POSES.includes(onScreen)) {
    currentPose = onScreen;
    return { src: onScreen, continuing: true };
  }
  currentPose = random();
  return { src: currentPose, continuing: false };
}

export default function MascotLoader() {
  const t = useT();
  const [{ src, continuing }] = useState(choosePose);

  useEffect(() => {
    mountedLoaders++;
    clearTimeout(resetTimer);
    return () => {
      mountedLoaders--;
      if (mountedLoaders === 0) {
        resetTimer = setTimeout(() => (currentPose = null), 800);
      }
    };
  }, []);

  return (
    <main
      aria-busy
      suppressHydrationWarning
      className={`${continuing ? "" : "mascot-loader "}mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny, preloaded */}
      <img
        src={src}
        alt=""
        width={160}
        height={160}
        suppressHydrationWarning
        className="mascot-bob h-40 w-40 object-contain"
      />
      <p className="text-lg font-bold text-muted">
        {t("common.loading").replace("…", "")}
        <span className="mascot-dots" aria-hidden>
          <span>.</span>
          <span>.</span>
          <span>.</span>
        </span>
      </p>
    </main>
  );
}
