// Outline of the form instead of the usual mascot: the keyboard is already open
// at this point (see KeyboardLink) and would cover a full-screen loader.
// Normally never seen, since the + button loads the form ahead of the tap.
export default function Loading() {
  const field = "h-[46px] rounded-xl border border-line bg-surface";
  const label = "h-3.5 w-20 rounded bg-surface-2";
  return (
    <main aria-busy className="mx-auto flex w-full max-w-lg flex-1 animate-pulse flex-col gap-6 p-6">
      <div className="-mb-2 flex h-10 items-center">
        <span className="h-3.5 w-32 rounded bg-surface-2" />
      </div>
      <div className="flex flex-col gap-5">
        <div className="h-11 rounded-xl bg-surface-2" />
        <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
          <span className={label} />
          <span className={field} />
          <span className={label} />
          <span className={field} />
        </div>
      </div>
    </main>
  );
}
