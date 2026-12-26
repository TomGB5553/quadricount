import Link from "next/link";

// A real button to go back. Keep the label short: it never wraps or shrinks.
export default function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      data-tap
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-3.5 text-sm font-bold text-ink shadow-sm transition-transform hover:bg-surface-2 active:scale-95"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 5-7 7 7 7" />
        </svg>
      </span>
      {label}
    </Link>
  );
}
