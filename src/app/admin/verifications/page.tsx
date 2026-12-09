"use client";

import { useEffect, useState } from "react";
import { memberStatusLabel } from "@/lib/member-info";
import { createBrowserSupabaseClient } from "@/lib/supabase";
import { rejectReasonMaxLength } from "@/lib/verification-documents";

type DocumentRequest = {
  id: string;
  member_status: string;
  file_type: string;
  file_size: number;
  created_at: string;
  member: { nickname: string | null; full_name: string | null; birth_date: string | null; email: string | null } | null;
};

const fileTypeLabels: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG" };

async function adminToken() {
  const { data } = await createBrowserSupabaseClient().auth.getSession();
  return data.session?.access_token ?? null;
}

// Document requests waiting for an admin (docs/membership-policy.md): compare the document with the member's
// real name and birth date, then approve, or reject with a reason the member reads. The file is deleted once decided.
export default function AdminVerificationsPage() {
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [status, setStatus] = useState<string | null>("인증 요청을 불러오는 중입니다.");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const token = await adminToken();
      if (!token) {
        if (active) setStatus("관리자 세션을 확인하지 못했습니다.");
        return;
      }
      const response = await fetch("/api/admin/verifications", { headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json().catch(() => ({}));
      if (!active) return;
      if (!response.ok) {
        setStatus(`인증 요청을 불러오지 못했습니다. ${result.error ?? ""}`.trim());
        return;
      }
      setRequests(result.requests ?? []);
      setStatus(null);
    }

    load().catch(() => {
      if (active) setStatus("인증 요청을 불러오지 못했습니다.");
    });
    return () => {
      active = false;
    };
  }, []);

  async function openDocument(request: DocumentRequest) {
    // The tab opens right away, inside the click, so the browser does not block it as a pop-up;
    // the one-minute link arrives a moment later.
    const tab = window.open("", "_blank");
    try {
      const token = await adminToken();
      const response = await fetch(`/api/admin/verifications/${request.id}`, { headers: { Authorization: `Bearer ${token ?? ""}` } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error ?? "");
      if (!tab) {
        setStatus("새 탭이 막혔습니다. 브라우저에서 이 사이트의 팝업을 허용해주세요.");
        return;
      }
      tab.opener = null;
      tab.location.href = result.url;
    } catch (error) {
      tab?.close();
      setStatus(`서류를 열지 못했습니다. ${error instanceof Error ? error.message : ""}`.trim());
    }
  }

  async function decide(request: DocumentRequest, approve: boolean) {
    const name = request.member?.full_name || request.member?.nickname || "이 회원";
    let reason = "";
    if (approve) {
      if (!window.confirm(`${name}님을 인증할까요? 서류 파일은 바로 지워집니다.`)) return;
    } else {
      const answer = window.prompt(`${name}님의 요청을 반려하는 사유를 적어주세요. 회원에게 그대로 보입니다. (${rejectReasonMaxLength}자 이하)`);
      if (answer === null) return;
      reason = answer.trim();
      if (!reason) {
        setStatus("반려 사유를 적어주세요.");
        return;
      }
    }

    setBusyId(request.id);
    try {
      const token = await adminToken();
      const response = await fetch(`/api/admin/verifications/${request.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token ?? ""}`, "Content-Type": "application/json" },
        body: JSON.stringify({ decision: approve ? "approve" : "reject", reason })
      });
      const result = await response.json().catch(() => ({}));
      // 409: another admin decided first, so the request leaves the list either way.
      if (response.ok || response.status === 409) setRequests((current) => current.filter((item) => item.id !== request.id));
      if (!response.ok) {
        setStatus(`처리하지 못했습니다. ${result.error ?? ""}`.trim());
        return;
      }
      setStatus(
        `${name}님 요청을 ${approve ? "승인" : "반려"}했습니다.` +
          (result.fileDeleted ? "" : " 서류 파일을 지우지 못했으니 Supabase 저장소의 verification-documents에서 확인해주세요.")
      );
    } catch {
      setStatus("처리하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="admin-page" id="main">
      <header className="admin-page-header">
        <div>
          <p className="admin-kicker">Verification</p>
          <h1>신분 인증</h1>
          <p>서류로 인증을 요청한 회원입니다. 서류의 이름과 생년월일을 회원 정보와 비교한 뒤 승인하거나 반려하세요. 처리하면 서류 파일은 바로 지워집니다.</p>
        </div>
      </header>

      <section className="admin-section">
        <div className="admin-business-list-header">
          <strong>확인 대기 {requests.length}건</strong>
          <span>오래된 요청부터</span>
        </div>
        {status ? <div className="admin-status-line" role="status">{status}</div> : null}
        <table className="admin-table">
          <thead>
            <tr>
              <th>실명</th>
              <th>생년월일</th>
              <th>닉네임 / 이메일</th>
              <th>현재 상태</th>
              <th>제출일</th>
              <th>서류</th>
              <th>결정</th>
            </tr>
          </thead>
          <tbody>
            {requests.length ? (
              requests.map((request) => (
                <tr key={request.id}>
                  <td>{request.member?.full_name || "이름 미입력"}</td>
                  <td>{request.member?.birth_date ?? "-"}</td>
                  <td>
                    {request.member?.nickname ?? "-"}
                    <br />
                    {request.member?.email ?? ""}
                  </td>
                  <td>{memberStatusLabel(request.member_status) ?? request.member_status}</td>
                  <td>{new Date(request.created_at).toLocaleDateString("ko-KR")}</td>
                  <td>
                    <button className="admin-button secondary" type="button" onClick={() => openDocument(request)}>
                      서류 보기
                    </button>
                    <br />
                    {fileTypeLabels[request.file_type] ?? request.file_type} · {(request.file_size / 1024 / 1024).toFixed(1)}MB
                  </td>
                  <td>
                    <button className="admin-button" type="button" disabled={busyId === request.id} onClick={() => decide(request, true)}>
                      승인
                    </button>{" "}
                    <button className="admin-button danger" type="button" disabled={busyId === request.id} onClick={() => decide(request, false)}>
                      반려
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7}>{status ? "-" : "확인을 기다리는 요청이 없습니다."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
