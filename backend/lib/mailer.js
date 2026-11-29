// Transactional email. Without SMTP_HOST, messages are written to the server log instead of sent.
const nodemailer = require('nodemailer');

let transport = null;

function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
    });
  }
  return transport;
}

async function sendMail({ to, subject, text }) {
  const mailer = getTransport();
  if (!mailer) {
    console.log(`[mail] not configured; would send to=${to} subject="${subject}"`);
    return { sent: false };
  }
  await mailer.sendMail({
    from: process.env.SMTP_FROM || 'Desk.in <no-reply@desk.in>',
    to,
    subject,
    text,
  });
  return { sent: true };
}

module.exports = { sendMail };
