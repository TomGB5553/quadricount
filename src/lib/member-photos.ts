import type { createClient } from "@/lib/supabase/server";

// Which members of a group have a photo. Most groups have none: they keep the
// coloured initials.
export async function getPhotoIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  groupId: string,
): Promise<string[]> {
  const { data } = await supabase
    .from("member_photos")
    .select("member_id, group_members!inner(group_id)")
    .eq("group_members.group_id", groupId);
  return (data ?? []).map((r) => r.member_id as string);
}
