import { createBrowserSupabaseClient } from "@/lib/supabase";

// Password reset (docs/membership-policy.md): Supabase emails a link that opens /auth/reset with a short
// login session, and the member picks a new password there. The link works once, for an hour.
export const passwordResetPath = "/auth/reset";
export const passwordMinLength = 8;

type AuthErrorLike = { code?: string; status?: number } | null | undefined;

// Supabase answers the same for addresses without an account, so the pages never say whether one exists.
export async function sendPasswordResetEmail(email: string) {
  try {
    const { error } = await createBrowserSupabaseClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${passwordResetPath}`
    });
    if (!error) return null;
    return error.status === 429 ? "메일을 너무 자주 요청했어요. 잠시 후 다시 시도해주세요." : "메일을 보내지 못했어요. 잠시 후 다시 시도해주세요.";
  } catch {
    return "메일을 보내지 못했어요. 잠시 후 다시 시도해주세요.";
  }
}

export function passwordChangeError(error: AuthErrorLike) {
  if (error?.code === "same_password") return "지금 쓰는 비밀번호와 다른 비밀번호를 입력해주세요.";
  if (error?.code === "weak_password") return `더 안전한 비밀번호를 입력해주세요. ${passwordMinLength}자 이상이어야 해요.`;
  if (error?.code === "session_not_found" || error?.status === 401 || error?.status === 403) {
    return "링크가 만료됐어요. 재설정 링크를 다시 받아주세요.";
  }
  return "비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해주세요.";
}
