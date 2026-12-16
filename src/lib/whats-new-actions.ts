"use server";

import { createClient } from "@/lib/supabase/server";

// Called when the user closes the "What's new" popup: everything published up
// to now counts as seen for this account (on every device).
export async function markWhatsNewSeen() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from("profiles")
    .update({ whats_new_seen_at: new Date().toISOString() })
    .eq("id", user.id);
}
