// The member info asked at signup (docs/membership-policy.md). The limits match the profiles checks in
// supabase/schema.sql, which make the final call; the form also refuses admission years after next year.
// Checking here lets the signup form explain a problem before sending anything.

export const memberStatusOptions = [
  { value: "student", label: "학생" },
  { value: "graduate", label: "졸업생" },
  { value: "employee", label: "직장인" },
  { value: "preparing", label: "준비생 (유학·워홀)" }
] as const;

export type MemberStatus = (typeof memberStatusOptions)[number]["value"];

export function memberStatusLabel(value: string | null | undefined) {
  return memberStatusOptions.find((option) => option.value === value)?.label ?? null;
}

export type MemberInfo = {
  fullName: string;
  birthDate: string;
  memberStatus: string;
  school: string;
  major: string;
  admissionYear: string;
};

function text(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").normalize("NFC").trim();
}

export function readMemberInfo(formData: FormData): MemberInfo {
  return {
    fullName: text(formData, "fullName"),
    birthDate: text(formData, "birthDate"),
    memberStatus: text(formData, "memberStatus"),
    school: text(formData, "school"),
    major: text(formData, "major"),
    admissionYear: text(formData, "admissionYear")
  };
}

// Today in the member's own calendar, written like the date field writes it (2026-12-05).
function todayText(now: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// A real day written as YYYY-MM-DD: 2000-02-31 is not one.
function isCalendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Length in characters as the database counts them (an emoji is one, not two).
function length(value: string) {
  return Array.from(value).length;
}

export function getMemberInfoProblem(info: MemberInfo, now = new Date()) {
  if (length(info.fullName) < 1 || length(info.fullName) > 50) return "실명을 50자 이내로 입력해주세요.";
  if (!isCalendarDay(info.birthDate) || info.birthDate < "1900-01-01" || info.birthDate > todayText(now)) {
    return "생년월일을 다시 확인해주세요.";
  }
  if (!memberStatusLabel(info.memberStatus)) return "현재 상태를 선택해주세요.";
  if (info.memberStatus !== "student") return null;

  if (length(info.school) < 1 || length(info.school) > 100) return "학교를 100자 이내로 입력해주세요.";
  if (length(info.major) < 1 || length(info.major) > 100) return "전공을 100자 이내로 입력해주세요.";
  const year = Number(info.admissionYear);
  if (!/^\d{4}$/.test(info.admissionYear) || year < 1950 || year > now.getFullYear() + 1) {
    return "입학연도를 4자리 숫자로 입력해주세요. (예: 2024)";
  }
  return null;
}

// What travels with the signup; the database trigger copies it into the new profile.
// School details go only for students, so the other statuses never store them.
export function signupMetadata(info: MemberInfo) {
  return {
    full_name: info.fullName,
    birth_date: info.birthDate,
    member_status: info.memberStatus,
    ...(info.memberStatus === "student"
      ? { school: info.school, major: info.major, admission_year: info.admissionYear }
      : {})
  };
}
