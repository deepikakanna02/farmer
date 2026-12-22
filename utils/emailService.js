const { env } = require('../config/env');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const hasBrevo = () => Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);

/** False only on a production server without email settings. Development prints the link instead. */
const canSendEmail = () => hasBrevo() || !env.isProduction;

const resetEmail = (url) => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#fbf7ec;color:#17251b;border-radius:16px;overflow:hidden">
  <div style="background:#1d6b39;color:#ffffff;padding:22px 30px;font-size:22px;font-weight:bold">Farm Trade</div>
  <div style="padding:30px;font-size:16px;line-height:1.6">
    <h1 style="font-size:22px;margin:0 0 12px">Set a new password</h1>
    <p style="margin:0 0 22px">Someone asked to reset the password of your Farm Trade account. The link works once, for one hour.</p>
    <p style="margin:0 0 22px"><a href="${url}" style="display:inline-block;background:#17251b;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 26px;border-radius:999px">Choose a new password</a></p>
    <p style="margin:0 0 12px;font-size:14px">If the button does not work, open this address:<br><a href="${url}" style="color:#1d6b39;word-break:break-all">${url}</a></p>
    <p style="margin:0;font-size:14px">If it was not you, ignore this email. Your password stays the same.</p>
  </div>
</div>`;

/**
 * Uses Brevo's web API and not SMTP, because free hosts such as Render block the SMTP ports.
 * The email never contains the person's name: anyone can sign up with someone else's address,
 * and the name would let them write a message of their own to that person.
 */
const sendPasswordResetEmail = async (to, token) => {
    const url = `${env.clientUrls[0]}/reset-password/${token}`;
    if (!hasBrevo()) {
        if (env.isProduction) throw new Error('BREVO_API_KEY and EMAIL_FROM are not set');
        console.log(`Password reset link for ${to}: ${url}`);
        return;
    }
    const res = await fetch(BREVO_URL, {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
            sender: { name: 'Farm Trade', email: process.env.EMAIL_FROM },
            to: [{ email: to }],
            subject: 'Set a new Farm Trade password',
            htmlContent: resetEmail(url)
        }),
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw new Error(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
};

module.exports = { sendPasswordResetEmail, canSendEmail };
