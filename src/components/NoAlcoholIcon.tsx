// "Doesn't drink alcohol": a crossed-out wine glass, white on wine red.
export default function NoAlcoholIcon({
  size = 20,
  title,
  className = "",
}: {
  size?: number;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#A3195B] align-middle text-white ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        width={size * 0.68}
        height={size * 0.68}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 21h8M12 15v6M7 3h10l1 7c0 3-2.7 5-6 5s-6-2-6-5zM3 3l18 18" />
      </svg>
    </span>
  );
}
