# Project structure

Employee Management System (EMS) — React admin portal + Node.js API + MySQL.

```
Employee_Mangment/
├── admin/                         # React + Vite frontend
│   ├── public/models/             # face-api weights (browser clock-in)
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.js          # Re-exports (backward compatible)
│   │   │   ├── index.js           # Barrel export
│   │   │   ├── config.js          # Base URL, maintenance helpers
│   │   │   ├── http.js            # Auth headers
│   │   │   ├── employees.js
│   │   │   ├── attendance.js
│   │   │   ├── payroll.js
│   │   │   ├── leave.js           # (in payroll/ess — see modules)
│   │   │   ├── admin.js
│   │   │   ├── workflow.js
│   │   │   ├── ess.js
│   │   │   ├── notifications.js
│   │   │   └── chat.js
│   │   ├── constants/             # routes.js, roles, …
│   │   ├── hooks/                 # useSession, …
│   │   ├── Component/
│   │   │   ├── Dashboard/         # Admin / HR / Payroll shell
│   │   │   ├── EmployeePortal/
│   │   │   └── shared/
│   │   └── utils/
│   └── package.json
│
├── server/
│   ├── server.js                  # Entry: HTTP server + Socket.IO (~50 lines)
│   ├── app/createApp.js           # Express app wiring
│   ├── config/index.js            # Env / JWT / DB config
│   ├── routes/
│   │   ├── index.js               # Mount routes + dependency injection
│   │   ├── mediaRoutes.js         # Avatar image endpoints
│   │   └── registerRoutes.js      # HTTP route handlers
│   ├── database/
│   │   ├── schema.sql             # Full reset (fresh install)
│   │   ├── migrate.js             # Legacy patches + numbered migrations
│   │   └── migrations/            # Additive .sql files (run once)
│   ├── modules/
│   │   ├── middleware/            # auth, uploads, guards
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── models/
│   │   └── core/                  # dbTables.js, avatarHelpers, logger, …
│   ├── scripts/                   # backup-database.js, restore-database.js
│   ├── backups/                   # SQL dumps (gitignored)
│   └── uploads/
│
├── docs/
│   ├── CODE_CONVENTIONS.md
│   └── DATA_OPERATIONS.md       # Avatars, logging, backups, uploads
└── README.md
```

## Roles

| Role | Main areas |
|------|------------|
| **ADMIN** | Accounts, payroll approval, payroll rules approval, settings |
| **HR_MANAGER** | Employees, attendance workflow, leave |
| **PAYROLL_OFFICER** | Payroll workflow, rules (submit), bonuses |
| **EMPLOYEE** | Self-service portal, clock-in, leave |

## Database

- **Fresh install:** `server/database/schema.sql` (drops and recreates all tables).
- **Existing DB:** start the server — `migrate.js` applies legacy column patches and any new files in `server/database/migrations/`.

```bash
mysql -u root -p < server/database/schema.sql
```

## Run locally

```bash
# Terminal 1 — API (default port 8000)
cd server
copy .env.example .env
npm install
npm start

# Terminal 2 — UI
cd admin
npm install
npm run dev
```

## Data & operations

See [docs/DATA_OPERATIONS.md](docs/DATA_OPERATIONS.md) for avatars (`avatarUrl` + `GET /api/employees/:id/avatar`), JSON logging, DB backup/restore (`npm run db:backup` in `server/`), and upload folders.

## Scalability & performance

See [docs/SCALABILITY_PERFORMANCE.md](docs/SCALABILITY_PERFORMANCE.md) for DB indexes, optional API pagination, gzip, pool tuning, and Socket.IO scaling notes.

## Adding API routes

1. Add handler in `server/routes/registerRoutes.js` (or split into a new file under `routes/` and require it from `routes/index.js`).
2. Pass new dependencies through the `deps` object in `routes/index.js` if needed.

## Adding frontend API calls

Prefer a domain file under `admin/src/api/` (e.g. `payroll.js`). Export from `admin/src/api/index.js`. Existing imports from `api/client` keep working.
