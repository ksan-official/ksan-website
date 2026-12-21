// Email links (signup, password reset) land on a page, and Supabase adds the outcome to the address.
// When the link works, the browser's Supabase client reads it and saves a login session.
// When it doesn't, the address carries an error such as error_code=otp_expired (too old or already used).
export function readLinkError() {
  const fromHash = new URLSearchParams(window.location.hash.slice(1));
  const fromQuery = new URLSearchParams(window.location.search);
  const code = fromHash.get("error_code") ?? fromQuery.get("error_code");
  if (!code && !fromHash.get("error") && !fromQuery.get("error")) return null;
  return { expired: code === "otp_expired" };
}
