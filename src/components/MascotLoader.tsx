"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

import { MASCOT_POSES } from "@/lib/mascot";

// Loading screen with Jean-Claude. The images are preloaded from the root
// layout, so he is already on the phone when a loading screen appears.
export default function MascotLoader() {
  const t = useT();
  // a different pose each time, so waiting feels a bit less repetitive
  const [src] = useState(
    () => MASCOT_POSES[Math.floor(Math.random() * MASCOT_POSES.length)],
  );

  return (
    <main
      aria-busy
      className="mascot-loader mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6"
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
