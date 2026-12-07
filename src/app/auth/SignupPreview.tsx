"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isLocalDesignMode } from "@/lib/design-preview";
import { getMemberInfoProblem, memberStatusOptions, readMemberInfo, signupMetadata, type MemberStatus } from "@/lib/member-info";
import { getNicknameProblem, normalizeNickname } from "@/lib/nickname";
import { createBrowserSupabaseClient, hasSupabaseConfig } from "@/lib/supabase";
import { Clock3 } from "lucide-react";
import styles from "./auth.module.css";

const identities = {
  student: { label: "재학생", method: "학교 이메일 인증", document: "" },
  incoming: { label: "입학예정자", method: "입학허가서 제출 · 관리자 확인", document: "입학허가서" },
  graduate: { label: "졸업생", method: "졸업증명서 제출 · 관리자 확인", document: "졸업증명서" }
};
type Identity = keyof typeof identities;

type SignupStep = "signup" | "sent" | "joined" | "verify" | "pending";

// Supabase's signup errors, in words for members.
function signupErrorMessage(error: { code?: string; message: string }) {
  // The database refused the new profile, and Supabase hides the exact reason behind this message.
  // The form already checked the nickname's format, so the nickname is almost always taken.
  if (error.message.includes("Database error saving new user")) return "이미 사용 중인 닉네임일 수 있어요. 다른 닉네임으로 다시 시도해주세요.";
  if (error.code === "user_already_exists") return "이미 가입된 이메일이에요. 로그인해주세요.";
  if (error.code === "signup_disabled") return "지금은 회원가입을 받지 않고 있어요.";
  if (error.code === "weak_password") return "비밀번호는 8자 이상으로 입력해주세요.";
  if (error.code === "email_address_invalid") return "이메일 주소를 다시 확인해주세요.";
  if (error.code?.startsWith("over_")) return "요청이 많아요. 잠시 후 다시 시도해주세요.";
  return `가입하지 못했어요. 잠시 후 다시 시도해주세요. (${error.message})`;
}

export function SignupPreview({ initialStep = "signup", initialNickname }: { initialStep?: SignupStep; initialNickname?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<SignupStep>(initialStep);
  const [nickname, setNickname] = useState(initialNickname ?? (initialStep === "signup" ? "" : "운하산책"));
  const [email, setEmail] = useState("");
  const [memberStatus, setMemberStatus] = useState<MemberStatus | "">("");
  const [status, setStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [identity, setIdentity] = useState<Identity>("student");
  const current = identities[identity];

  // Real signup (design mode off): Supabase creates the account and emails a confirmation link.
  async function signUp(form: HTMLFormElement) {
    const formData = new FormData(form);
    const nextNickname = normalizeNickname(String(formData.get("nickname") ?? ""));
    const nextEmail = String(formData.get("email") ?? "").trim();
    const memberInfo = readMemberInfo(formData);
    const problem = getNicknameProblem(nextNickname) ?? getMemberInfoProblem(memberInfo);
    if (problem) {
      setStatus(problem);
      return;
    }
    if (!hasSupabaseConfig()) {
      setStatus("계정 기능이 아직 준비 중입니다.");
      return;
    }

    setSubmitting(true);
    setStatus(null);
    try {
      const { error } = await createBrowserSupabaseClient().auth.signUp({
        email: nextEmail,
        password: String(formData.get("password") ?? ""),
        options: {
          // The nickname and member info travel with the signup; the database trigger copies them into the new profile.
          data: { nickname: nextNickname, ...signupMetadata(memberInfo) },
          // The link in the email brings the member to /auth/confirm.
          emailRedirectTo: `${window.location.origin}/auth/confirm`
        }
      });
      if (error) {
        setStatus(signupErrorMessage(error));
        return;
      }
      setNickname(nextNickname);
      setEmail(nextEmail);
      setStep("sent");
    } catch {
      setStatus("가입 요청을 보내지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (step === "signup") {
    return (
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault();
        if (!isLocalDesignMode) {
          void signUp(event.currentTarget);
          return;
        }
        const formData = new FormData(event.currentTarget);
        const value = String(formData.get("nickname") ?? "").trim();
        setNickname(value || "운하산책");
        setStep("joined");
      }}>
        <p className={styles.signupIntro}>학교 이메일이 없어도 가입할 수 있어요.<br />신분 인증은 가입 후 진행해주세요.</p>
        <label><span className={styles.srOnly}>닉네임</span><input name="nickname" placeholder="닉네임" required minLength={2} maxLength={20} pattern=".*\S.*" autoComplete="nickname" /></label>
        <p className={styles.fieldHint}>글, 댓글, 중고거래 등 모든 활동에 닉네임이 표시됩니다.</p>
        <label><span className={styles.srOnly}>가입 이메일</span><input name="email" placeholder="이메일" type="email" required autoComplete="email" /></label>
        <label><span className={styles.srOnly}>가입 비밀번호</span><input name="password" placeholder="비밀번호 (8자 이상)" type="password" required minLength={8} autoComplete="new-password" /></label>
        <fieldset className={styles.profile}>
          <legend>회원 정보</legend>
          <label><span className={styles.inputLabel}>실명</span><input name="fullName" placeholder="홍길동" required maxLength={50} autoComplete="name" /></label>
          <label><span className={styles.inputLabel}>생년월일</span><input name="birthDate" type="date" required min="1900-01-01" autoComplete="bday" /></label>
          <label>
            <span className={styles.inputLabel}>현재 상태</span>
            <select name="memberStatus" required value={memberStatus} onChange={(event) => setMemberStatus(event.target.value as MemberStatus)}>
              <option value="" disabled>선택해주세요</option>
              {memberStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {memberStatus === "student" ? (
            <>
              <label><span className={styles.inputLabel}>학교</span><input name="school" placeholder="University of Amsterdam" required maxLength={100} /></label>
              <label><span className={styles.inputLabel}>전공</span><input name="major" placeholder="Communication Science" required maxLength={100} /></label>
              <label><span className={styles.inputLabel}>입학연도</span><input name="admissionYear" placeholder="2024" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} /></label>
            </>
          ) : null}
          <p className={styles.fieldHint}>실명과 생년월일은 관리자만 볼 수 있어요. 다른 회원에게는 닉네임만 보여요.</p>
        </fieldset>
        <button className={styles.submit} disabled={submitting} formNoValidate={isLocalDesignMode} type="submit">{submitting ? "가입 중…" : "가입하기"}</button>
        {status ? <p className={styles.status} role="status">{status}</p> : null}
      </form>
    );
  }

  if (step === "sent") {
    return (
      <div className={styles.verification} role="status">
        <h2>이메일을 확인해주세요</h2>
        <p>{email}로 인증 메일을 보냈어요.<br />메일의 링크를 누르면 가입이 완료돼요.</p>
        <p>메일이 오지 않으면 스팸함을 확인해주세요. 이미 가입한 이메일이라면 로그인해주세요.</p>
      </div>
    );
  }

  return (
    <div className={styles.verification}>
      {step !== "joined" && <div className={styles.memberPreview}>
        <strong>{nickname}</strong>
        <span className={styles.memberBadge}>{step === "pending" ? <Clock3 size={14} aria-hidden /> : null}{step === "pending" ? `${current.label} · 확인 대기` : "미인증"}</span>
      </div>}
      {step === "joined" ? (
        <>
          <h2>반가워요, {nickname}님</h2>
          <p>인증하면 닉네임 옆에 Verified 배지가 표시돼요.<br />중고거래에서도 인증 여부를 확인할 수 있어요.</p>
          <div className={styles.memberPreview} aria-label="인증 후 닉네임 표시">
            <strong>{nickname}</strong>
            <span className={styles.verifiedBadge} role="img" aria-label="Verified 인증 배지">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" fill="currentColor" />
                <path d="m7.8 12 2.8 2.8 5.6-5.6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
          {isLocalDesignMode ? (
            <>
              <button className={styles.submit} type="button" onClick={() => setStep("verify")}>인증하기</button>
              <Link className={styles.textButton} href="/mypage">나중에 하기</Link>
            </>
          ) : (
            <>
              {/* Identity verification is not built yet, so real members go straight to My Page. */}
              <button className={styles.submit} type="button" onClick={() => router.push("/mypage")}>마이페이지로 가기</button>
              <p>신분 인증은 준비 중이에요. 열리면 마이페이지에서 안내해드릴게요.</p>
            </>
          )}
        </>
      ) : step === "verify" ? (
        <form className={styles.form} onSubmit={(event) => { event.preventDefault(); setStep("pending"); }}>
          <fieldset className={styles.identityChoices}>
            <legend>어떤 신분으로 인증할까요?</legend>
            <div>{Object.entries(identities).map(([key, item]) => (
              <label key={key}><input type="radio" name="identity" value={key} checked={identity === key} onChange={() => setIdentity(key as Identity)} /><span>{item.label}</span></label>
            ))}</div>
          </fieldset>
          <p className={styles.method}>{current.method}</p>
          <label><span className={styles.inputLabel}>실명</span><input name="legalName" autoComplete="name" placeholder="인증 자료와 동일한 이름" required /></label>
          <p className={styles.fieldHint}>실명은 관리자에게만 공개되며, 다른 회원에게는 닉네임만 표시됩니다.</p>
          {identity === "student" ? (
            <label><span className={styles.inputLabel}>학교 이메일</span><input name="schoolEmail" type="email" placeholder="학교에서 발급한 이메일" required autoComplete="off" /></label>
          ) : (
            <label className={styles.documentUpload} key={identity}><span className={styles.inputLabel}>{current.document}</span><input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png" required /><span className={styles.fieldHint}>PDF, JPG, PNG</span></label>
          )}
          <button className={styles.submit} formNoValidate={isLocalDesignMode} type="submit">{identity === "student" ? "인증 메일 받기" : "인증 요청하기"}</button>
        </form>
      ) : (
        <div className={styles.result} role="status">
          <h2>{identity === "student" ? "학교 이메일 확인 대기" : "관리자 확인 대기"}</h2>
          <p>{identity === "student" ? "학교 이메일로 받은 인증 링크를 확인하면 Verified 배지가 표시됩니다." : `${current.document}를 관리자가 확인한 뒤 Verified 배지가 표시됩니다.`}</p>
          <button className={styles.textButton} type="button" onClick={() => setStep("verify")}>인증 정보 다시 입력하기</button>
        </div>
      )}

    </div>
  );
}
