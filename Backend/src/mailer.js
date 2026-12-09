// Sends the mails one by one (each person gets their own mail, so nobody sees the other addresses).
// The Gmail login comes from the website (saved in the user's own browser) or, if set, from Backend/.env.
// A login sent by the website is used only for that request and is never saved or logged here.
const nodemailer = require('nodemailer');
const config = require('./config');

let serverStatus = { ready: false, error: '' }; // the login in .env, if any

const serverLogin = () => (config.gmailUser && config.gmailPass ? { user: config.gmailUser, pass: config.gmailPass, name: config.senderName } : null);

const cleanLogin = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const user = String(raw.user || '').trim();
  const pass = String(raw.pass || '').replace(/\s+/g, ''); // Google shows it in groups of 4
  const name = String(raw.name || '').trim().slice(0, 80);
  if (!user || !pass) return null;
  return { user, pass, name };
};

const makeTransport = (login, { pool = false } = {}) => {
  if (config.dryRun) return nodemailer.createTransport({ jsonTransport: true }); // builds the mail, sends nothing
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: login.user, pass: login.pass },
    ...(pool ? { pool: true, maxConnections: 3, rateDelta: 1000, rateLimit: 5 } : {}), // at most 5 mails a second
  });
};

const friendlyError = (err) => {
  const msg = String(err?.message || err);
  if (/Invalid login|BadCredentials|535|Username and Password not accepted/i.test(msg)) return 'Gmail did not accept this address and App Password.';
  if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|ESOCKET|ECONNECTION/i.test(msg)) return 'Could not reach the Gmail server. Check the internet connection.';
  if (/Daily user sending limit|550 5\.4\.5/i.test(msg)) return 'Gmail daily sending limit reached. Try again tomorrow.';
  if (/recipient|5\.1\.1|address/i.test(msg)) return 'The address was rejected.';
  return msg.slice(0, 200);
};

// checks a login without sending anything
const verifyLogin = async (login) => {
  if (config.dryRun) return { ok: true };
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(login.user)) return { ok: false, error: 'That is not an email address.' };
  if (login.pass.length !== 16) return { ok: false, error: 'An App Password has 16 letters. Your normal Gmail password does not work here.' };
  const t = makeTransport(login);
  try {
    await t.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  } finally {
    t.close();
  }
};

// checks the .env login once at start
const checkMail = async () => {
  if (config.dryRun) {
    serverStatus = { ready: true, error: '' };
    console.log('MAIL_DRY_RUN is on: mails are built but not sent.');
    return serverStatus;
  }
  const login = serverLogin();
  if (!login) {
    serverStatus = { ready: false, error: '' };
    console.log('No Gmail login in .env: the website will ask for one.');
    return serverStatus;
  }
  const res = await verifyLogin(login);
  serverStatus = { ready: res.ok, error: res.error || '' };
  console.log(res.ok ? `Gmail login in .env works (${login.user}).` : `Gmail login in .env failed: ${res.error}`);
  return serverStatus;
};

// {{name}} and {{email}} are replaced for each person ("Hi {{name}}," becomes "Hi," when there is no name)
const fill = (text, r) =>
  text
    .replace(/([ \t]*)\{\{\s*name\s*\}\}/gi, (_, space) => (r.name ? `${space}${r.name}` : ''))
    .replace(/\{\{\s*email\s*\}\}/gi, r.email);

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const toHtml = (text) =>
  `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1d1f">${escapeHtml(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('')}</div>`;

// sends to everyone, a few at a time, and reports progress after each mail
const sendAll = async (login, mail, recipients, onProgress) => {
  const transport = makeTransport(login, { pool: true });
  const from = { name: login.name || config.senderName, address: login.user || 'test@example.com' };
  const failed = [];
  let sent = 0;
  let next = 0;
  const worker = async () => {
    while (next < recipients.length) {
      const r = recipients[next++];
      const text = fill(mail.message, r);
      try {
        await transport.sendMail({
          from,
          to: r.name ? { name: r.name, address: r.email } : r.email,
          subject: fill(mail.subject, r),
          text,
          html: toHtml(text),
        });
        sent++;
      } catch (err) {
        failed.push({ email: r.email, error: friendlyError(err) });
      }
      onProgress({ sent, failed });
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(3, recipients.length) }, worker));
  } finally {
    transport.close();
  }
  return { sent, failed };
};

module.exports = { checkMail, verifyLogin, sendAll, cleanLogin, serverLogin, getServerStatus: () => serverStatus };
