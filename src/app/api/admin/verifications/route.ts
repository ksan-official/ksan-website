import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

function accessToken(request: Request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
}

// Document requests waiting for an admin, oldest first, with what the document is compared against:
// the member's real name and birth date (docs/membership-policy.md).
export async function GET(request: Request) {
  const admin = await requireAdmin(accessToken(request));
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });

  const { data, error } = await admin.serviceClient
    .from("verification_documents")
    .select("id,member_status,file_type,file_size,created_at,member:profiles!verification_documents_user_id_fkey(nickname,full_name,birth_date,email)")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ requests: data ?? [] });
}
