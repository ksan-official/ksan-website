import { NextResponse } from "next/server";
import { requestUser } from "@/lib/request-user";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase";
import { documentBucket } from "@/lib/verification-documents";

// Account deletion from My Page (docs/membership-policy.md). DELETE takes the member's password, then:
// 1. deletes their files (profile photos, verification documents), since storage keeps files after an account goes;
// 2. keeps their event and job applications but removes who sent them, so the counts stay;
// 3. deletes the login account. The profile, saved items and verification records go with it (supabase/schema.sql).
// Each step can run again, so a member whose deletion stopped halfway can simply try again.

const tryAgainLater = "잠시 후 다시 시도해주세요.";
const memberBuckets = ["profile-photos", documentBucket];
const pageSize = 100;
const maxPages = 50;

type ServiceClient = ReturnType<typeof createServiceSupabaseClient>;

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

// Removes every file in a member's folder (bucket/<member id>/<file>), a page at a time. A bucket that
// was never made has no files. Gives up rather than loop forever if files somehow stay.
async function removeMemberFiles(service: ServiceClient, bucket: string, userId: string) {
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await service.storage.from(bucket).list(userId, { limit: pageSize });
    if (error) return /not.?found/i.test(error.message);
    const files = data.filter((item) => item.id !== null);
    if (!files.length) return true;
    const { error: removeError } = await service.storage.from(bucket).remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) return false;
  }
  return false;
}

export async function DELETE(request: Request) {
  const user = await requestUser(request);
  if (!user?.email) return reply({ error: "로그인이 필요해요." }, 401);

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return reply({ error: "비밀번호를 입력해주세요." }, 400);

  const service = createServiceSupabaseClient();
  const { data: profile, error: profileError } = await service.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return reply({ error: `회원 정보를 확인하지 못했어요. ${tryAgainLater}` }, 500);
  // Keeps the site from ending up with no admin: another admin first makes this account a regular member.
  if ((profile as { role?: string } | null)?.role === "admin") {
    return reply({ error: "관리자 계정은 바로 탈퇴할 수 없어요. 다른 관리자가 일반 회원으로 바꾼 뒤 탈퇴해주세요." }, 403);
  }

  // The password proves the member is the one at the keyboard, not someone using a signed-in device.
  const checker = createServerSupabaseClient();
  const { error: passwordError } = await checker.auth.signInWithPassword({ email: user.email, password });
  if (passwordError) {
    return passwordError.status === 429
      ? reply({ error: `시도가 너무 많아요. ${tryAgainLater}` }, 429)
      : reply({ error: "비밀번호가 맞지 않아요. 다시 확인해주세요." }, 403);
  }
  // Ends the login the check just made; the member's own login ends when the account is deleted.
  await checker.auth.signOut({ scope: "local" }).catch(() => undefined);

  for (const bucket of memberBuckets) {
    if (!(await removeMemberFiles(service, bucket, user.id))) {
      return reply({ error: `파일을 지우지 못해 탈퇴를 멈췄어요. ${tryAgainLater}` }, 500);
    }
  }

  const { error: applicationError } = await service
    .from("applications")
    .update({ user_id: null, full_name: "탈퇴한 회원", email: "", school: null, major: null, admission_year: null, message: null, sheets_sync_error: null })
    .eq("user_id", user.id);
  if (applicationError) return reply({ error: `신청 기록을 정리하지 못해 탈퇴를 멈췄어요. ${tryAgainLater}` }, 500);

  const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
  if (deleteError) return reply({ error: `계정을 지우지 못했어요. ${tryAgainLater}` }, 500);

  return reply({ deleted: true });
}
