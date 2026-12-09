import { getOptionalEnv } from "@/lib/env";

// Emails the site sends itself (Supabase Auth sends its own signup emails).
// Deployed sites send through Resend once RESEND_API_KEY and EMAIL_FROM are set.
// Local development with the local Supabase sends to its Mailpit inbox (http://127.0.0.1:54324),
// so no real email leaves the computer.

type Email = { to: string; subject: string; text: string };

function localMailpitUrl() {
  if (process.env.NODE_ENV !== "development") return null;
  const override = getOptionalEnv("LOCAL_MAILPIT_URL");
  if (override) return override;
  const supabaseUrl = getOptionalEnv("NEXT_PUBLIC_SUPABASE_URL");
  if (!supabaseUrl) return null;
  const host = new URL(supabaseUrl).hostname;
  return host === "127.0.0.1" || host === "localhost" ? "http://127.0.0.1:54324" : null;
}

function resendSettings() {
  const apiKey = getOptionalEnv("RESEND_API_KEY");
  const from = getOptionalEnv("EMAIL_FROM");
  return apiKey && from ? { apiKey, from } : null;
}

export function canSendEmail() {
  return Boolean(resendSettings() ?? localMailpitUrl());
}

export async function sendEmail({ to, subject, text }: Email) {
  const resend = resendSettings();
  if (resend) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: resend.from, to: [to], subject, text })
    });
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
    return;
  }

  const mailpit = localMailpitUrl();
  if (mailpit) {
    const response = await fetch(`${mailpit}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ From: { Email: "no-reply@ksan.local", Name: "KSAN" }, To: [{ Email: to }], Subject: subject, Text: text })
    });
    if (!response.ok) throw new Error(`Mailpit answered ${response.status}`);
    return;
  }

  throw new Error("No email service is set up.");
}
