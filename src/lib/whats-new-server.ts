import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

// The group the "Essayer" button opens: the active, non-archived, non-gift
// group with the most recent expense; else the one the user joined last.
export async function getTryGroupId(supabase: Db, userId: string): Promise<string | null> {
  const { data: memberships } = await supabase
    .from("group_members")
    .select("group_id, joined_at, groups!inner(archived_at, is_gift)")
    .eq("user_id", userId)
    .eq("status", "active");

  const usable = (memberships ?? []).filter((m) => {
    const g = Array.isArray(m.groups) ? m.groups[0] : m.groups;
    return g && !g.archived_at && !g.is_gift;
  });
  if (usable.length === 0) return null;

  const { data: latest } = await supabase
    .from("expenses")
    .select("group_id")
    .in("group_id", usable.map((m) => m.group_id))
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest) return latest.group_id;

  usable.sort((a, b) => String(b.joined_at).localeCompare(String(a.joined_at)));
  return usable[0].group_id;
}
