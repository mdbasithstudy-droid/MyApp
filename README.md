# Zenith — Personal Life, Discipline & Money Tracker

A full-stack personal management app that combines a daily routine / discipline tracker
with an optional attendance system and a monthly money tracker — all in one place.

> Manage your time. Build discipline. Understand your spending. Improve yourself.

---

## Features

**Discipline**
- Splash screen with authentication (register / login / logout)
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
| Database | SQLite via Node's built-in `node:sqlite` (persistent file DB, no native build) |

> **Note on Firebase:** the brief preferred Firebase. This build uses a persistent
> server-side SQLite database instead so it runs end-to-end out of the box with no external
> account or credentials. The API layer is cleanly separated, so swapping the storage layer
> for Firestore later only touches `server/src/routes` and `server/src/services`.

---

## Project structure

```
MyApp/
├── server/
│   └── src/
│       ├── index.js              # Express app, static client hosting, error handler
│       ├── db.js                 # SQLite schema + connection
│       ├── middleware/auth.js    # JWT verification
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

`server/data/tracker.db` is created automatically on first run (git-ignored).

---

## Getting started

Requirements: **Node.js 22+** (uses the built-in `node:sqlite` module; tested on Node 24).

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

Copy `server/.env.example` if you want to customise. The server reads:

| Variable     | Default                    | Purpose |
|--------------|----------------------------|---------|
| `PORT`       | `4000`                     | HTTP port |
| `JWT_SECRET` | dev fallback (set in prod) | Token signing secret |
| `DB_PATH`    | `server/data/tracker.db`   | SQLite file location |

> In production always set a strong `JWT_SECRET`.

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
- JWT bearer tokens (30-day expiry).
- Every data route is scoped by the authenticated `userId`; ownership is enforced in SQL.
- Error middleware returns friendly messages and never leaks database internals.
