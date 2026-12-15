import { env } from "./env";

export type SendEmailResult =
  | { ok: true; mode: "resend" | "log" }
  | { ok: false; mode: "none"; reason: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Send a transactional email via Resend when configured.
 * In non-production without a key, logs the content so local reset still works.
 */
export async function sendTransactionalEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<SendEmailResult> {
  const apiKey = env.resendApiKey;
  if (!apiKey) {
    if (!env.isProduction) {
      console.info(`[dev-email] To: ${opts.to}\nSubject: ${opts.subject}\n\n${opts.text}`);
      return { ok: true, mode: "log" };
    }
    console.warn("RESEND_API_KEY is not set; password reset email was not sent");
    return { ok: false, mode: "none", reason: "email_not_configured" };
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.resendFrom,
        to: [opts.to],
        subject: opts.subject,
        text: opts.text,
        html: opts.html ?? `<p>${escapeHtml(opts.text).replace(/\n/g, "<br/>")}</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error("Resend email request failed:", err instanceof Error ? err.message : err);
    return { ok: false, mode: "none", reason: "network_error" };
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error(`Resend email failed (${response.status}): ${body.slice(0, 500)}`);
    return { ok: false, mode: "none", reason: "provider_error" };
  }

  return { ok: true, mode: "resend" };
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<SendEmailResult> {
  const subject = "Reset your WealthWise India password";
  const text = [
    "We received a request to reset your WealthWise India password.",
    "",
    `Open this link to choose a new password (expires in 1 hour):`,
    resetUrl,
    "",
    "If you did not request this, you can ignore this email.",
  ].join("\n");

  const safeResetUrl = escapeHtml(resetUrl);
  const html = `
    <p>We received a request to reset your WealthWise India password.</p>
    <p><a href="${safeResetUrl}">Choose a new password</a> (link expires in 1 hour).</p>
    <p>If you did not request this, you can ignore this email.</p>
  `.trim();

  return sendTransactionalEmail({ to, subject, text, html });
}
