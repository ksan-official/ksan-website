"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isLocalDesignMode } from "@/lib/design-preview";
import { passwordChangeError, passwordMinLength, sendPasswordResetEmail } from "@/lib/password-reset";
import { createBrowserSupabaseClient, getBrowserSupabaseSession, hasSupabaseConfig } from "@/lib/supabase";
import { readLinkError } from "../link-error";
import styles from "../auth.module.css";

// The link in the password reset email lands here with a short login session (docs/membership-policy.md).
// The member picks a new password, then every device is signed out, so only the new password works.
// In design mode the page shows the same screens without changing anything.
type Outcome = { kind: "checking" } | { kind: "ready" } | { kind: "done" } | { kind: "failed"; expired: boolean };

export default function ResetPasswordPage() {
  const router = useRouter();
  const [outcome, setOutcome] = useState<Outcome>(isLocalDesignMode ? { kind: "ready" } : { kind: "checking" });
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isLocalDesignMode) return;
    let cancelled = false;

    async function check() {
      // Waits until the Supabase client has read the address and saved the session, if there is one.
      const { data } = hasSupabaseConfig() ? await getBrowserSupabaseSession() : { data: { session: null } };
      if (cancelled) return;
      const linkError = readLinkError();
      setOutcome(linkError || !data.session ? { kind: "failed", expired: linkError?.expired ?? false } : { kind: "ready" });
    }

    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus(null);
    if (isLocalDesignMode) {
      setOutcome({ kind: "done" });
      return;
    }

    const password = String(data.get("password") ?? "");
    if (password !== String(data.get("confirmPassword") ?? "")) {
      setStatus("비밀번호가 일치하지 않습니다. 다시 확인해주세요.");
      (form.elements.namedItem("confirmPassword") as HTMLInputElement | null)?.focus();
      return;
    }

    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setStatus(passwordChangeError(error));
        return;
      }
      // Ends every session, this one included. The password has already changed even if this fails.
      await supabase.auth.signOut({ scope: "global" }).catch(() => undefined);
      setOutcome({ kind: "done" });
    } catch {
      setStatus(passwordChangeError(null));
    } finally {
      setBusy(false);
    }
  }

  async function resend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setStatus(null);
    const problem = await sendPasswordResetEmail(email);
    setBusy(false);
    setStatus(problem ?? "가입한 이메일이라면 새 재설정 링크를 보냈어요. 새 메일의 링크를 눌러주세요.");
  }

  return (
    <main className={styles.page} id="main">
      <section className={styles.panel} aria-labelledby="reset-title">
        <Link className={styles.brand} href="/" aria-label="KSAN 홈으로">
          <span>네덜란드에서 함께하는 우리</span>
          <Image src="/images/ksan-logo-black.png" alt="KSAN" width={1809} height={584} priority />
        </Link>
        <h1 className={styles.title} id="reset-title">{outcome.kind === "done" ? "비밀번호 변경 완료" : "비밀번호 재설정"}</h1>
        {outcome.kind === "checking" ? (
          <p className={styles.description} role="status">링크를 확인하고 있어요…</p>
        ) : outcome.kind === "ready" ? (
          <>
            <p className={styles.description}>새로운 비밀번호를 {passwordMinLength}자 이상으로 입력해주세요.</p>
            <form className={styles.form} onSubmit={save}>
              <label>
                <span className={styles.srOnly}>새 비밀번호</span>
                <input autoComplete="new-password" minLength={passwordMinLength} name="password" placeholder={`새 비밀번호 (${passwordMinLength}자 이상)`} required type="password" />
              </label>
              <label>
                <span className={styles.srOnly}>새 비밀번호 확인</span>
                <input aria-describedby={status ? "reset-status" : undefined} autoComplete="new-password" minLength={passwordMinLength} name="confirmPassword" placeholder="새 비밀번호 확인" required type="password" />
              </label>
              <button className={styles.submit} disabled={busy} formNoValidate={isLocalDesignMode} type="submit">
                {busy ? "바꾸는 중…" : "비밀번호 변경하기"}
              </button>
            </form>
          </>
        ) : outcome.kind === "done" ? (
          <div className={styles.result} role="status">
            <p>모든 기기에서 로그아웃했어요. 새로운 비밀번호로 로그인해주세요.</p>
            <button className={styles.submit} type="button" onClick={() => router.push("/auth")}>로그인하기</button>
          </div>
        ) : (
          <div className={styles.verification}>
            <h2>{outcome.expired ? "재설정 링크가 만료됐어요" : "재설정 링크를 확인하지 못했어요"}</h2>
            <p>재설정 링크는 한 번만 쓸 수 있고, 1시간이 지나면 만료돼요. 가입한 이메일로 새 링크를 받아주세요.</p>
            <form className={styles.form} onSubmit={resend}>
              <label>
                <span className={styles.srOnly}>가입한 이메일</span>
                <input autoComplete="email" name="email" placeholder="가입한 이메일" required type="email" />
              </label>
              <button className={styles.submit} disabled={busy} type="submit">{busy ? "보내는 중…" : "재설정 링크 다시 받기"}</button>
            </form>
          </div>
        )}
        {status ? <p className={styles.status} id="reset-status" role="status">{status}</p> : null}
        {outcome.kind !== "done" ? <Link className={styles.switchMode} href="/auth">로그인으로 돌아가기</Link> : null}
      </section>
    </main>
  );
}
