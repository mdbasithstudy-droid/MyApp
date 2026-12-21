import nodemailer from 'nodemailer';

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

/** Report which email provider is configured (never exposes the credentials themselves). */
export function getEmailConfigStatus() {
  if (process.env.RESEND_API_KEY) return { configured: true, provider: 'resend' };
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: null };
}

function fromAddress() {
  return (
    process.env.EMAIL_FROM ||
    process.env.RESEND_FROM ||
    process.env.SMTP_FROM ||
    'Moneypline <onboarding@resend.dev>'
  );
}

function buildMessage(name, otp) {
  const subject = 'Your Moneypline verification code';
  const text =
    `Hi ${name || 'there'},\n\n` +
    `Your Moneypline verification code is ${otp}.\n` +
    `It expires in 5 minutes.\n\n` +
    `If you did not request this, you can ignore this email.`;
  const html =
    `<p>Hi ${escapeHtml(name || 'there')},</p>` +
    `<p>Your <strong>Moneypline</strong> verification code is:</p>` +
    `<p style="font-size:24px;font-weight:700;letter-spacing:4px">${otp}</p>` +
    `<p>This code expires in 5 minutes. If you did not request this, you can ignore this email.</p>`;
  return { subject, text, html };
}

/**
 * Send an OTP email. Throws an error with code EMAIL_NOT_CONFIGURED when no
 * provider credentials are present, or EMAIL_SEND_FAILED when delivery fails.
 * The OTP value is never logged.
 */
export async function sendOtpEmail({ to, name, otp }) {
  const status = getEmailConfigStatus();
  if (!status.configured) {
    const err = new Error('Email delivery is not configured on the server.');
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  const { subject, text, html } = buildMessage(name, otp);

  if (status.provider === 'resend') {
    const url = process.env.RESEND_API_URL || 'https://api.resend.com/emails';
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: fromAddress(), to: [to], subject, text, html }),
      });
    } catch {
      const err = new Error('Unable to reach the email provider.');
      err.code = 'EMAIL_SEND_FAILED';
      throw err;
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('[email] Resend API error', res.status, detail.slice(0, 200));
      const err = new Error('Unable to send the verification email right now.');
      err.code = 'EMAIL_SEND_FAILED';
      throw err;
    }
    return;
  }

  // SMTP transport (works with Gmail app passwords, Brevo, etc.)
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE ?? 'true') === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
  } catch (e) {
    console.error('[email] SMTP error', e.message);
    const err = new Error('Unable to send the verification email right now.');
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }
}
