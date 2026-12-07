import { memberStatusLabel, type MemberStatus } from "@/lib/member-info";

// Identity verification (docs/membership-policy.md). The database keeps the state in profiles.verification_status,
// and only admins and the server change it.
export const verificationStatuses = ["unverified", "pending", "verified"] as const;
export type VerificationStatus = (typeof verificationStatuses)[number];

// Anything else, such as a database that does not have the column yet, counts as not verified.
export function verificationStatusOf(value: unknown): VerificationStatus {
  return verificationStatuses.find((status) => status === value) ?? "unverified";
}

export function verificationLabel(status: VerificationStatus) {
  if (status === "verified") return "Verified";
  if (status === "pending") return "확인 대기";
  return "미인증";
}

// How each member status verifies: students with their school email, the others with a document an admin checks.
// The team still has to settle which documents employees and preparing members send, so those words may change.
export const verificationMethods: Record<MemberStatus, { method: string; document: string | null; description: string }> = {
  student: {
    method: "학교 이메일 인증",
    document: null,
    description: "학교 이메일로 받은 인증 코드를 입력하면 바로 Verified 배지가 표시돼요."
  },
  graduate: {
    method: "졸업증명서 제출 · 관리자 확인",
    document: "졸업증명서",
    description: "졸업증명서를 올리면 관리자가 확인한 뒤 Verified 배지가 표시돼요."
  },
  employee: {
    method: "재직 확인 서류 제출 · 관리자 확인",
    document: "재직 확인 서류",
    description: "재직을 확인할 수 있는 서류를 올리면 관리자가 확인한 뒤 Verified 배지가 표시돼요."
  },
  preparing: {
    method: "입학허가서 등 서류 제출 · 관리자 확인",
    document: "입학허가서 등 서류",
    description: "입학허가서 같은 서류를 올리면 관리자가 확인한 뒤 Verified 배지가 표시돼요."
  }
};

// The method for a member's status, or null when the status is missing (members who joined before it was asked).
export function verificationMethodOf(memberStatus: string | null | undefined) {
  return memberStatusLabel(memberStatus) ? verificationMethods[memberStatus as MemberStatus] : null;
}
