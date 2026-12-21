"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isLocalDesignMode } from "@/lib/design-preview";
import { createBrowserSupabaseClient, hasSupabaseConfig } from "@/lib/supabase";
import styles from "../auth.module.css";

// Where account deletion ends (docs/membership-policy.md). The account is gone, but this browser still keeps
// its old login, so the page forgets it. It asks the server first: opening this page while signed in to an
// account that still exists must not sign anyone out.
export default function GoodbyePage() {
  const router = useRouter();

  useEffect(() => {
    if (isLocalDesignMode || !hasSupabaseConfig()) return;
    const supabase = createBrowserSupabaseClient();
    void supabase.auth
      .getUser()
      .then(({ error }) => {
        if (error?.status === 401 || error?.status === 403 || error?.status === 404) {
          return supabase.auth.signOut({ scope: "local" });
        }
      })
      .catch(() => undefined);
  }, []);

  return (
    <main className={styles.page} id="main">
      <section className={styles.panel} aria-labelledby="goodbye-title">
        <Link className={styles.brand} href="/" aria-label="KSAN 홈으로">
          <span>네덜란드에서 함께하는 우리</span>
          <Image src="/images/ksan-logo-black.png" alt="KSAN" width={1809} height={584} priority />
        </Link>
        <h1 className={styles.title} id="goodbye-title">탈퇴가 끝났어요</h1>
        <div className={styles.result} role="status">
          <p>그동안 KSAN과 함께해 주셔서 고마워요. 같은 이메일로 언제든 다시 가입할 수 있어요.</p>
          <button className={styles.submit} type="button" onClick={() => router.push("/")}>홈으로 가기</button>
        </div>
      </section>
    </main>
  );
}
