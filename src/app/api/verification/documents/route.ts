import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requestUser } from "@/lib/request-user";
import { createServiceSupabaseClient } from "@/lib/supabase";
import { documentBucket, documentExtension, documentMaxBytes, documentMaxLabel, documentTypeOf } from "@/lib/verification-documents";

// Document verification for graduates, employees and members preparing (docs/membership-policy.md).
// POST takes one document, keeps it in the private verification-documents bucket, and marks the member
// 'pending' through public.submit_verification_document (supabase/schema.sql). Admins decide in /admin/verifications.

const documentStatuses = ["graduate", "employee", "preparing"];
const tryAgainLater = "잠시 후 다시 시도해주세요.";

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

// Why the member cannot send a document now, in words for them.
function refusal(outcome: string, memberStatus: string | null) {
  if (outcome === "verified") return reply({ error: "이미 인증된 계정이에요." }, 409);
  if (outcome === "pending") return reply({ error: "관리자가 서류를 확인하고 있어요. 확인이 끝나면 알려드릴게요." }, 409);
  if (memberStatus === "student") return reply({ error: "학생은 학교 이메일로 인증해주세요." }, 403);
  return reply({ error: "현재 상태가 정해진 회원만 서류로 인증할 수 있어요." }, 403);
}

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return reply({ error: "로그인이 필요해요." }, 401);

  const form = await request.formData().catch(() => null);
  const file = form?.get("document");
  if (!(file instanceof File) || file.size === 0) return reply({ error: "서류 파일을 선택해주세요." }, 400);
  if (file.size > documentMaxBytes) return reply({ error: `${documentMaxLabel} 이하 파일만 올릴 수 있어요.` }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = documentTypeOf(bytes);
  if (!type) return reply({ error: "PDF, JPG, PNG 파일만 올릴 수 있어요." }, 400);

  // submit_verification_document checks this again; checking first avoids storing a file for nothing.
  const service = createServiceSupabaseClient();
  const { data: profile, error: profileError } = await service
    .from("profiles")
    .select("member_status, verification_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return reply({ error: `회원 정보를 불러오지 못했어요. ${tryAgainLater}` }, 500);
  if (profile.verification_status === "verified" || profile.verification_status === "pending") {
    return refusal(profile.verification_status, profile.member_status);
  }
  if (!documentStatuses.includes(profile.member_status ?? "")) return refusal("not_allowed", profile.member_status);

  // Files are kept under the member's id with a new name, never the name the member's computer gave it.
  const id = randomUUID();
  const path = `${user.id}/${id}.${documentExtension[type]}`;
  const { error: uploadError } = await service.storage.from(documentBucket).upload(path, bytes, { contentType: type, upsert: false });
  if (uploadError) return reply({ error: `서류를 올리지 못했어요. ${tryAgainLater}` }, 500);

  const { data: outcome, error: submitError } = await service.rpc("submit_verification_document", {
    p_id: id,
    p_user_id: user.id,
    p_file_path: path,
    p_file_type: type,
    p_file_size: bytes.length
  });
  if (submitError || outcome !== "submitted") {
    // The request was not recorded, so the file is not kept either.
    await service.storage.from(documentBucket).remove([path]);
    return submitError ? reply({ error: `서류를 올리지 못했어요. ${tryAgainLater}` }, 500) : refusal(String(outcome), profile.member_status);
  }

  return reply({ submitted: true });
}
