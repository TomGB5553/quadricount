import { isWinterSeason } from "@/lib/season";

// Loading-screen poses of Jean-Claude. Kept in a plain module so both the
// server layout (preload) and the client loader can import it.
//   bob  : he just bobs on the spot (normal, non-winter poses)
//   ride : the piste rushes past under him (left = he heads left)
//   lift : he swings on a chairlift while the pylons go by
//   cosy : he stays put; steam or firelight moves (x/y in % of the picture)
export type MascotPose = { src: string } & (
  | { kind: "bob" }
  | { kind: "ride"; left?: boolean }
  | { kind: "lift" }
  | { kind: "cosy"; steam?: [number, number]; glow?: [number, number] }
);

const NORMAL_POSES: MascotPose[] = [1, 2, 3, 4, 5].map((n) => ({
  src: `/loading/jean-claude-${n}.webp`,
  kind: "bob",
}));

const WINTER_POSES: MascotPose[] = [
  { src: "/ski/ski.webp", kind: "ride" },
  { src: "/ski/board.webp", kind: "ride" },
  { src: "/ski/tuck.webp", kind: "ride", left: true },
  { src: "/ski/lift.webp", kind: "lift" },
  { src: "/ski/raclette.webp", kind: "cosy", steam: [60, 52] },
  { src: "/ski/choco.webp", kind: "cosy", steam: [30, 44] },
  { src: "/ski/fire.webp", kind: "cosy", glow: [70, 58] },
  { src: "/ski/fondue.webp", kind: "cosy", steam: [36, 42] },
];

export const MASCOT_POSES = isWinterSeason() ? WINTER_POSES : NORMAL_POSES;

export function randomPose(): MascotPose {
  return MASCOT_POSES[Math.floor(Math.random() * MASCOT_POSES.length)];
}
