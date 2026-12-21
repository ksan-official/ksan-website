"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { isLocalDesignMode } from "@/lib/design-preview";
import { createBrowserSupabaseClient } from "@/lib/supabase";

// Account deletion at the bottom of My Page (docs/membership-policy.md). The member types their password,
// /api/account deletes the account, and /auth/goodbye clears this browser's login. In design mode it only
// walks through the screens.
const failed = "탈퇴하지 못했어요. 잠시 후 다시 시도해주세요.";

export function DeleteAccountSection() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocalDesignMode) {
      router.push("/auth/goodbye");
      return;
    }

    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setBusy(true);
    setStatus("탈퇴를 진행하는 중이에요.");
    try {
      const { data } = await createBrowserSupabaseClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setStatus("로그인이 필요해요. 다시 로그인한 뒤 시도해주세요.");
        return;
      }
      const response = await fetch("/api/account", {
        body: JSON.stringify({ password }),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        method: "DELETE"
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setStatus(result.error ?? failed);
        return;
      }
      // A full page load, so nothing on this page keeps the deleted account in memory.
      window.location.replace("/auth/goodbye");
    } catch {
      setStatus(failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mypage-edit-panel">
      <div>
        <strong>회원 탈퇴</strong>
        <p className="muted">
          탈퇴하면 계정, 프로필, 프로필 사진, 저장한 목록, 인증 정보가 바로 지워지고 되돌릴 수 없어요. 행사·채용 신청 기록은 이름과
          연락처를 지운 채 신청 수로만 남아요.
        </p>
      </div>
      {open ? (
        <form className="mypage-profile-form" onSubmit={submit}>
          <label>
            <span>비밀번호 확인</span>
            <input autoComplete="current-password" disabled={busy} name="password" placeholder="지금 쓰는 비밀번호" required={!isLocalDesignMode} type="password" />
          </label>
          <div className="mypage-profile-actions">
            <button className="mypage-profile-save" disabled={busy} type="submit">
              {busy ? "탈퇴하는 중" : "탈퇴하기"}
            </button>
            <button
              className="mypage-cancel-button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setStatus("");
              }}
              type="button"
            >
              취소
            </button>
          </div>
        </form>
      ) : (
        <div className="mypage-profile-actions">
          <button className="mypage-cancel-button" onClick={() => setOpen(true)} type="button">
            회원 탈퇴
          </button>
        </div>
      )}
      {status ? (
        <p className="mypage-photo-status" role="status">
          {status}
        </p>
      ) : null}
    </div>
  );
}
