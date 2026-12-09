"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock3 } from "lucide-react";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { createBrowserSupabaseClient, getBrowserSupabaseSession, hasSupabaseConfig } from "@/lib/supabase";
import { verificationLabel, verificationMethodOf, verificationStatusOf, type VerificationStatus } from "@/lib/verification";
import { DocumentUploadForm } from "./DocumentUploadForm";
import { SchoolEmailForm } from "./SchoolEmailForm";
import styles from "../auth.module.css";

type Panel =
  | { kind: "checking" }
  | { kind: "failed" }
  | { kind: "ready"; nickname: string; memberStatus: string | null; verification: VerificationStatus; rejectedReason: string | null };

// With design mode off: the member's own verification status and how their status verifies (docs/membership-policy.md).
// Students verify here with a code sent to their school email; the other statuses upload a document an admin checks.
export function VerificationStatusPanel() {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!hasSupabaseConfig()) {
        setPanel({ kind: "failed" });
        return;
      }
      const { data } = await getBrowserSupabaseSession();
      if (cancelled) return;
      const user = data.session?.user;
      if (!user) {
        router.replace("/auth?next=/auth/verify");
        return;
      }

      // "*" also works on a database that does not have verification_status yet.
      const { data: profile, error } = await createBrowserSupabaseClient().from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (cancelled) return;
      if (error || !profile) {
        setPanel({ kind: "failed" });
        return;
      }
      const row = profile as { nickname?: string | null; member_status?: string | null; verification_status?: string | null };
      const verification = verificationStatusOf(row.verification_status);

      // A rejected document request leaves the member a reason. Older databases without the table just show none.
      let rejectedReason: string | null = null;
      if (verification === "unverified") {
        const { data } = await createBrowserSupabaseClient()
          .from("verification_documents")
          .select("status,reject_reason")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        const last = data as { status?: string; reject_reason?: string | null } | null;
        if (last?.status === "rejected") rejectedReason = last.reject_reason || "사유가 적혀 있지 않아요.";
      }

      setPanel({
        kind: "ready",
        nickname: row.nickname?.trim() || "회원",
        memberStatus: row.member_status ?? null,
        verification,
        rejectedReason
      });
    }

    load().catch(() => {
      if (!cancelled) setPanel({ kind: "failed" });
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (panel.kind === "checking") return <p className={styles.description} role="status">인증 상태를 확인하고 있어요…</p>;
  if (panel.kind === "failed") return <p className={styles.description} role="status">인증 상태를 불러오지 못했어요. 잠시 후 다시 시도해주세요.</p>;

  const method = verificationMethodOf(panel.memberStatus);
  return (
    <div className={styles.verification}>
      <div className={styles.memberPreview}>
        <strong>{panel.nickname}</strong>
        {panel.verification === "verified" ? (
          <VerifiedBadge className={styles.verifiedBadge} />
        ) : (
          <span className={styles.memberBadge}>{panel.verification === "pending" ? <Clock3 size={14} aria-hidden /> : null}{verificationLabel(panel.verification)}</span>
        )}
      </div>
      {panel.verification === "verified" ? (
        <>
          <h2>인증이 끝났어요</h2>
          <p>닉네임 옆에 Verified 배지가 표시돼요.</p>
        </>
      ) : panel.verification === "pending" ? (
        <>
          <h2>관리자 확인 대기</h2>
          <p>제출한 서류를 관리자가 확인하고 있어요. 확인이 끝나면 Verified 배지가 표시돼요.</p>
        </>
      ) : method ? (
        <>
          <h2>{method.method}</h2>
          <p>{method.description}</p>
          {panel.memberStatus === "student" ? (
            <SchoolEmailForm onVerified={() => setPanel((current) => (current.kind === "ready" ? { ...current, verification: "verified" } : current))} />
          ) : (
            <>
              {panel.rejectedReason ? <p role="status">지난 서류는 반려됐어요. 사유: {panel.rejectedReason}<br />서류를 다시 올려주세요.</p> : null}
              <DocumentUploadForm
                documentLabel={method.document ?? "인증 서류"}
                onSubmitted={() => setPanel((current) => (current.kind === "ready" ? { ...current, verification: "pending", rejectedReason: null } : current))}
              />
            </>
          )}
        </>
      ) : (
        <>
          <h2>현재 상태가 필요해요</h2>
          <p>가입할 때 현재 상태를 고르지 않은 계정이에요. 현재 상태를 정하는 기능은 곧 추가돼요.</p>
        </>
      )}
    </div>
  );
}
