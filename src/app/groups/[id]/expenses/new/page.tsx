import Link from "next/link";
import { buildPayouts, type Payout } from "@/lib/payout";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getPhotoIds } from "@/lib/member-photos";
import MemberPhotos from "@/components/MemberPhotos";
import { getT } from "@/lib/i18n/server";
import AddEntry from "./AddEntry";

export default async function AddEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    mode?: string;
    from?: string;
    to?: string;
    amount?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const t = await getT();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, default_currency, categories, archived_at")
    .eq("id", id)
    .maybeSingle();
  if (!group) notFound();
  if (group.archived_at) redirect(`/groups/${id}`);

  const [{ data: members }, photoIds] = await Promise.all([
    supabase
      .from("group_members")
      .select("id, display_name, user_id, status, no_alcohol")
      .eq("group_id", id)
      .order("joined_at", { ascending: true }),
    getPhotoIds(supabase, id),
  ]);

  const all = (members ?? []).map((m) => ({
    id: m.id,
    display_name: m.display_name,
  }));
  const active = (members ?? [])
    .filter((m) => m.status === "active")
    .map((m) => ({ id: m.id, display_name: m.display_name }));
  const myMemberId = members?.find((m) => m.user_id === user.id)?.id;

  // payout info for the "record a payment" tab
  const userIds = (members ?? [])
    .map((m) => m.user_id)
    .filter((u): u is string => !!u);
  const [{ data: methodRows }, { data: noteRows }] = userIds.length
    ? await Promise.all([
        supabase
          .from("payout_methods")
          .select("user_id, kind, value, label, position")
          .in("user_id", userIds),
        supabase
          .from("payout_details")
          .select("user_id, payment_note")
          .in("user_id", userIds),
      ])
    : [{ data: [] }, { data: [] }];
  const byUser = buildPayouts(methodRows, noteRows);
  const payoutByMember: Record<string, Payout> = {};
  for (const m of members ?? []) {
    if (m.user_id && byUser[m.user_id]) payoutByMember[m.id] = byUser[m.user_id];
  }

  return (
    <MemberPhotos groupId={id} members={members ?? []} photoIds={photoIds}>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-6">
        <div className="-mb-2 flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-sm text-muted">{group.name}</span>
          <Link
            href={`/groups/${id}`}
            aria-label={t("common.cancel")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-sm transition-colors hover:bg-surface-2 active:scale-95"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Link>
        </div>

        <AddEntry
          groupId={group.id}
          currency={group.default_currency}
          activeMembers={active}
          allMembers={all}
          defaultPayer={myMemberId}
          canScan={!!(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY)}
          categories={group.categories}
          noAlcoholIds={(members ?? [])
            .filter((m) => m.status === "active" && m.no_alcohol)
            .map((m) => m.id)}
          payoutByMember={payoutByMember}
          initialMode={
            sp.mode === "payment" || sp.mode === "gift" ? sp.mode : "expense"
          }
          prefill={{ from: sp.from, to: sp.to, amount: sp.amount }}
        />
      </main>
    </MemberPhotos>
  );
}
