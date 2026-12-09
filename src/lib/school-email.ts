// School email verification for students (docs/membership-policy.md).
// The limits live in public.start_school_email_code and public.check_school_email_code
// (supabase/schema.sql); these copies are only for the messages members see.
export const schoolEmailCodeMinutes = 10;
export const schoolEmailCodeTries = 5;

// A plain school address, written the way it is stored: lower case, one @, and a domain
// made of letters, digits and hyphens with at least one dot. Anything else is refused.
// No "+": most school mail delivers kim+1@… and kim+2@… to kim@…'s inbox, so one student
// could verify many accounts. Schools do not hand out addresses with "+".
export function normalizeSchoolEmail(value: string) {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) return null;
  return email;
}

// The domains an address could be allowed under: name@student.uva.nl → student.uva.nl, uva.nl.
// allowed_email_domains can list a school's main domain and cover its subdomains.
export function schoolDomainCandidates(email: string) {
  const parts = email.slice(email.lastIndexOf("@") + 1).split(".");
  return parts.slice(0, -1).map((_, index) => parts.slice(index).join("."));
}
