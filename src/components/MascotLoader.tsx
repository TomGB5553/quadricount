"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

import { MASCOT_POSES, type MascotPose } from "@/lib/mascot";

// Loading screen with Jean-Claude. The images are preloaded from the root
// layout, so he is already on the phone when a loading screen appears.
//
// One wait can show several loading screens in a row: e.g. opening an expense
// first shows the group's loading screen, then the expense's one. Each would
// pick its own random pose, so Jean-Claude "jumped". Instead, the pose is
// remembered for the whole wait and only re-rolled once no loader has been on
// screen for a moment.
let currentPose: MascotPose | null = null;
let mountedLoaders = 0;
let resetTimer: ReturnType<typeof setTimeout> | undefined;

function choosePose(): { pose: MascotPose; continuing: boolean } {
  const random = () =>
    MASCOT_POSES[Math.floor(Math.random() * MASCOT_POSES.length)];
  if (typeof window === "undefined") return { pose: random(), continuing: false };
  if (currentPose) return { pose: currentPose, continuing: true };
  // after a full page load, keep the pose the server already drew
  const onScreen = document
    .querySelector("img[data-mascot]")
    ?.getAttribute("src");
  const drawn = MASCOT_POSES.find((p) => p.src === onScreen);
  if (drawn) {
    currentPose = drawn;
    return { pose: drawn, continuing: true };
  }
  currentPose = random();
  return { pose: currentPose, continuing: false };
}

export default function MascotLoader() {
  const [{ pose, continuing }] = useState(choosePose);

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

  if (pose.kind === "room") {
    return (
      <main
        aria-busy
        suppressHydrationWarning
        className={`${continuing ? "" : "mascot-loader "}chalet flex w-full flex-1 flex-col items-center justify-center gap-8 py-6`}
      >
        <ChaletRoom src={pose.src} />
        <LoadingText className="chalet-text" />
      </main>
    );
  }

  return (
    <main
      aria-busy
      suppressHydrationWarning
      className={`${continuing ? "" : "mascot-loader "}mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 py-6`}
    >
      <PoseScene pose={pose} />
      <LoadingText className="text-muted" />
    </main>
  );
}

function LoadingText({ className }: { className: string }) {
  const t = useT();
  return (
    <p className={`relative text-lg font-bold ${className}`}>
      {t("common.loading").replace("…", "")}
      <span className="mascot-dots" aria-hidden>
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  );
}

// The fireplace and fondue scenes. The room is drawn in the same units as the
// fireplace picture (940 × 716) and spills far past it, so planks and floor line up with the
// drawing and fill the screen at any size.
function ChaletRoom({ src }: { src: string }) {
  const ink = "#4a2c1e";
  const fondue = src.includes("fondue");
  // where the light comes from: the lamp over the table, or the fire
  const [lx, ly] = fondue ? [330, 330] : [663, 400];
  return (
    <div className="relative w-[27rem] max-w-[103vw] shrink-0" aria-hidden>
      <svg viewBox="0 0 940 716" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <pattern id="chalet-wall" width="620" height="156" y="126" patternUnits="userSpaceOnUse">
            <rect width="620" height="156" fill="#ac7652" />
            <rect y="78" width="620" height="78" fill="#a8714c" />
            <g fill="none" stroke={ink} strokeWidth="3" opacity="0.75">
              <path d="M0 0H620M0 78H620" />
              <path d="M410 0V78M130 78V156" strokeWidth="2.5" />
            </g>
            <g fill="none" stroke="#7d4f33" strokeWidth="2" strokeLinecap="round" opacity="0.7">
              <path d="M30 24q60 -8 130 2M60 52q90 8 170 -2M460 30q50 6 110 -2M250 18q40 4 80 0M490 58q40 -4 90 2" />
              <path d="M20 112q40 6 80 0M170 104q80 -8 160 2M210 136q70 6 130 -2M400 116q30 -14 60 0q-30 14 -60 0M500 138q50 -6 100 0" />
            </g>
          </pattern>
          <pattern id="chalet-floor" width="520" height="104" patternUnits="userSpaceOnUse" patternTransform="translate(600 690) rotate(-24)">
            <rect width="520" height="104" fill="#ba855c" />
            <rect y="52" width="520" height="52" fill="#b57f57" />
            <path d="M0 0H520M0 52H520M340 0V52M90 52V104" fill="none" stroke={ink} strokeWidth="2.5" opacity="0.6" />
            <path d="M40 20q60 5 120 0M400 30q40 -4 80 0M150 80q80 5 150 -2" fill="none" stroke="#8a5a3a" strokeWidth="2" opacity="0.6" />
          </pattern>
          <radialGradient id="chalet-fire">
            <stop offset="0" stopColor="#ffc163" stopOpacity="0.6" />
            <stop offset="1" stopColor="#ffc163" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="chalet-light" gradientUnits="userSpaceOnUse" cx={lx} cy={ly} r="1050">
            <stop offset="0" stopColor="#2a1408" stopOpacity="0" />
            <stop offset="0.35" stopColor="#2a1408" stopOpacity="0.05" />
            <stop offset="1" stopColor="#2a1408" stopOpacity="0.62" />
          </radialGradient>
        </defs>
        <rect x="-3000" y="-3000" width="7000" height="3560" fill="url(#chalet-wall)" />
        <rect x="-3000" y="560" width="7000" height="3000" fill="url(#chalet-floor)" />
        <path d="M-3000 560H4000" stroke={ink} strokeWidth="5" />
        {/* post, running up behind the beam */}
        <path d="M317 560V-3000H369V560" fill="#8e5b3c" stroke={ink} strokeWidth="4" />
        <circle cx={lx} cy={ly} r="620" fill="url(#chalet-fire)" />
        {fondue ? (
          <>
            <path d="M75 620L390 770L830 690L700 600Z" fill={ink} opacity="0.35" />
            <image href={src} x="70" y="44" width="800" height="706" />
          </>
        ) : (
          <>
            <ellipse cx="308" cy="628" rx="312" ry="70" fill="#4a2c1e" opacity="0.35" />
            <path d="M480 530L904 612L930 600L904 560Z" fill="#4a2c1e" opacity="0.35" />
            <image href={src} width="940" height="716" />
          </>
        )}
        {/* the big beam that the chimney disappears behind */}
        <path d="M-3000 -44H4000V26H-3000Z" fill="#8e5b3c" stroke={ink} strokeWidth="5" />
        <path d="M-3000 -30H4000" stroke="#b07c50" strokeWidth="5" />
        <path d="M-200 -6q120 8 240 0M180 8q150 -8 300 0M620 -8q90 8 200 0M900 6q100 -6 220 0" fill="none" stroke="#6b4429" strokeWidth="3" strokeLinecap="round" />
        {fondue ? (
          <>
            {/* lamp over the table */}
            <path d="M205 20V84" stroke={ink} strokeWidth="5" />
            <circle cx="205" cy="146" r="13" fill="#fff0c2" />
            <path d="M143 142Q147 84 205 84T267 142Z" fill="#c0452f" stroke={ink} strokeWidth="5" strokeLinejoin="round" />
            {/* window on the snow */}
            <g stroke={ink} strokeWidth="5" strokeLinejoin="round">
              <path d="M450 -390H710V-130H450Z" fill="#8fc3e2" />
              <path d="M452 -190L530 -300L585 -235L640 -320L708 -225V-132H452Z" fill="#fff" stroke="#8fb0c8" />
              <path d="M450 -390H710V-130H450Z" fill="none" strokeWidth="16" stroke="#6b4429" />
              <path d="M580 -390V-130M450 -262H710" strokeWidth="9" stroke="#6b4429" />
            </g>
            <path d="M436 -118H724" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
          </>
        ) : (
            // old skis on the wall
            <g transform="translate(560 -250)" stroke={ink} strokeWidth="4" strokeLinejoin="round">
              {[-38, 38].map((r) => (
                <g key={r} transform={`rotate(${r})`}>
                  <path d="M-13 150V-130Q-13 -160 0 -176Q13 -160 13 -130V150Z" fill="#c0452f" />
                  <path d="M-13 -90H13M-13 -74H13M-13 100H13" stroke="#fff4e0" strokeWidth="6" />
                  <path d="M-15 0H15V34H-15Z" fill="#3e5468" />
                </g>
              ))}
            </g>
        )}
        <rect x="-3000" y="-3000" width="7000" height="6600" fill="url(#chalet-light)" />
      </svg>
      <div className="aspect-[940/716]" />
      {/* keeps the server-drawn pose findable (see choosePose) */}
      {/* eslint-disable-next-line @next/next/no-img-element -- hidden marker */}
      <img src={src} alt="" data-mascot hidden />
      <span
        className="cosy-glow"
        style={fondue ? { left: "41%", top: "61%", scale: "0.6" } : { left: "70.5%", top: "54%" }}
      />
      {fondue && <Steam x={42} y={45} />}
    </div>
  );
}

// Jean-Claude and whatever moves around him. The animations live in
// globals.css ("Ski loading screens").
function PoseScene({ pose }: { pose: MascotPose }) {
  const img = (className: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- tiny, preloaded
    <img
      src={pose.src}
      alt=""
      data-mascot
      suppressHydrationWarning
      className={className}
    />
  );

  if (pose.kind === "ride") {
    return (
      <div className="ski-stage" aria-hidden>
        <div className={`piste ${pose.left ? "is-left" : ""}`}>
          <Firs className="piste-firs" />
          <div className="piste-snow" />
          <svg className="piste-tracks" width="100%" aria-hidden>
            <pattern id="piste-tracks" width="240" height="60" patternUnits="userSpaceOnUse">
              <path
                d="M10 12h46M120 8h26M176 26h40M60 34h30M6 50h22M128 48h50"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </pattern>
            <rect width="100%" height="60" fill="url(#piste-tracks)" />
          </svg>
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="ski-carve relative">
            <div
              className="ski-spray absolute bottom-6 left-4"
              style={pose.left ? { left: "auto", right: "1rem", transform: "scaleX(-1)" } : undefined}
            >
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span
                  key={i}
                  style={{
                    width: 6 + (i % 3) * 3,
                    height: 6 + (i % 3) * 3,
                    left: i * 5,
                    top: (i % 2) * 8,
                    animationDelay: `${i * -0.12}s`,
                  }}
                />
              ))}
            </div>
            {img("relative h-56 w-56 object-contain")}
          </div>
        </div>
      </div>
    );
  }

  if (pose.kind === "lift") {
    return (
      <div className="ski-stage" aria-hidden>
        <Firs className="lift-firs absolute bottom-0 left-0 -right-[240px] h-24 text-(--fir)" />
        {/* cable, climbing to the right; it meets the chair's hook at the centre */}
        <div className="absolute -inset-x-10 top-10 h-px -rotate-[9deg]">
          <div className="lift-pylon absolute inset-x-0 top-0">
            <svg width="70" height="330" viewBox="0 0 70 330" className="absolute left-1/2 -top-2.5 rotate-[9deg] text-(--fir)">
              <path d="M30 14h10v316H30z" fill="currentColor" />
              <path d="M6 8h58" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
            </svg>
          </div>
          <div className="absolute inset-x-0 top-0 h-[3px] bg-[#5d6f7f]" />
        </div>
        <div className="absolute left-1/2 top-[41px] -translate-x-[31%]">
          <span className="absolute left-[31%] top-[-6px] z-[1] h-3.5 w-5 -translate-x-1/2 -rotate-[9deg] rounded-[4px] border-2 border-[#33424f] bg-[#9fb0bd]" />
          <div className="lift-sway">{img("h-60 w-auto max-w-none")}</div>
        </div>
      </div>
    );
  }

  if (pose.kind === "cosy") {
    return (
      <div className="relative" aria-hidden>
        <div className="cosy-breathe">{img("h-60 w-auto")}</div>
        {pose.steam && <Steam x={pose.steam[0]} y={pose.steam[1]} />}
      </div>
    );
  }

  return img("mascot-bob h-40 w-40 object-contain");
}

// Three wisps rising from a point given in % of the picture
function Steam({ x, y }: { x: number; y: number }) {
  return (
    <svg
      width="44"
      height="52"
      viewBox="0 0 44 52"
      fill="none"
      stroke="#fff"
      strokeWidth="4"
      strokeLinecap="round"
      className="cosy-steam absolute -translate-x-1/2 -translate-y-full"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <path d="M10 46c-6-8 6-12 0-22" />
      <path d="M22 42c-6-8 6-14 0-26" />
      <path d="M34 46c-6-8 6-12 0-22" />
    </svg>
  );
}

// A row of fir trees repeating every 240px, so a -240px slide loops seamlessly
function Firs({ className }: { className: string }) {
  return (
    <svg className={className} aria-hidden style={{ width: "calc(100% + 240px)" }}>
      <pattern id="loader-firs" width="240" height="96" patternUnits="userSpaceOnUse">
        {[[34, 62], [78, 84], [142, 54], [200, 74]].map(([x, h]) => (
          <path
            key={x}
            fill="currentColor"
            d={`M${x} ${96 - h}l${h * 0.2} ${h * 0.45}h-${h * 0.08}l${h * 0.18} ${h * 0.55}h-${h * 0.6}l${h * 0.18}-${h * 0.55}h-${h * 0.08}z`}
          />
        ))}
      </pattern>
      <rect width="100%" height="96" fill="url(#loader-firs)" />
    </svg>
  );
}
