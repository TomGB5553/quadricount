"use client";

import { useMemberPhotos } from "@/components/MemberPhotos";

// A small colored circle with the person's initials. Deterministic color per
// name so the same person looks the same everywhere. In a group with photos
// (see MemberPhotos), the person's face instead.
const COLORS = [
  "#E0674A",
  "#2E9A6B",
  "#3B82C4",
  "#B4791F",
  "#8B5C9E",
  "#C0567A",
  "#4C9AA6",
  "#7A8B3C",
];

function colorFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

function initials(name: string): string {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function Avatar({
  name,
  size = 28,
  ring = false,
  title,
  photo = true,
}: {
  name: string;
  size?: number;
  ring?: boolean;
  title?: string;
  photo?: boolean; // false for people who aren't in the group (same name, maybe)
}) {
  const { faceByName } = useMemberPhotos();
  const face = photo ? faceByName[name] : undefined;
  return (
    <span
      title={title ?? name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${
        ring
          ? `${size < 24 ? "ring-[1.5px]" : "ring-2"} ring-primary ring-offset-1 ring-offset-surface`
          : ""
      }`}
      style={{
        width: size,
        height: size,
        backgroundColor: colorFor(name),
        fontSize: size * 0.4,
      }}
    >
      {face ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, already small
        <img src={face} alt="" className="size-full rounded-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

// Overlapping row of avatars with a "+N" overflow chip.
export function AvatarStack({
  people,
  max = 5,
  size = 20,
}: {
  people: { name: string; ring?: boolean }[];
  max?: number;
  size?: number;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((p, i) => (
        <span key={i} className={`flex ${i > 0 ? "-ml-1.5" : ""} ${p.ring ? "mr-[9px]" : ""}`}>
          <Avatar name={p.name} size={size} ring={p.ring} />
        </span>
      ))}
      {extra > 0 && (
        <span
          className="-ml-1.5 inline-flex items-center justify-center rounded-full bg-surface-2 font-semibold text-muted ring-1 ring-line"
          style={{ width: size, height: size, fontSize: size * 0.38 }}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}

// The payer, big, like the author of a comment. Several payers share the same
// square: two small avatars on the diagonal, the second one "+N" beyond two.
export function PayerAvatar({ payers, size = 36 }: { payers: string[]; size?: number }) {
  if (payers.length <= 1) return <Avatar name={payers[0] ?? "?"} size={size} />;
  const small = Math.round(size * 0.66);
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      <span className="absolute left-0 top-0 flex">
        <Avatar name={payers[0]} size={small} />
      </span>
      <span className="absolute bottom-0 right-0 flex rounded-full ring-2 ring-surface">
        {payers.length === 2 ? (
          <Avatar name={payers[1]} size={small} />
        ) : (
          <span
            className="inline-flex items-center justify-center rounded-full bg-surface-2 font-semibold text-muted"
            style={{ width: small, height: small, fontSize: small * 0.42 }}
          >
            +{payers.length - 1}
          </span>
        )}
      </span>
    </span>
  );
}

// Who an expense is for: avatars for a few people, a head count for more.
// The primary color means "you're in": on the count, or as a ring on your avatar.
export function SplitPeople({
  people,
  max,
  size = 18,
}: {
  people: { name: string; me: boolean }[];
  max: number;
  size?: number;
}) {
  if (people.length <= max)
    return (
      <AvatarStack
        people={[...people]
          .sort((a, b) => Number(b.me) - Number(a.me))
          .map((p) => ({ name: p.name, ring: p.me }))}
        max={max}
        size={size}
      />
    );
  return (
    <span
      className={`flex items-center gap-1 font-semibold tabular-nums ${
        people.some((p) => p.me) ? "text-primary" : ""
      }`}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className="shrink-0"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
      {people.length}
    </span>
  );
}
