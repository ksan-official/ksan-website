"use client";

import { useState, type FormEvent } from "react";
import { schoolEmailCodeMinutes } from "@/lib/school-email";
import { createBrowserSupabaseClient } from "@/lib/supabase";
import styles from "../auth.module.css";

// Students verify by typing the 6-digit code sent to their school email (docs/membership-policy.md).
// In design mode (demo) nothing is sent: any address moves on, and any code finishes.
export function SchoolEmailForm({ demo = false, onVerified }: { demo?: boolean; onVerified: () => void }) {
  const [email, setEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Calls /api/verification/school-email and answers the problem to show, or null when it worked.
  async function ask(method: "POST" | "PUT", body: Record<string, string>) {
    try {
      const { data } = await createBrowserSupabaseClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) return "로그인이 필요해요. 다시 로그인해주세요.";
      const response = await fetch("/api/verification/school-email", {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (response.ok) return null;
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      return result.error ?? "요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
    } catch {
      return "요청을 보내지 못했어요. 잠시 후 다시 시도해주세요.";
    }
  }

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextEmail = String(new FormData(event.currentTarget).get("schoolEmail") ?? "").trim().toLowerCase();
    setStatus(null);
    if (!demo) {
      setBusy(true);
      const problem = await ask("POST", { email: nextEmail });
      setBusy(false);
      if (problem) {
        setStatus(problem);
        return;
      }
    }
    setEmail(nextEmail);
    setCodeSent(true);
  }

  async function checkCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setStatus(null);
    if (!demo) {
      setBusy(true);
      const problem = await ask("PUT", { code });
      setBusy(false);
      if (problem) {
        setStatus(problem);
        return;
      }
    }
    onVerified();
  }

  if (!codeSent) {
    return (
      <form className={styles.form} onSubmit={requestCode}>
        <label><span className={styles.inputLabel}>학교 이메일</span><input name="schoolEmail" type="email" placeholder="학교에서 발급한 이메일" required autoComplete="off" defaultValue={email} /></label>
        <p className={styles.fieldHint}>학교 이메일로 6자리 코드를 보내드려요. 코드는 {schoolEmailCodeMinutes}분 동안 쓸 수 있어요.</p>
        <button className={styles.submit} disabled={busy} formNoValidate={demo} type="submit">{busy ? "보내는 중…" : "인증 코드 받기"}</button>
        {status ? <p className={styles.status} role="status">{status}</p> : null}
      </form>
    );
  }

  return (
    <form className={styles.form} onSubmit={checkCode}>
      <p className={styles.method}>{email || "학교 이메일"}로 코드를 보냈어요. 메일이 안 보이면 스팸함도 확인해주세요.</p>
      <label><span className={styles.inputLabel}>인증 코드</span><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="6자리 숫자" required autoFocus /></label>
      <button className={styles.submit} disabled={busy} formNoValidate={demo} type="submit">{busy ? "확인 중…" : "인증하기"}</button>
      <button className={styles.textButton} type="button" onClick={() => { setCodeSent(false); setStatus(null); }}>코드 다시 받기</button>
      {status ? <p className={styles.status} role="status">{status}</p> : null}
    </form>
  );
}
