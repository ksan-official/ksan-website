"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createBrowserSupabaseClient, getBrowserSupabaseSession, hasSupabaseConfig } from "@/lib/supabase";
import { SignupPreview } from "../SignupPreview";
import styles from "../auth.module.css";

// The link in the signup email lands here, and Supabase adds the outcome to the address.
// When the link works, the browser's Supabase client reads it and saves a login session.
// When it doesn't, the address carries an error such as error_code=otp_expired (too old or already used).
type Outcome = { kind: "checking" } | { kind: "joined"; nickname: string } | { kind: "failed"; expired: boolean };

function readLinkError() {
  const fromHash = new URLSearchParams(window.location.hash.slice(1));
  const fromQuery = new URLSearchParams(window.location.search);
  const code = fromHash.get("error_code") ?? fromQuery.get("error_code");
  if (!code && !fromHash.get("error") && !fromQuery.get("error")) return null;
  return { expired: code === "otp_expired" };
}

export default function ConfirmEmailPage() {
  const [outcome, setOutcome] = useState<Outcome>({ kind: "checking" });
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      // Waits until the Supabase client has read the address and saved the session, if there is one.
      const { data } = hasSupabaseConfig() ? await getBrowserSupabaseSession() : { data: { session: null } };
      if (cancelled) return;

      const linkError = readLinkError();
      const user = data.session?.user;
      if (linkError || !user) {
        setOutcome({ kind: "failed", expired: linkError?.expired ?? false });
        return;
      }

      // Show the nickname exactly as the database saved it.
      const { data: profile } = await createBrowserSupabaseClient().from("profiles").select("nickname").eq("id", user.id).maybeSingle();
      if (cancelled) return;
      const savedNickname = (profile as { nickname?: string | null } | null)?.nickname;
      setOutcome({ kind: "joined", nickname: String(savedNickname ?? user.user_metadata.nickname ?? "") });
    }

    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  async function resend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setSending(true);
    setStatus(null);
    try {
      const { error } = await createBrowserSupabaseClient().auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/confirm` }
      });
      setStatus(error ? "메일을 보내지 못했어요. 잠시 후 다시 시도해주세요." : "인증 메일을 다시 보냈어요. 새 메일의 링크를 눌러주세요.");
    } catch {
      setStatus("메일을 보내지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className={styles.page} id="main">
      <section className={styles.panel} aria-labelledby="confirm-title">
        <Link className={styles.brand} href="/" aria-label="KSAN 홈으로">
          <span>네덜란드에서 함께하는 우리</span>
          <Image src="/images/ksan-logo-black.png" alt="KSAN" width={1809} height={584} priority />
        </Link>
        <h1 className={styles.title} id="confirm-title">이메일 인증</h1>
        {outcome.kind === "checking" ? (
          <p className={styles.description} role="status">인증을 확인하고 있어요…</p>
        ) : outcome.kind === "joined" ? (
          <SignupPreview initialStep="joined" initialNickname={outcome.nickname} />
        ) : (
          <div className={styles.verification}>
            <h2>{outcome.expired ? "인증 링크가 만료됐어요" : "인증을 확인하지 못했어요"}</h2>
            <p>인증 링크는 한 번만 쓸 수 있고, 시간이 지나면 만료돼요. 이미 인증했다면 로그인해주세요. 아니라면 가입한 이메일로 인증 메일을 다시 받아주세요.</p>
            <form className={styles.form} onSubmit={resend}>
              <label><span className={styles.srOnly}>가입한 이메일</span><input name="email" type="email" placeholder="가입한 이메일" required autoComplete="email" /></label>
              <button className={styles.submit} disabled={sending} type="submit">{sending ? "보내는 중…" : "인증 메일 다시 받기"}</button>
            </form>
            {status ? <p className={styles.status} role="status">{status}</p> : null}
          </div>
        )}
        {outcome.kind === "failed" ? <Link className={styles.switchMode} href="/auth">로그인하기</Link> : null}
      </section>
    </main>
  );
}
