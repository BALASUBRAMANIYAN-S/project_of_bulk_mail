const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const config = require('./config');
const store = require('./store');
const mailer = require('./mailer');

const app = express();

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

// a very small limit so the endpoint can't be used to hammer Gmail
const recentSends = new Map();
const sendLimit = (req, res, next) => {
  const now = Date.now();
  const list = (recentSends.get(req.ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= 5) return res.status(429).json({ error: 'Too many sends. Wait a minute and try again.' });
  list.push(now);
  recentSends.set(req.ip, list);
  next();
};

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

/* ---------- live progress of running sends ---------- */

const jobs = new Map(); // id -> { status, total, sent, failed }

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
    keyRequired: Boolean(config.accessKey),
  });
});

app.post('/api/check-key', requireKey, (req, res) => res.json({ ok: true }));

// checks a Gmail login from the website before it is saved in the browser
app.post('/api/gmail/verify', requireKey, sendLimit, async (req, res) => {
  const login = mailer.cleanLogin(req.body);
  if (!login) return res.status(400).json({ error: 'Enter the Gmail address and the App Password.' });
  const result = await mailer.verifyLogin(login);
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json({ ok: true, user: login.user, dryRun: config.dryRun });
});

app.post('/api/campaigns', requireKey, sendLimit, async (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();
  const { good, bad } = cleanRecipients(req.body?.recipients);

  if (!subject) return res.status(400).json({ error: 'Write a subject.' });
  if (subject.length > 200) return res.status(400).json({ error: 'The subject is too long (200 letters at most).' });
  if (!message) return res.status(400).json({ error: 'Write a message.' });
  if (message.length > 20000) return res.status(400).json({ error: 'The message is too long (20,000 letters at most).' });
  if (!good.length) return res.status(400).json({ error: 'Add at least one valid email address.' });
  if (good.length > config.maxRecipients) return res.status(400).json({ error: `Too many addresses: ${good.length}. The limit is ${config.maxRecipients} per send.` });

  // the login from the website wins; otherwise the one in .env
  let login = mailer.cleanLogin(req.body?.gmail);
  if (!login && mailer.getServerStatus().ready) login = mailer.serverLogin();
  if (!login && config.dryRun) login = { user: 'test@example.com', pass: '', name: 'BulkMail' };
  if (!login) return res.status(400).json({ error: 'Connect a Gmail account first.' });
  if (!config.dryRun && req.body?.gmail) {
    const check = await mailer.verifyLogin(login);
    if (!check.ok) return res.status(400).json({ error: check.error });
  }

  const campaign = await store.saveCampaign({ subject, message, sender: login.user, status: 'sending', dryRun: config.dryRun, total: good.length, sent: 0, failed: [] });
  const job = { id: campaign.id, status: 'sending', total: good.length, sent: 0, failed: [], skipped: bad };
  jobs.set(job.id, job);
  res.status(202).json(job);

  // keep sending after the reply; the page asks for progress
  try {
    const result = await mailer.sendAll(login, { subject, message }, good, ({ sent, failed }) => {
      job.sent = sent;
      job.failed = failed;
    });
    Object.assign(job, result, { status: result.sent === 0 ? 'failed' : 'done' });
  } catch (err) {
    console.error('Send stopped:', err.message);
    job.status = 'failed';
  }
  await store.updateCampaign(job.id, { status: job.status, sent: job.sent, failed: job.failed, finishedAt: new Date() });
  console.log(`Campaign ${job.id}: ${job.sent} sent, ${job.failed.length} failed${config.dryRun ? ' (dry run)' : ''}.`);
  setTimeout(() => jobs.delete(job.id), 30 * 60_000); // forget progress after 30 minutes
});

app.get('/api/campaigns/:id/progress', requireKey, (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'This send is not running any more. See the history.' });
  res.json(job);
});

app.get('/api/campaigns', requireKey, async (req, res) => {
  res.json(await store.listCampaigns());
});

app.delete('/api/campaigns/:id', requireKey, async (req, res) => {
  if (jobs.get(req.params.id)?.status === 'sending') return res.status(409).json({ error: 'Wait until this send has finished.' });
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
