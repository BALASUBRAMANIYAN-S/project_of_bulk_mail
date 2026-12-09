// Reads settings from .env (Node 20.12+ can load it without extra packages).
try {
  process.loadEnvFile();
} catch {
  // no .env file: use the real environment (for example on Render or Railway)
}

const env = process.env;
const flag = (v) => /^(1|true|yes)$/i.test(String(v || '').trim());

const config = {
  port: Number(env.PORT) || 5000,
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  mongoUri: (env.MONGODB_URI || '').trim(),
  gmailUser: (env.GMAIL_USER || '').trim(),
  gmailPass: (env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''), // Google shows it in groups of 4
  senderName: (env.SENDER_NAME || 'BulkMail').trim(),
  dryRun: flag(env.MAIL_DRY_RUN),
  maxRecipients: Math.max(1, Math.min(2000, Number(env.MAX_RECIPIENTS) || 500)),
  accessKey: (env.ACCESS_KEY || '').trim(),
};

module.exports = config;
