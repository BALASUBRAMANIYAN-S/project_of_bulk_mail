# BulkMail

Send one email to many people from an Excel or CSV list. Each person gets their own mail, with their own name in it.
Simple, clean design in an Apple style.

- **Frontend:** React 19, Vite, Tailwind CSS (`Frontend/`)
- **Backend:** Node.js, Express 5, Nodemailer with Gmail, MongoDB (optional) (`Backend/`)

## How it works

1. **Connect your Gmail** on the website: your name, Gmail address and App Password. It is checked once and then **saved only in your browser**, so you are not asked again on that device. **Sign out** (avatar at the top right) removes it.
2. **Recipients:** drop an Excel (`.xlsx`, `.xls`) or CSV file, or type/paste addresses (`Arun Kumar <arun@gmail.com>` keeps the name).
   - The email and name columns are found by themselves ("Email", "Mail ID", "Name", "Student Name"…).
   - Duplicates are skipped; addresses that are not valid are shown in red with a **Remove** button.
   - Each person is shown with a round initial, name and address. Search, remove one, add another file, export.
3. **Message:** From, Subject and the message, like in the Mail app. **Name** / **Email** buttons add `{{name}}` / `{{email}}`, filled in for each person ("Hi {{name}}," becomes "Hi Arun,").
4. **Preview:** the mail as it will look in the inbox. Use ‹ › to see it for each person.
5. **Send** from the bar at the bottom. A progress circle and bar show the sending; afterwards you see what failed and can **Try again**.
6. **Sent** tab: past mails with results. **Use again** copies one into a new message.

The draft (subject, message, list) is kept in the browser if you close the page.

### About the saved Gmail login

- The App Password is stored in the browser's local storage on your device, as asked. Anyone using that browser profile could read it, so **Sign out** on shared computers.
- It is sent to the BulkMail backend with each send, used for that send only, and **never saved or logged** on the server.
- When the site is online, use **https** for both frontend and backend.
- An App Password can be removed any time at <https://myaccount.google.com/apppasswords>.

### Getting a Gmail App Password

1. Turn on 2-Step Verification for the Google account.
2. Open <https://myaccount.google.com/apppasswords>, create one (name it "BulkMail"), and copy the 16 letters.

Your normal Gmail password does not work. Gmail lets a normal account send to about **500 people a day**.

## Quick start

Needs Node.js 22.12 or newer. From the `BulkMail` folder:

```bash
npm run setup    # first time: installs Backend and Frontend packages
npm run dev      # starts both; open http://localhost:5173 (Ctrl+C stops both)
```

## Looking after the project

| Command (from the `BulkMail` folder) | What it does |
|---|---|
| `npm run dev` | Starts backend and frontend together |
| `npm run check` | Lints and builds. Run it before you commit |
| `npm run outdated` | Lists packages that have newer versions |
| `npm run update` | Installs the safe (non-major) updates, fixes security warnings, then runs the check |

**On GitHub, this happens by itself:**

- **Check** (`.github/workflows/ci.yml`): after every push and on every pull request, GitHub installs, lints, builds, starts the backend in test mode and looks for security problems. A green ✓ next to the commit means nothing is broken; a red ✗ links to what failed.
- **Dependabot** (`.github/dependabot.yml`): every Monday it opens pull requests with package updates. Small updates come together in one pull request, big ones one by one. If the Check is green, press **Merge**, then run `git pull` here.

A big (major) update can change how a package works. If its Check is red, leave it open and update it on your computer, where you can test it.

## Backend (by hand)

```bash
cd Backend
npm install
cp .env.example .env     # on Windows: copy .env.example .env
```

Fill in `Backend/.env`:

| Setting | What it is |
|---------|------------|
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Optional. Only if the server should always send from one Gmail without asking on the website |
| `SENDER_NAME` | Sender name used with that Gmail |
| `MONGODB_URI` | Optional. MongoDB Atlas address for the send history. Empty = history is kept until the server restarts |
| `CLIENT_ORIGIN` | Address of the frontend (default `http://localhost:5173`) |
| `MAIL_DRY_RUN` | `true` = test mode, nothing is sent |
| `MAX_RECIPIENTS` | Most addresses per send (default 500) |
| `ACCESS_KEY` | Optional password for the page |
| `PORT` | Default 5000 |

```bash
npm start        # or: npm run dev  (restarts on changes)
```

It prints whether MongoDB (and the optional Gmail in `.env`) worked.

## Frontend (by hand)

```bash
cd Frontend
npm install
npm run dev      # http://localhost:5173
```

If the backend is not on `http://localhost:5000`, create `Frontend/.env` with `VITE_API_URL=https://your-backend-address` (see `Frontend/.env.example`).

## API

| Method | Path | What it does |
|--------|------|--------------|
| GET | `/api/status` | Test mode, database, limits, access key needed |
| POST | `/api/gmail/verify` | Checks a Gmail login: `{ user, pass, name }` |
| POST | `/api/send` | Send one batch (at most 20): `{ subject, message, recipients: [{ email, name }], gmail: { user, pass, name } }` → `{ sent, failed }` |
| POST | `/api/campaigns` | Save a finished send in the history (MongoDB) |
| GET | `/api/campaigns` | Send history (MongoDB) |
| DELETE | `/api/campaigns/:id` | Remove one from the history |

When `ACCESS_KEY` is set, send it in the `x-access-key` header.

## Put it online (Vercel)

Frontend and backend deploy together as **one Vercel project** (`vercel.json`, Vercel Services):

- `/api/*` goes to the backend (`Backend/index.js`, Express); everything else goes to the frontend (`Frontend`, Vite).
- Both share one domain, so the page calls `/api` on its own address: no `VITE_API_URL` or `CLIENT_ORIGIN` needed.
- Mails go out in batches of 20: the page sends one batch, waits for the answer, then sends the next. Each request ends in a few seconds, which fits Vercel's short-lived functions.
- Sent history is saved in MongoDB when `MONGODB_URI` is set, otherwise in each visitor's browser.

In Vercel, import the GitHub repository with Root Directory `./` and Application Preset **Services**. Environment variables (all optional): `ACCESS_KEY` (recommended, so strangers cannot use your site), `MONGODB_URI`, `MAX_RECIPIENTS`, `GMAIL_USER` / `GMAIL_APP_PASSWORD`.

The backend can also run on its own (Render, Railway): start command `npm start`, set `CLIENT_ORIGIN` to the frontend's address, and build the frontend with `VITE_API_URL` set to the backend's address.

## Project structure

```
Backend/
  index.js             starts the server
  src/config.js        reads .env
  src/app.js           API routes, checks, access key
  src/mailer.js        checks Gmail logins, fills {{name}}, sends a few at a time
  src/store.js         send history (MongoDB or memory)
Frontend/src/
  App.jsx              page, top bar, send bar, progress
  components/          ConnectGmail, Recipients, Compose (+ Preview), SendPanel, History, ui (icons, avatar)
  lib/gmail.js         the Gmail login saved in the browser
  lib/api.js           calls to the backend
  lib/recipients.js    reading Excel/CSV/pasted addresses
```
