import { createClient } from "@/lib/supabase/server";
import { pendingAnnouncements } from "@/lib/whats-new";
import { getTryGroupId } from "@/lib/whats-new-server";
import WhatsNewModal from "./WhatsNewModal";

// Mounted once in the root layout. Shows the popup only to signed-in users
// with live announcements they haven't dismissed yet; renders nothing otherwise.
export default async function WhatsNew() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("whats_new_seen_at")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.whats_new_seen_at) return null;

  const pending = pendingAnnouncements(profile.whats_new_seen_at);
  if (pending.length === 0) return null;

  const groupId = await getTryGroupId(supabase, user.id);
  return <WhatsNewModal announcements={pending} groupId={groupId} />;
}
