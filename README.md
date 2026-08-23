# Employee Management System (EMS)

Web app for employee records, attendance, leave, payroll, and internal chat.  
**Stack:** React (Vite) + Node.js (Express) + MySQL.

For folder layout and roles, see **[PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md)**.

---

## Quick start

### 1. Database

```bash
mysql -u root -p < server/database/schema.sql
```

Creates database `employee_management` and all tables (existing data is wiped).

### 2. Backend

```bash
cd server
copy .env.example .env    # Windows — set DB_USER, DB_PASSWORD, JWT_SECRET
npm install
npm start
```

API default: `http://localhost:8000`

### 3. Frontend

```bash
cd admin
npm install
npm run dev
```

UI default: `http://localhost:5173`

---

## Project layout

| Path | Purpose |
|------|---------|
| `admin/` | React admin & employee portal |
| `server/` | API, payroll engine, chat, uploads |
| `server/database/schema.sql` | **Only** database setup file |
| `docs/` | Thesis / project Word documents |
| `PROJECT_STRUCTURE.md` | Detailed structure & roles |

---

## Main features

- Role-based login (Admin, HR Manager, Payroll Officer, Employee)
- Employee onboarding workflow
- Attendance (manual + face clock-in for attendance-based staff)
- Monthly attendance submit → HR approve (fixed-salary staff listed, no edit)
- Payroll: officer calculates → admin approves → lock month
- Payroll business rules: officer submits → admin approves
- Leave requests with documents
- Bonuses, payslips, chat, maintenance mode

---

## Environment (`server/.env`)

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=employee_management
JWT_SECRET=your-long-random-secret-at-least-32-chars
PORT=8000
NODE_ENV=development
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
COOKIE_SECURE=false
```

## Security (built-in)

- JWT in **httpOnly** cookie (not `localStorage`)
- Login / password-reset **rate limiting**
- **Helmet** security headers
- Restricted **CORS** (configure `CORS_ORIGINS`)
- **Protected routes** on the frontend (`/dashbord`, portals, etc.)
- Upload folders require authentication
- Plaintext password login removed (bcrypt only)

Run the UI through Vite (`npm run dev`) so `/api` is proxied and cookies work.

---

## Optional scripts

```bash
cd server
node scripts/test-chat-privacy.js   # Manual chat privacy check
```

---

## Build for production

```bash
cd admin && npm run build    # output: admin/dist/
cd server && npm start       # serve API; point frontend proxy to API URL
```

---

## Documents

Thesis and report files are in **`docs/`** (not required to run the app).
