import { createHash, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { canSendEmail, sendEmail } from "@/lib/email";
import { normalizeSchoolEmail, schoolDomainCandidates, schoolEmailCodeMinutes, schoolEmailCodeTries } from "@/lib/school-email";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase";

// School email verification for students (docs/membership-policy.md).
// POST emails a 6-digit code to the student's school address; PUT checks the code they typed.
// The limits (one code a minute, 5 a day, 5 tries a code) are kept by the database functions
// public.start_school_email_code and public.check_school_email_code in supabase/schema.sql.

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

async function requestUser(request: Request) {
  const accessToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!accessToken) return null;
  const { data, error } = await createServerSupabaseClient(accessToken).auth.getUser(accessToken);
  return error ? null : data.user;
}

async function readBody(request: Request) {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const tryAgainLater = "잠시 후 다시 시도해주세요.";
const emailTaken = "이미 다른 계정 인증에 쓰인 학교 이메일이에요.";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return reply({ error: "로그인이 필요해요." }, 401);
  if (!canSendEmail()) return reply({ error: "메일 보내기가 아직 준비 중이에요." }, 503);

  const typed = String((await readBody(request)).email ?? "");
  // normalizeSchoolEmail refuses "+" too; this only says why.
  if (typed.includes("+")) return reply({ error: "+가 들어간 주소는 쓸 수 없어요. 학교에서 받은 주소를 그대로 입력해주세요." }, 400);
  const email = normalizeSchoolEmail(typed);
  if (!email) return reply({ error: "학교 이메일 주소를 다시 확인해주세요." }, 400);

  const service = createServiceSupabaseClient();
  const { data: profile, error: profileError } = await service
    .from("profiles")
    .select("member_status, verification_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return reply({ error: `회원 정보를 불러오지 못했어요. ${tryAgainLater}` }, 500);
  if (profile.verification_status === "verified") return reply({ error: "이미 인증된 계정이에요." }, 409);
  if (profile.verification_status === "pending") return reply({ error: "관리자가 서류를 확인하고 있어요." }, 409);
  if (profile.member_status !== "student") return reply({ error: "학교 이메일 인증은 학생만 할 수 있어요." }, 403);

  // Only schools the team listed in allowed_email_domains.
  const { data: domains, error: domainError } = await service
    .from("allowed_email_domains")
    .select("domain")
    .in("domain", schoolDomainCandidates(email))
    .eq("enabled", true)
    .limit(1);
  if (domainError) return reply({ error: `학교 이메일을 확인하지 못했어요. ${tryAgainLater}` }, 500);
  if (!domains?.length) return reply({ error: "아직 등록되지 않은 학교 이메일이에요. 학교 추가가 필요하면 KSAN에 문의해주세요." }, 400);

  // Only a hash of the code is stored: sha256 of '<request id>:<code>',
  // which public.check_school_email_code works out again from the code the member types.
  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { data: started, error: startError } = await service.rpc("start_school_email_code", {
    p_id: id,
    p_user_id: user.id,
    p_email: email,
    p_code_hash: createHash("sha256").update(`${id}:${code}`).digest("hex")
  });
  if (startError) return reply({ error: `코드를 만들지 못했어요. ${tryAgainLater}` }, 500);
  if (started === "email_taken") return reply({ error: emailTaken }, 409);
  if (started === "wait") return reply({ error: "코드는 1분에 한 번 받을 수 있어요. 잠시 후 다시 시도해주세요." }, 429);
  if (started === "daily_limit") return reply({ error: "오늘은 코드를 더 받을 수 없어요. 내일 다시 시도해주세요." }, 429);
  if (started !== "created") return reply({ error: `코드를 만들지 못했어요. ${tryAgainLater}` }, 500);

  try {
    await sendEmail({
      to: email,
      subject: "[KSAN] 학교 이메일 인증 코드",
      text: [
        `KSAN 학교 이메일 인증 코드: ${code}`,
        "",
        `${schoolEmailCodeMinutes}분 안에 KSAN 인증 화면에 입력해주세요.`,
        "직접 요청하지 않았다면 이 메일은 무시해도 돼요."
      ].join("\n")
    });
  } catch {
    // The member never got this code, so it should not count against their limits.
    await service.from("school_email_verifications").delete().eq("id", id);
    return reply({ error: `메일을 보내지 못했어요. ${tryAgainLater}` }, 502);
  }

  return reply({ email, minutes: schoolEmailCodeMinutes });
}

export async function PUT(request: Request) {
  const user = await requestUser(request);
  if (!user) return reply({ error: "로그인이 필요해요." }, 401);

  const code = String((await readBody(request)).code ?? "").trim();
  if (!/^\d{6}$/.test(code)) return reply({ error: "6자리 숫자 코드를 입력해주세요." }, 400);

  const { data, error } = await createServiceSupabaseClient().rpc("check_school_email_code", { p_user_id: user.id, p_code: code });
  if (error) return reply({ error: `코드를 확인하지 못했어요. ${tryAgainLater}` }, 500);
  if (data === "verified") return reply({ verified: true });
  if (data === "wrong") return reply({ error: `코드가 맞지 않아요. ${schoolEmailCodeTries}번 틀리면 새 코드를 받아야 해요.` }, 400);
  if (data === "email_taken") return reply({ error: emailTaken }, 409);
  return reply({ error: "코드가 만료됐어요. 새 코드를 받아주세요." }, 410);
}
