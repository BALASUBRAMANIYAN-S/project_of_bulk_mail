const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const config = require('./config');
const store = require('./store');
const mailer = require('./mailer');

const app = express();

// on Vercel the real visitor address comes from Vercel's proxy; needed for the per-visitor limits
if (process.env.VERCEL) app.set('trust proxy', true);

app.use(
  cors({
    origin: (origin, done) => done(null, !origin || config.clientOrigins.includes(origin) || config.clientOrigins.includes('*')),
  }),
);
app.use(express.json({ limit: '1mb' }));

/* ---------- helpers ---------- */

const EMAIL_RE = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i;

const sameKey = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// when ACCESS_KEY is set, only people who know it can send or read the history
const requireKey = (req, res, next) => {
  if (!config.accessKey || sameKey(req.get('x-access-key') || '', config.accessKey)) return next();
  res.status(401).json({ error: 'Wrong or missing access key.' });
};

// a small limit per visitor so the server can't be used to hammer Gmail
const limiter = (perMinute) => {
  const seen = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const list = (seen.get(req.ip) || []).filter((t) => now - t < 60_000);
    if (list.length >= perMinute) return res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' });
    list.push(now);
    seen.set(req.ip, list);
    next();
  };
};
const verifyLimit = limiter(5);
const batchLimit = limiter(40); // 40 batches of 20 = 800 mails a minute at most

// the page sends the list in small batches, so each request ends quickly
// (this is what lets the backend run as a short serverless function, e.g. on Vercel)
const BATCH_SIZE = 20;

const cleanRecipients = (list) => {
  const seen = new Set();
  const good = [];
  const bad = [];
  for (const item of Array.isArray(list) ? list : []) {
    const email = String(typeof item === 'string' ? item : item?.email || '').trim();
    const name = typeof item === 'object' && item ? String(item.name || '').trim().slice(0, 100) : '';
    if (!EMAIL_RE.test(email) || email.length > 254) {
      if (email) bad.push(email);
      continue;
    }
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    good.push({ email, name });
  }
  return { good, bad };
};

const checkMail = (body) => {
  const subject = String(body?.subject || '').trim();
  const message = String(body?.message || '').trim();
  if (!subject) return { error: 'Write a subject.' };
  if (subject.length > 200) return { error: 'The subject is too long (200 letters at most).' };
  if (!message) return { error: 'Write a message.' };
  if (message.length > 20000) return { error: 'The message is too long (20,000 letters at most).' };
  return { subject, message };
};

/* ---------- routes ---------- */

app.get('/', (req, res) => res.json({ app: 'BulkMail API', status: '/api/status' }));

app.get('/api/status', (req, res) => {
  const server = mailer.getServerStatus();
  res.json({
    ok: true,
    dryRun: config.dryRun,
    serverGmail: server.ready && !config.dryRun ? config.gmailUser : '', // a login set in .env, so the page need not ask
    database: store.dbReady(),
    maxRecipients: config.maxRecipients,
    batchSize: BATCH_SIZE,
    keyRequired: Boolean(config.accessKey),
  });
});

app.post('/api/check-key', requireKey, (req, res) => res.json({ ok: true }));

// checks a Gmail login from the website before it is saved in the browser
app.post('/api/gmail/verify', requireKey, verifyLimit, async (req, res) => {
  const login = mailer.cleanLogin(req.body);
  if (!login) return res.status(400).json({ error: 'Enter the Gmail address and the App Password.' });
  const result = await mailer.verifyLogin(login);
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json({ ok: true, user: login.user, dryRun: config.dryRun });
});

// sends one batch and answers when it is done: { sent, failed: [{ email, error }] }
app.post('/api/send', requireKey, batchLimit, async (req, res) => {
  const mail = checkMail(req.body);
  if (mail.error) return res.status(400).json({ error: mail.error });
  const { good } = cleanRecipients(req.body?.recipients);
  if (!good.length) return res.status(400).json({ error: 'Add at least one valid email address.' });
  if (good.length > BATCH_SIZE) return res.status(400).json({ error: `Send at most ${BATCH_SIZE} addresses per request.` });

  // the login from the website wins; otherwise the one in .env
  let login = mailer.cleanLogin(req.body?.gmail);
  if (!login && mailer.getServerStatus().ready) login = mailer.serverLogin();
  if (!login && config.dryRun) login = { user: 'test@example.com', pass: '', name: 'BulkMail' };
  if (!login) return res.status(400).json({ error: 'Connect a Gmail account first.' });

  try {
    res.json(await mailer.sendAll(login, mail, good, () => {}));
  } catch (err) {
    console.error('Batch stopped:', err.message);
    res.status(502).json({ error: 'Sending stopped. Try again.' });
  }
});

// saves a finished send in the history (MongoDB, or memory when there is none)
app.post('/api/campaigns', requireKey, async (req, res) => {
  const mail = checkMail(req.body);
  if (mail.error) return res.status(400).json({ error: mail.error });
  const num = (v) => Math.max(0, Math.min(100000, Number(v) || 0));
  const failed = (Array.isArray(req.body?.failed) ? req.body.failed : []).slice(0, 2000).map((f) => ({ email: String(f?.email || '').slice(0, 254), error: String(f?.error || '').slice(0, 200) }));
  const campaign = await store.saveCampaign({
    ...mail,
    sender: String(req.body?.sender || '').slice(0, 254),
    status: req.body?.status === 'failed' ? 'failed' : 'done',
    dryRun: config.dryRun,
    total: num(req.body?.total),
    sent: num(req.body?.sent),
    failed,
    finishedAt: new Date(),
  });
  console.log(`Send saved: ${campaign.sent} sent, ${campaign.failed.length} failed${config.dryRun ? ' (dry run)' : ''}.`);
  res.status(201).json(campaign);
});

app.get('/api/campaigns', requireKey, async (req, res) => {
  res.json(await store.listCampaigns());
});

app.delete('/api/campaigns/:id', requireKey, async (req, res) => {
  const ok = await store.deleteCampaign(req.params.id).catch(() => false);
  if (!ok) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
});

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// bad JSON and other errors come back as a short message instead of a crash page
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Too much data in one send.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request was not valid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

module.exports = app;
