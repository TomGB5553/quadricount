import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { findAnnouncement } from "@/lib/whats-new";
import { getTryGroupId } from "@/lib/whats-new-server";
import WhatsNewModal from "@/components/WhatsNewModal";

// Preview a "What's new" popup, e.g. /whats-new/gifts-and-recurring.
// Drafts open only on the local dev server; live ones open anywhere, so they
// can be replayed. Closing here never marks anything as seen.
export default async function WhatsNewPreviewPage({ params }: PageProps<"/whats-new/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const announcement = findAnnouncement(id);
  if (!announcement) notFound();
  if (announcement.status === "draft" && process.env.NODE_ENV === "production") notFound();
  const groupId = await getTryGroupId(await createClient(), user.id);

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
      <WhatsNewModal announcements={[announcement]} groupId={groupId} preview />
    </main>
  );
}
