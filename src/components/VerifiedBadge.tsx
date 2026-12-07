// The Verified badge next to a verified member's nickname: an orange seal with a white check (docs/membership-policy.md).
// The seal takes the text colour, so the caller's class sets the orange.
export function VerifiedBadge({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <span className={className} role="img" aria-label="Verified 인증 배지">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" fill="currentColor" />
        <path d="m7.8 12 2.8 2.8 5.6-5.6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
