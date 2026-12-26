import { createClient } from "@/lib/supabase/server";
import DeletedNoticeModal, { type DeletedExpense } from "./DeletedNoticeModal";

// Mounted once in the root layout. Tells people when someone else deleted an
// expense they had added, and lets them put it back.
export default async function DeletedNotice() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.rpc("my_deleted_expenses");
  // rendered even when empty, so the popup keeps its state while restoring
  return <DeletedNoticeModal expenses={(data ?? []) as DeletedExpense[]} />;
}
