# Moneypline — Personal Life, Discipline & Money Tracker

A full-stack personal management app that combines a daily routine / discipline tracker
with an optional attendance system and a monthly money tracker — all in one place.

> Manage your time. Build discipline. Understand your spending. Improve yourself.

---

## Features

**Discipline**
- Splash screen with authentication (register / login / logout)
- Email OTP verification during registration (6-digit code, 5-minute expiry)
- Daily dashboard with a large circular discipline score
- Monthly calendar with colour **and icon** indicators for each day (accessible)
- Select any date to view / check off its activities
- Add, edit and delete activities
- Recurring activities: none, daily, weekdays, weekends, custom days
- One-time activities for a single date
- Delete a single occurrence **or** the entire recurring activity
- Per-occurrence completion tracking (independent for every date)
- Daily score (completed / scheduled), with zero-activity handling
- Motivational, never-negative messaging
- Reminders (at time / 5 / 10 / 15 / 30 min / custom) with browser notifications + in-app fallback
- Optional attendance activities with Present / Absent tracking and percentages
- Statistics: daily, weekly and monthly, bar chart, heatmap, weekly breakdown, attendance
- Monthly discipline score calculated from raw totals (not an average of percentages)
- Combined monthly report (discipline + attendance + money)

**Money**
- Per-month starting balance
- Category cards (4 defaults, up to 6 total, rename / add / delete)
- Add / edit / delete expenses with history per category
- Live totals: starting, spent, remaining, savings, savings rate
- Interactive donut chart with amount + percentage legend
- Spending insights: highest category, largest expense, average daily spend,
  spending days, highest / lowest spending day
- Monthly money report
- Expenses are scoped strictly to their month

**App-wide**
- Responsive: mobile bottom nav + FAB, tablet two-column, desktop sidebar
- Light / dark / system theme (persisted locally and server-side)
- Profile, currency, default reminder, notification, password, export data, delete account
- Input validation, loading states, empty states, confirmation dialogs, friendly errors
- Server-side ownership checks on every record (users only see their own data)

---

## Tech stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 18 + TypeScript + Vite, React Router, Recharts, Lucide icons |
| Backend  | Node.js + Express, JWT auth, bcrypt password hashing |
| Database | Firebase Cloud Firestore via the Firebase Admin SDK (server-side) |

> **Note on Firestore:** all persistent data lives in Cloud Firestore under
> `users/{uid}` subcollections. The backend talks to Firestore with the Admin SDK
> (verifying JWT + ownership on every request); the browser never touches Firestore
> directly. This works on Vercel's serverless runtime with no local filesystem. The
> Spark (free) plan is sufficient — no Cloud Functions or Storage are used.

---

## Project structure

```
MyApp/
├── server/
│   └── src/
│       ├── index.js              # Express app, static client hosting, error handler
│       ├── firebase.js           # Firebase Admin SDK init (env-var credentials)
│       ├── store.js              # Firestore collection refs + shared helpers
│       ├── otp.js                # OTP generation + HMAC hashing
│       ├── email.js              # OTP email delivery (Resend / SMTP)
│       ├── middleware/auth.js    # JWT verification + user lookup
│       ├── lib/                  # date + recurrence + http helpers
│       ├── services/             # occurrences, stats, finance business logic
│       └── routes/               # auth, activities, occurrences, categories,
│                                 #   expenses, finance, stats, settings
└── client/
    └── src/
        ├── api/client.ts         # typed API wrapper
        ├── context/              # Auth, Theme, Toast providers
        ├── hooks/useDayData.ts   # day data + optimistic updates
        ├── lib/date.ts           # date/currency formatting
        ├── components/           # ui kit, layout, activity & money components
        ├── pages/                # Splash, Login, Register, Home, Calendar,
        │                         #   Money, Statistics, Settings
        └── styles/global.css     # design system (light + dark, responsive)
```

Firestore collections: `users/{uid}` plus subcollections `settings`, `activities`,
`occurrences`, `categories`, `expenses`, `monthlyFinance` and `meta`, plus the
top-level `otpVerifications` collection for pending sign-ups. See `firestore.rules`.

---

## Getting started

Requirements: **Node.js 20+** and a Firebase project with Cloud Firestore enabled.

```bash
# 1. install dependencies
npm install
npm run install:all

# 2. run in development (API on :4000, Vite on :5173 with /api proxy)
npm run dev
# open http://localhost:5173
```

### Production-style run (single server)

```bash
npm run build          # builds the client into client/dist
npm start              # serves API + built client on http://localhost:4000
```

### Environment

Copy `server/.env.example` to `server/.env` and fill it in — the server loads
`server/.env` automatically on startup (no extra tooling needed). The server reads:

| Variable                  | Purpose |
|---------------------------|---------|
| `PORT`                    | HTTP port (local dev) |
| `JWT_SECRET`              | Token signing secret — set a strong value in production |
| `FIREBASE_SERVICE_ACCOUNT`| Full service-account JSON (recommended, single var) |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Alternative to the JSON blob |
| `FIRESTORE_EMULATOR_HOST` | Optional, for local emulator testing without credentials |
| `RESEND_API_KEY` + `EMAIL_FROM` | Resend email API for OTP delivery (free: 3,000/mo, 100/day) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Alternative SMTP provider for OTP delivery (e.g. Gmail app password) |
| `OTP_SECRET` | Optional key for hashing OTPs (defaults to `JWT_SECRET`) |

> The Firebase **web** config (apiKey/appId) is not needed by the backend; the Admin
> service-account credentials are private and must never be exposed to the client.
> In production `JWT_SECRET` is required (no insecure fallback is used). Registration
> OTP emails require either `RESEND_API_KEY` or `SMTP_*`; if neither is set the API
> reports the missing configuration instead of pretending the email was sent.

---

## Core calculation rules

- **Daily discipline** = completed scheduled activities / total scheduled activities × 100
  (only activities scheduled for that date count; zero scheduled → "No activities scheduled",
  not 0%).
- **Monthly discipline** = Σ completed / Σ scheduled across the month × 100.
- **Attendance** = present / (present + absent) × 100.
- **Savings** = starting balance − total spent; **savings rate** = savings / starting × 100.

---

## Reminder notes

Reminders are scheduled client-side while the app is open. Enabling notifications in
Settings requests browser permission; if permission is not granted, reminders appear as
in-app toasts. True background/push reminders would require a service worker + push
service, which is a natural next step.

---

## Security

- Passwords hashed with bcrypt.
- JWT bearer tokens (30-day expiry); `JWT_SECRET` is mandatory in production.
- Registration email OTP: 6-digit code, HMAC-hashed at rest, 5-minute expiry, max 5 attempts, limited resends, single-use (transactional consume).
- Rate limiting on auth endpoints; OTP hashes and password hashes are never returned in API responses.
- Every data route is scoped by the authenticated `userId`; ownership is enforced in the backend. Firestore Security Rules deny all direct client access (`firestore.rules`).
- Error middleware returns friendly messages and never leaks database internals.
