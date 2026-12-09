"use client";

import { useState, type FormEvent } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase";
import { documentAccept, documentMaxBytes, documentMaxLabel } from "@/lib/verification-documents";
import styles from "../auth.module.css";

// Graduates, employees and members preparing verify with a document an admin checks (docs/membership-policy.md).
// A photo larger than the limit is made smaller in the browser before it is sent.
// In design mode (demo) nothing is sent: the button moves on, even without a file.
export function DocumentUploadForm({ documentLabel, demo = false, onSubmitted }: { documentLabel: string; demo?: boolean; onSubmitted: () => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    if (demo) {
      onSubmitted();
      return;
    }
    const picked = new FormData(event.currentTarget).get("document");
    if (!(picked instanceof File) || picked.size === 0) {
      setStatus("서류 파일을 선택해주세요.");
      return;
    }
    setBusy(true);
    const problem = await send(picked);
    setBusy(false);
    if (problem) {
      setStatus(problem);
      return;
    }
    onSubmitted();
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.documentUpload}><span className={styles.inputLabel}>{documentLabel}</span><input name="document" type="file" accept={documentAccept} required /><span className={styles.fieldHint}>PDF, JPG, PNG · {documentMaxLabel} 이하 (큰 사진은 줄여서 올려요)</span></label>
      <p className={styles.fieldHint}>이름과 생년월일이 보이게 올려주세요. 관리자만 확인하고, 확인이 끝나면 서류는 바로 지워요.</p>
      <button className={styles.submit} disabled={busy} formNoValidate={demo} type="submit">{busy ? "올리는 중…" : "인증 요청하기"}</button>
      {status ? <p className={styles.status} role="status">{status}</p> : null}
    </form>
  );
}

// Sends the document to /api/verification/documents and answers the problem to show, or null when it worked.
async function send(picked: File) {
  try {
    const file = picked.size > documentMaxBytes ? await smallerPhoto(picked) : picked;
    if (!file) return `${documentMaxLabel} 이하 파일만 올릴 수 있어요. PDF는 크기를 줄여서 올려주세요.`;
    const { data } = await createBrowserSupabaseClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return "로그인이 필요해요. 다시 로그인해주세요.";
    const body = new FormData();
    body.append("document", file);
    const response = await fetch("/api/verification/documents", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
    if (response.ok) return null;
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    return result.error ?? "서류를 올리지 못했어요. 잠시 후 다시 시도해주세요.";
  } catch {
    return "서류를 올리지 못했어요. 잠시 후 다시 시도해주세요.";
  }
}

// A JPG or PNG photo redrawn as a JPG at most 2400 pixels wide or tall, small enough to send; null when it cannot be.
async function smallerPhoto(file: File) {
  if (file.type !== "image/jpeg" && file.type !== "image/png") return null;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  // Transparent parts of a PNG would turn black in a JPG.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= documentMaxBytes) return new File([blob], "document.jpg", { type: "image/jpeg" });
  }
  return null;
}
