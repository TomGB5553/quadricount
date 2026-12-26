"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useT } from "@/lib/i18n/client";

import { MASCOT_POSES, randomPose, type MascotPose } from "@/lib/mascot";

// Loading screen with Jean-Claude. The images are preloaded from the root
// layout, so he is already on the phone when a loading screen appears.
//
// One wait can show several loading screens in a row: e.g. opening an expense
// first shows the group's loading screen, then the expense's one. They must all
// show the same scene, so:
//  - on a full page load, the server picks one scene in the root layout and
//    shares it through FirstPose (the browser starts from that same one);
//  - after that, the scene is remembered for the whole wait and only re-rolled
//    once no loader has been on screen for a moment.
const FirstPose = createContext<MascotPose>(MASCOT_POSES[0]);

export function FirstPoseProvider({
  pose,
  children,
}: {
  pose: MascotPose;
  children: React.ReactNode;
}) {
  return <FirstPose.Provider value={pose}>{children}</FirstPose.Provider>;
}

let currentPose: MascotPose | null = null;
let mountedLoaders = 0;
let resetTimer: ReturnType<typeof setTimeout> | undefined;

const noSubscribe = () => () => {};

export default function MascotLoader() {
  const t = useT();
  const firstPose = useContext(FirstPose);
  // true on the server, and in the browser while it takes over what the server drew
  const fromServer = useSyncExternalStore(noSubscribe, () => false, () => true);
  const [{ pose, continuing }] = useState(() => {
    if (typeof window === "undefined") return { pose: firstPose, continuing: true };
    const continuing = fromServer || currentPose !== null;
    currentPose = fromServer ? firstPose : (currentPose ?? randomPose());
    return { pose: currentPose, continuing };
  });
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    // Every loader's movement runs on the same clock, so the next one in line
    // carries on where the previous one was instead of starting over.
    if (continuing) {
      ref.current?.getAnimations({ subtree: true }).forEach((a) => (a.startTime = 0));
    }
  }, [continuing]);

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
      ref={ref}
      aria-busy
      className={`${continuing ? "" : "mascot-loader "}mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 py-6`}
    >
      <PoseScene pose={pose} />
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

// Jean-Claude and whatever moves around him. The animations live in
// globals.css ("Ski loading screens").
function PoseScene({ pose }: { pose: MascotPose }) {
  const img = (className: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- tiny, preloaded
    <img
      src={pose.src}
      alt=""
      data-mascot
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
        {pose.glow && (
          <span className="cosy-glow" style={{ left: `${pose.glow[0]}%`, top: `${pose.glow[1]}%` }} />
        )}
        {pose.steam && (
          <svg
            width="44"
            height="52"
            viewBox="0 0 44 52"
            fill="none"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            className="cosy-steam absolute -translate-x-1/2 -translate-y-full"
            style={{ left: `${pose.steam[0]}%`, top: `${pose.steam[1]}%` }}
          >
            <path d="M10 46c-6-8 6-12 0-22" />
            <path d="M22 42c-6-8 6-14 0-26" />
            <path d="M34 46c-6-8 6-12 0-22" />
          </svg>
        )}
      </div>
    );
  }

  return img("mascot-bob h-40 w-40 object-contain");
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
