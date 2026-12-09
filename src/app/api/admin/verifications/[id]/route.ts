import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { canSendEmail, sendEmail } from "@/lib/email";
import { createServiceSupabaseClient } from "@/lib/supabase";
import { documentBucket, rejectReasonMaxLength } from "@/lib/verification-documents";

// One document request (docs/membership-policy.md).
// GET makes a link to the document that works for one minute, only when an admin asks to see it.
// PATCH approves or rejects the request (public.review_verification_document in supabase/schema.sql),
// then deletes the file: once decided, only the decision is kept.

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function accessToken(request: Request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
}

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

export async function GET(request: Request, context: RouteContext) {
  const admin = await requireAdmin(accessToken(request));
  if (!admin.ok) return reply({ error: admin.error }, 401);

  const { id } = await context.params;
  if (!uuidPattern.test(id)) return reply({ error: "요청을 찾지 못했어요." }, 404);
  const { data: row, error } = await admin.serviceClient
    .from("verification_documents")
    .select("file_path")
    .eq("id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (error) return reply({ error: error.message }, 500);
  if (!row?.file_path) return reply({ error: "확인할 서류가 없어요. 이미 처리된 요청일 수 있어요." }, 404);

  const { data: signed, error: signError } = await admin.serviceClient.storage.from(documentBucket).createSignedUrl(row.file_path, 60);
  if (signError || !signed) return reply({ error: "서류 링크를 만들지 못했어요." }, 500);

  return reply({ url: signed.signedUrl });
}

export async function PATCH(request: Request, context: RouteContext) {
  const admin = await requireAdmin(accessToken(request));
  if (!admin.ok) return reply({ error: admin.error }, 401);

  const { id } = await context.params;
  if (!uuidPattern.test(id)) return reply({ error: "요청을 찾지 못했어요." }, 404);
  const body = (await request.json().catch(() => ({}))) as { decision?: unknown; reason?: unknown };
  if (body.decision !== "approve" && body.decision !== "reject") return reply({ error: "승인 또는 반려를 골라주세요." }, 400);
  const approve = body.decision === "approve";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!approve && !reason) return reply({ error: "반려 사유를 적어주세요. 회원에게 보여요." }, 400);
  if (reason.length > rejectReasonMaxLength) return reply({ error: `반려 사유는 ${rejectReasonMaxLength}자 이하로 적어주세요.` }, 400);

  const { data: outcome, error } = await admin.serviceClient.rpc("review_verification_document", {
    p_id: id,
    p_admin_id: admin.userId,
    p_approve: approve,
    p_reason: approve ? null : reason
  });
  if (error) return reply({ error: error.message }, 500);
  if (outcome === "not_pending") return reply({ error: "이미 처리된 요청이에요." }, 409);
  if (outcome === "not_admin") return reply({ error: "관리자만 처리할 수 있어요." }, 403);
  if (outcome === "reason_required") return reply({ error: "반려 사유를 적어주세요. 회원에게 보여요." }, 400);
  if (outcome !== "approved" && outcome !== "rejected") return reply({ error: "처리하지 못했어요." }, 500);

  // The document is no longer needed: delete the file, then forget where it was.
  const { data: row } = await admin.serviceClient.from("verification_documents").select("user_id,file_path").eq("id", id).maybeSingle();
  let fileDeleted = !row?.file_path;
  if (row?.file_path) {
    const { error: removeError } = await admin.serviceClient.storage.from(documentBucket).remove([row.file_path]);
    if (!removeError) {
      await admin.serviceClient.from("verification_documents").update({ file_path: null }).eq("id", id);
      fileDeleted = true;
    }
  }

  if (row?.user_id) await tellMember(admin.serviceClient, row.user_id, outcome === "approved", reason);

  return reply({ status: outcome, fileDeleted });
}

// Emails the member the decision. The decision is saved either way, and the member also sees it
// on /auth/verify, so a failed email is not an error.
async function tellMember(service: ReturnType<typeof createServiceSupabaseClient>, userId: string, approved: boolean, reason: string) {
  if (!canSendEmail()) return;
  const { data: member } = await service.from("profiles").select("email").eq("id", userId).maybeSingle();
  if (!member?.email) return;
  try {
    await sendEmail({
      to: member.email,
      subject: approved ? "[KSAN] 신분 인증이 끝났어요" : "[KSAN] 신분 인증 서류를 다시 확인해주세요",
      text: approved
        ? "제출한 서류로 신분 인증이 끝났어요. 이제 닉네임 옆에 Verified 배지가 표시돼요."
        : ["제출한 서류로는 인증을 마치지 못했어요.", `사유: ${reason}`, "", "KSAN 인증 화면에서 서류를 다시 올려주세요."].join("\n")
    });
  } catch {
    // See above: nothing else to do.
  }
}
