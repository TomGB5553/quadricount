// How the signed-in user's own card stands out among everyone's.
export const tileClass = (mine: boolean) =>
  mine
    ? "bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))] ring-2 ring-primary"
    : "bg-surface ring-1 ring-line/60";

export function YouBadge({ label }: { label: string }) {
  return (
    <span className="ml-auto shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold leading-none text-primary-ink">
      {label}
    </span>
  );
}
