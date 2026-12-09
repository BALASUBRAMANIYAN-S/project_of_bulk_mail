const config = require('./src/config');
const app = require('./src/app');
const store = require('./src/store');
const mailer = require('./src/mailer');

app.listen(config.port, () => {
  console.log(`BulkMail API running on http://localhost:${config.port}`);
});

// these run in the background; the API already answers while they finish
store.connect();
mailer.checkMail();
