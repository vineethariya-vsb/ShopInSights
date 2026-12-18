# ShopInsights

Data-cleaning service portal, split into a **frontend** (static HTML/CSS/JS) and a **backend** (Node.js + Express + MySQL).

```
shopinsights/
├── frontend/              static site – host anywhere (or open with any static server)
│   ├── index.html
│   ├── css/styles.css
│   ├── js/                config · api · ui · chatbot · admin · company · app
│   └── assets/            put vineeth.jpg here
└── backend/
    ├── database/          schema.sql + init.js (creates tables and the first admin)
    ├── src/               server.js, routes/, middleware/, config/
    ├── uploads/           original/ (company uploads) and cleaned/ (admin deliveries)
    └── .env.example
```

## Run it

1. **Backend**
   ```bash
   cd backend
   npm install
   cp .env.example .env        # then edit: DB_PASSWORD, JWT_SECRET, ADMIN_EMAIL/PASSWORD
   npm run db:init             # creates the database, tables and the admin account
   npm start                   # API on http://localhost:5000
   ```
2. **Frontend** – serve the folder with any static server, e.g.
   ```bash
   cd frontend && npx serve -l 3000
   ```
   If the API is not at `http://localhost:5000/api`, change it in `frontend/js/config.js`,
   and set `CORS_ORIGIN` in the backend `.env` to the frontend's URL.

Log in as admin with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env`
(the old hard-coded `admin123` login is gone). Companies can self-register, or you can add them
from **Admin → Companies**.

## What's new

| Request | Where |
|---|---|
| Admin portal to send files back to companies | **Admin → Manage Files → ⬆ Deliver cleaned** (re-upload + notes). The file turns *completed* and the company sees **⬇ Cleaned file** in My Files. |
| File exports in both portals | **Export CSV / Export Excel** buttons on Files, Requirements, Reviews (and Companies for admin). Companies only ever export their own data. |
| AI chatbot about data analysis | Floating 🤖 button after login. Set `ANTHROPIC_API_KEY` in `.env` to use Claude; without a key a built-in data-analysis knowledge base answers. |
| Separate frontend / backend with SQL | MySQL tables in `backend/database/schema.sql`. |

## Database

Tables: `companies`, `users`, `files`, `cleaned_files`, `requirements`, `reviews`.
To merge with an existing database, run `schema.sql` against it (it uses `CREATE TABLE IF NOT EXISTS`)
and set `DB_NAME` accordingly. Note `schema.sql` / `init.js` use the database name `shopinsights`.

## API summary

`POST /api/auth/login|register` · `GET /api/files` · `POST /api/files` (company upload) ·
`POST /api/files/:id/deliver` (admin) · `GET /api/files/:id/download|cleaned` ·
`GET /api/export/:files|companies|requirements|reviews?format=csv|xlsx` ·
`GET /api/stats` · `/api/companies` (admin) · `/api/requirements` · `/api/reviews` · `POST /api/chat`

## Before going live

- Use a long random `JWT_SECRET` and a strong admin password; serve over HTTPS.
- Add rate limiting on `/api/auth/login` (e.g. `express-rate-limit`).
- Uploaded files are stored on the server disk (`backend/uploads`) — back them up.
