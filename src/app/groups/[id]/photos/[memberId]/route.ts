import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// A member's photo. The database only returns it to signed-in members of the
// same group; anyone else gets a 404.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  const { memberId } = await params;
  const size = request.nextUrl.searchParams.get("size") === "card" ? "card" : "face";
  const supabase = await createClient();
  const { data } = await supabase
    .from("member_photos")
    .select("face, card")
    .eq("member_id", memberId)
    .maybeSingle<{ face: string; card: string }>();
  if (!data) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(Buffer.from(data[size], "base64")), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      // kept by this person's own browser only, never by a shared cache
      "Cache-Control": "private, max-age=86400",
    },
  });
}
