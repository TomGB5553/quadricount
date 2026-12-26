import Image from "next/image";
import type { MessageKey } from "@/lib/i18n/dictionaries";
import { SKI_TRIP_DAYS, skiTripDate } from "@/lib/season";
import SkiFlip from "./SkiFlip";

// Home page balance card during the winter theme. The amount is painted on a
// piste arrow sign; the scene behind it changes every day of the ski week (see
// SKI_TRIP_START in src/lib/season.ts). Outside that week, Jean Claude reacts
// to the balance instead. Preview any day with /balances?ski=1 … ?ski=9.

type Time = "morning" | "noon" | "sunset" | "night" | "indoors";
type Pose = { src: string; w: number; h: number; className: string; enter?: "left" | "right" };
type Scene = { time: Time; pose?: Pose; car?: "there" | "back"; party?: boolean; lift?: boolean; chalet?: boolean };

const SCENES: Record<number, Scene> = {
  1: { time: "morning", car: "there" },
  2: { time: "noon", pose: { src: "/ski/ski.webp", w: 453, h: 480, className: "bottom-1 right-1 w-40", enter: "right" } },
  3: { time: "noon", lift: true, pose: { src: "/ski/lift.webp", w: 357, h: 431, className: "top-[15px] right-2 w-[8.5rem]" } },
  4: { time: "indoors", pose: { src: "/ski/raclette.webp", w: 480, h: 448, className: "bottom-0 -right-1 w-[11.5rem]" } },
  5: { time: "noon", chalet: true, pose: { src: "/ski/boardsit.webp", w: 480, h: 445, className: "bottom-1 right-0 w-44" } },
  6: { time: "night", party: true, chalet: true, pose: { src: "/ski/party.webp", w: 353, h: 372, className: "bottom-1 right-2 w-36" } },
  7: { time: "morning", chalet: true, pose: { src: "/ski/choco.webp", w: 426, h: 480, className: "bottom-1 right-1 w-[9.75rem]" } },
  8: { time: "sunset", pose: { src: "/ski/tuck.webp", w: 480, h: 440, className: "bottom-2 right-0 w-44", enter: "left" } },
  9: { time: "sunset", car: "back" },
};

const REACTIONS = {
  owed: { src: "/ski/owed.webp", w: 477, h: 431, className: "bottom-1 right-1 w-44", enter: "right" },
  owe: { src: "/ski/owe.webp", w: 480, h: 403, className: "bottom-1 right-0 w-44" },
  settled: { src: "/ski/settled.webp", w: 480, h: 380, className: "bottom-2 right-0 w-44" },
} satisfies Record<string, Pose>;

export default function SkiBanner({
  day,
  balance,
  label,
  amount,
  t,
}: {
  day: number; // 1–9 during the ski week
  balance: "owed" | "owe" | "settled";
  label: string;
  amount?: string;
  t: (key: MessageKey) => string;
}) {
  const onTrip = day >= 1 && day <= SKI_TRIP_DAYS;
  const scene: Scene = onTrip ? SCENES[day] : { time: "noon", pose: REACTIONS[balance] };
  const dayText = onTrip
    ? t(`ski.day${day}` as MessageKey)
    : day === 0
      ? t("ski.before")
      : null;
  const { pose, car } = scene;

  const card = (
    <section className="relative h-48 overflow-hidden rounded-2xl shadow-md ring-1 ring-ink/10">
      <Backdrop scene={scene} />
      {scene.lift && <Cable />}
      {car && <Car back={car === "back"} />}
      {pose && (
        <Image
          src={pose.src}
          alt=""
          width={pose.w}
          height={pose.h}
          priority
          className={`absolute h-auto ${pose.className} ${
            pose.enter ? `ski-enter ${pose.enter === "left" ? "ski-enter-left" : ""}` : ""
          }`}
        />
      )}
      {scene.party && <Party />}

      {/* the signpost */}
      <div className="absolute bottom-0 left-4 top-5 flex max-w-[56%] flex-col items-start">
        <span aria-hidden className="piste-pole absolute bottom-2 left-7 top-[-8px] w-2 rounded-t-full" />
        <div className="relative drop-shadow-md">
          <div className={`piste-sign ${balance === "owe" ? "is-left" : ""}`}>
            <div className={balance === "owe" ? "bg-[#b93329]" : "bg-[#1e7a51]"}>
              <p className={`font-bold leading-tight ${amount ? "text-sm" : "py-1.5 text-lg"}`}>{label}</p>
              {amount && (
                <p className="whitespace-nowrap text-2xl font-extrabold leading-tight tracking-tight">{amount}</p>
              )}
            </div>
          </div>
        </div>
        {dayText && (
          <p className="piste-plank relative -mt-0.5 ml-1.5 -rotate-2 rounded-md px-2.5 py-1 text-[13px] font-extrabold leading-tight shadow-sm">
            {dayText}
          </p>
        )}
      </div>
    </section>
  );

  return onTrip ? <SkiFlip back={<PisteMap day={day} t={t} />}>{card}</SkiFlip> : card;
}

/* ---------- Scenery ---------- */

const SKY: Record<Exclude<Time, "indoors">, { sky: string[]; far: string; cap: string; mid: string; fir: string; snow: string[] }> = {
  morning: { sky: ["#a9cfe8", "#fbe3d3"], far: "#9fb9d0", cap: "#fff6ef", mid: "#d5e3ee", fir: "#4f7f86", snow: ["#ffffff", "#dbe7f1"] },
  noon: { sky: ["#5fb0dd", "#cdeaf6"], far: "#86aecb", cap: "#ffffff", mid: "#dcebf5", fir: "#3f7478", snow: ["#ffffff", "#d6e5f0"] },
  sunset: { sky: ["#6d7fb3", "#f7b48a"], far: "#7d7fa8", cap: "#ffd9c2", mid: "#c9c3da", fir: "#46587a", snow: ["#fff4ec", "#d3cfe4"] },
  night: { sky: ["#101f3c", "#33507c"], far: "#263d63", cap: "#8aa5c9", mid: "#4a6791", fir: "#16294a", snow: ["#a9bfdc", "#7f9ac0"] },
};

function Fir({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  const w = h * 0.3;
  return (
    <path
      fill={fill}
      d={`M${x} ${y - h}L${x + w * 0.7} ${y - h * 0.55}H${x + w * 0.4}L${x + w} ${y}H${x - w}L${x - w * 0.4} ${y - h * 0.55}H${x - w * 0.7}Z`}
    />
  );
}

function Backdrop({ scene }: { scene: Scene }) {
  const svg = {
    viewBox: "0 0 360 192",
    preserveAspectRatio: "xMidYMax slice",
    className: "absolute inset-0 h-full w-full",
    "aria-hidden": true,
  } as const;

  // Raclette night: inside the chalet, snow outside the window
  if (scene.time === "indoors") {
    return (
      <svg {...svg}>
        <rect width="360" height="192" fill="#c58c57" />
        {[0, 32, 64, 96, 128].map((y) => (
          <g key={y}>
            <rect y={y} width="360" height="31" fill={y % 64 ? "#cd9561" : "#c48a55"} />
            <path d={`M0 ${y + 31.5}H360`} stroke="#8d5a31" strokeWidth="1.5" />
          </g>
        ))}
        <rect y="158" width="360" height="34" fill="#8d5a31" />
        <path d="M0 158H360" stroke="#5b361b" strokeWidth="2" />
        <g>
          <rect x="196" y="16" width="86" height="74" rx="4" fill="#253f66" stroke="#5b361b" strokeWidth="5" />
          <path d="M199 78L222 46L238 64L254 38L279 72V87H199Z" fill="#8aa5c9" />
          <path d="M239 18V88M198 52H280" stroke="#5b361b" strokeWidth="3" />
          <path d="M193 92H285" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        </g>
        {/* hanging lamp */}
        <radialGradient id="ski-lamp">
          <stop offset="0" stopColor="#ffe2a0" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
        </radialGradient>
        <circle cx="322" cy="48" r="80" fill="url(#ski-lamp)" />
        <path d="M322 0V26" stroke="#5b361b" strokeWidth="2" />
        <path d="M306 42Q308 26 322 26T338 42Z" fill="#c0452f" stroke="#5b2418" strokeWidth="2" />
        <circle cx="322" cy="44" r="5" fill="#fff0c2" />
      </svg>
    );
  }

  const c = SKY[scene.time];
  const id = `ski-${scene.time}`;
  return (
    <svg {...svg}>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[0]} />
          <stop offset="0.8" stopColor={c.sky[1]} />
        </linearGradient>
        <linearGradient id={`${id}-snow`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.snow[0]} />
          <stop offset="1" stopColor={c.snow[1]} />
        </linearGradient>
      </defs>
      <rect width="360" height="192" fill={`url(#${id}-sky)`} />
      {scene.time === "noon" && <circle cx="178" cy="26" r="12" fill="#fff3c4" />}
      {scene.time === "sunset" && <circle cx="196" cy="84" r="17" fill="#ffe2b0" />}
      {scene.time === "night" &&
        [[24, 14], [70, 8], [150, 12], [188, 48], [345, 10], [262, 66], [120, 100]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.2" fill="#fff" />
        ))}
      <path fill={c.far} d="M-10 140L46 72L78 104L128 40L176 100L214 62L262 112L312 34L370 110V192H-10Z" />
      <path
        fill={c.cap}
        d="M128 40L152 70L140 66L130 78L118 64L104 71ZM312 34L340 71L325 65L314 78L301 64L287 73ZM46 72L62 88L47 86L37 93L32 89ZM214 62L230 79L214 76L203 82L199 77Z"
      />
      <path fill={c.mid} d="M0 132C50 104 110 108 170 128S300 132 360 106V192H0Z" />
      {[[8, 134, 26], [24, 128, 34], [42, 126, 24], [150, 134, 26], [166, 138, 34], [184, 140, 24], [338, 128, 30], [354, 124, 36]].map(
        ([x, y, h]) => (
          <Fir key={x} x={x} y={y} h={h} fill={c.fir} />
        ),
      )}
      {scene.chalet && (
        <g>
          <path d="M196 118H234V142H196Z" fill="#9a6238" stroke="#5b361b" strokeWidth="1.5" />
          <path d="M190 120L215 100L240 120" fill="none" stroke="#5b361b" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M190 118L215 98L240 118" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M202 125H210V133H202ZM220 125H228V133H220Z" fill="#ffd98a" />
        </g>
      )}
      {scene.party &&
        ([[222, 44, 23, "#ffd36b", 0], [186, 24, 14, "#ff8f7a", 0.9], [338, 40, 18, "#8fe0c4", 1.7], [268, 30, 13, "#f7a8d0", 1.2]] as const).map(([x, y, r, color, delay]) => (
          <g key={x} className="firework" style={{ animationDelay: `${delay}s` }} stroke={color} strokeWidth="2.2" strokeLinecap="round">
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i * Math.PI) / 5;
              const at = (k: number) => `${(x + Math.cos(a) * r * k).toFixed(1)} ${(y + Math.sin(a) * r * k).toFixed(1)}`;
              return <path key={i} d={`M${at(0.4)}L${at(1)}`} />;
            })}
          </g>
        ))}
      <path fill={`url(#${id}-snow)`} d="M0 158C40 146 90 144 150 152S290 160 360 144V192H0Z" />
    </svg>
  );
}

// New Year's Eve: fairy lights, confetti and a bottle of champagne in the snow
function Party() {
  const ink = "#4a2318";
  const colors = ["#ffd36b", "#ff8f7a", "#8fe0c4", "#f7a8d0"];
  return (
    <svg viewBox="0 0 360 192" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <path d="M-5 4Q90 24 180 6T365 6" fill="none" stroke="#0b1730" strokeWidth="1.5" />
      {[[14, 9], [48, 14], [84, 15], [120, 13], [156, 10], [192, 5], [228, 1], [264, 1], [300, 1], [336, 4]].map(([x, y], i) => (
        <g key={x} className="party-light" style={{ animationDelay: `${(i % 3) * -0.5}s` }} fill={colors[i % 4]}>
          <circle cx={x} cy={y + 5} r="8" opacity="0.25" />
          <circle cx={x} cy={y + 5} r="3.6" />
        </g>
      ))}
      <g stroke={ink} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
        {/* bottle */}
        <path d="M184 176V146Q184 139 188 135V122H196V135Q200 139 200 146V176Z" fill="#2f6b4f" />
        <path d="M187.5 122H196.5V132H187.5Z" fill="#f3c65b" />
        <path d="M184 149H200V164H184Z" fill="#fff4d8" />
        {/* two glasses */}
        {[212, 168].map((x) => (
          <g key={x}>
            <path d={`M${x} 168V178M${x - 5} 178H${x + 5}`} fill="none" />
            <path d={`M${x - 4.5} 150H${x + 4.5}Q${x + 5} 168 ${x} 168T${x - 4.5} 150Z`} fill="#fff" />
            <path d={`M${x - 4} 155H${x + 4}Q${x + 3.5} 167 ${x} 167T${x - 4} 155Z`} fill="#ffd36b" stroke="none" />
          </g>
        ))}
      </g>
      {/* the cork pops */}
      <g className="party-cork">
        <rect x="188.5" y="112" width="7" height="8" rx="2" fill="#d9a066" stroke={ink} strokeWidth="1.5" />
      </g>
      <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" className="party-fizz">
        <path d="M192 118V108M187 119L181 111M197 119L203 111" />
      </g>
      {Array.from({ length: 26 }, (_, i) => (
        <rect
          key={i}
          className="party-confetti"
          x={150 + ((i * 47) % 205)}
          y={-8}
          width={i % 2 ? 3 : 5}
          height={i % 2 ? 6 : 3}
          rx="0.8"
          fill={colors[i % 4]}
          style={{ animationDelay: `${-((i * 0.61) % 4.5)}s`, animationDuration: `${4.5 + (i % 4) * 0.6}s` }}
        />
      ))}
    </svg>
  );
}

// The chairlift's cable, with a pylon; Jean Claude's chair hangs from it
function Cable() {
  return (
    <div aria-hidden className="absolute inset-y-0 right-0 w-44">
      <svg viewBox="0 0 176 192" className="absolute inset-0 h-full w-full overflow-visible">
        <path d="M20 41H27V160H20Z" fill="#5d6f7f" />
        <path d="M10 38H37" stroke="#5d6f7f" strokeWidth="6" strokeLinecap="round" />
        <path d="M-260 77L240 1" stroke="#33424f" strokeWidth="2.5" />
      </svg>
    </div>
  );
}

// The drive: skis on the roof on the way up, a wheel of raclette on the way home
function Car({ back }: { back: boolean }) {
  const ink = "#4a2318";
  return (
    <>
      <svg viewBox="0 0 360 192" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 164H360V186H0Z" fill="#5d6f7f" />
        <path d="M0 164H360M0 186H360" stroke="#fff" strokeWidth="3" />
        <path className="road-dash" d="M0 175H390" stroke="#fff" strokeWidth="2" strokeDasharray="16 12" transform={back ? "matrix(-1 0 0 1 360 0)" : undefined} />
      </svg>
      <div className={`absolute bottom-3 right-2 w-44 ski-enter ${back ? "ski-enter-left" : ""}`}>
        <svg viewBox="0 0 180 122" className="block w-full overflow-visible" style={back ? { transform: "scaleX(-1)" } : undefined} aria-hidden>
          <defs>
            <clipPath id="car-window">
              <path d="M92 74V38H122Q130 38 134 45L148 74Z" />
            </clipPath>
          </defs>
          <g className="car-bounce" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
            {/* roof rack */}
            <path d="M42 30V22M116 30V22" />
            {back ? (
              <>
                <path d="M58 20A20 17 0 0 1 98 20Z" fill="#f3c65b" />
                <path d="M78 20V4L93 12" fill="none" strokeWidth="1.8" />
                <rect x="100" y="7" width="26" height="13" rx="3" fill="#b8733a" />
              </>
            ) : (
              <>
                <rect x="50" y="4" width="34" height="13" rx="3" fill="#b8733a" />
                <path d="M62 4V17M73 4V17" strokeWidth="1.8" />
                <path d="M90 8H112V17H90Z" fill="#f3c65b" />
              </>
            )}
            <path d="M22 21H134Q143 21 147 14" fill="none" stroke={ink} strokeWidth="7" />
            <path d="M22 21H134Q143 21 147 14" fill="none" stroke="#e0954a" strokeWidth="3" />
            {/* body */}
            <path d="M12 98V44Q12 30 26 30H124Q136 30 141 40L155 68L168 73Q175 76 175 84V98Q175 103 170 103H17Q12 103 12 98Z" fill="#4f9a98" />
            <path d="M12 80H175V98Q175 103 170 103H17Q12 103 12 98Z" fill="#f6efe2" />
            {/* windows */}
            <path d="M24 74V44Q24 38 30 38H50V74Z" fill="#d7ecf5" />
            <path d="M58 74V38H84V74Z" fill="#d7ecf5" />
            <path d="M92 74V38H122Q130 38 134 45L148 74Z" fill="#d7ecf5" />
            <g clipPath="url(#car-window)">
              <image href={back ? "/ski/head-sad.webp" : "/ski/head-happy.webp"} x="91" y="37" width="40" height="43" />
            </g>
            <path d="M92 74V38H122Q130 38 134 45L148 74Z" fill="none" />
            <path d="M98 86H106" />
            <circle cx="168" cy="84" r="4" fill="#ffe08a" />
            <path d="M12 84H18V91H12Z" fill="#c0452f" />
            {/* snow left on the roof */}
            <path d="M28 30Q34 25 44 28T64 28T84 28T104 28T122 30Z" fill="#fff" stroke="none" />
          </g>
          {[46, 142].map((x) => (
            <g key={x}>
              <circle cx={x} cy="103" r="15" fill="#2f3b46" stroke={ink} strokeWidth="2.6" />
              <g className="car-wheel">
                <circle cx={x} cy="103" r="7.5" fill="#dfe7ec" />
                <path d={`M${x - 6} 103H${x + 6}M${x} 97V109`} stroke="#7c8b97" strokeWidth="2" />
              </g>
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}

/* ---------- Back of the card: piste map of the week ---------- */

// Bottom left (the road up) → summit → bottom right (the road home)
const STOPS = [[28, 158], [58, 122], [98, 140], [126, 104], [162, 118], [190, 68], [236, 92], [278, 124], [330, 156]];
// French piste colours: green, blue, red, black
const RUNS = ["#1e7a51", "#2366a8", "#c0392f", "#1e7a51", "#2366a8", "#22262b", "#1e7a51", "#c0392f", "#1e7a51"];

function PisteMap({ day, t }: { day: number; t: (key: MessageKey) => string }) {
  const [hx, hy] = STOPS[day - 1];
  return (
    <section className="relative h-48 overflow-hidden rounded-2xl bg-[#dff0f8] shadow-md ring-1 ring-ink/10">
      <svg viewBox="0 0 360 192" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M-60 192V158L40 104L92 118L190 34L262 84L312 74L420 160V192Z" fill="#fff" stroke="#b3cbdc" strokeWidth="1.5" />
        <path d="M190 34L222 56L236 104L204 96L176 118L150 98Z" fill="#e6f0f7" />
        {[[14, 180, 20], [92, 174, 24], [106, 180, 18], [168, 156, 22], [182, 164, 18], [222, 150, 22], [246, 176, 24], [304, 176, 20]].map(([x, y, h]) => (
          <Fir key={x} x={x} y={y} h={h} fill="#8fb5b3" />
        ))}
        {STOPS.slice(1).map(([x, y], i) => {
          const [px, py] = STOPS[i];
          const done = i + 2 <= day;
          return (
            <path
              key={x}
              d={`M${px} ${py}C${px + 20} ${py + 8} ${x - 24} ${y - 8} ${x} ${y}`}
              fill="none"
              stroke={RUNS[i + 1]}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={done ? undefined : "1 8"}
              opacity={done ? 1 : 0.55}
            />
          );
        })}
        {STOPS.map(([x, y], i) => (
          <g key={x}>
            <circle cx={x} cy={y} r="12" fill={i + 1 <= day ? RUNS[i] : "#fff"} stroke={i + 1 <= day ? "#fff" : RUNS[i]} strokeWidth="2.5" />
            <text x={x} y={y + 4.2} textAnchor="middle" fontSize="12" fontWeight="800" fill={i + 1 <= day ? "#fff" : RUNS[i]}>
              {skiTripDate(i + 1)}
            </text>
          </g>
        ))}
        <image href="/ski/head-happy.webp" x={hx - 19} y={hy - 52} width="38" height="40" />
      </svg>
      <p className="absolute left-3.5 top-2.5 max-w-[46%] text-sm font-extrabold leading-tight text-[#1b3547]">
        {t(`ski.day${day}` as MessageKey)}
        <span className="block text-xs font-semibold text-[#4b6171]">{t("ski.map")}</span>
      </p>
    </section>
  );
}
