# College Complaint Management System

A college support chat that uses OpenAI to classify campus complaints, store tickets in MySQL, and provide administrators with a searchable dashboard. The English-to-Marathi translator remains available from the student chat sidebar.

## Requirements

- Node.js 22 or newer
- npm
- An OpenAI API key
- A MySQL database (Amazon RDS or local)

## Setup

From the project root, install the workspace dependencies:

```powershell
npm install
```

The backend reads configuration from the project-root `.env`. Create it from the root example:

```powershell
Copy-Item .env.example .env
```

Set the OpenAI and database values in `.env`, and choose a non-default admin password:

```text
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4.1-mini
PORT=3001
DB_HOST=your-rds-hostname
DB_USER=your-database-user
DB_PASSWORD=your-database-password
DB_NAME=your-database-name
DB_PORT=3306
ADMIN_PASSWORD=choose-a-strong-password
```

On startup, the backend creates the `complaints` table if needed. Never commit `.env` or paste API keys into frontend code. `.env` files are excluded from source control.

## Run locally

Start the backend in one terminal:

```powershell
npm run dev:backend
```

Start the Vite frontend in another terminal:

```powershell
npm run dev:frontend
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Vite proxies `/api` requests to the backend at `http://localhost:3001`.

## Build and test

```powershell
npm run build
npm run test --workspace backend
```

Backend tests exercise complaint creation, non-complaint handling, admin authentication and updates, and translation validation without calling OpenAI or MySQL.

## Student complaint chat

Open `/` to describe a campus issue. The assistant classifies complaints, assigns a ticket ID and department, and confirms the details. General questions are answered without creating a ticket. The optional name field defaults to Anonymous.

## Admin dashboard

Open `/admin` and sign in using `ADMIN_PASSWORD` (the development fallback is `admin123`; set a strong password in production). Admin API requests use the `x-admin-password` header.

- `GET /api/admin/complaints` supports `department`, `status`, `priority`, and `search` filters.
- `GET /api/admin/stats` returns totals and department counts.
- `PATCH /api/admin/complaints/:id` updates status and/or department.
- `DELETE /api/admin/complaints/:id` deletes a spam or duplicate record.

## Other APIs

`POST /api/chat` accepts `{ "message": "...", "studentName": "..." }` and returns `{ "reply": "...", "complaint": ... }`. Non-complaints return `complaint: null`. `POST /api/translate` remains available for the translator view.

The existing standalone example remains available:

```powershell
node --env-file=.env basic01.ts
```

## English-to-Marathi translator

Select **English → Marathi** in the sidebar, enter English text, and choose **Translate to Marathi**. The app sends the text to `POST /api/translate`; the backend asks the configured OpenAI model for a Marathi translation and returns it to the browser. The translator validates input, shows errors, and supports copying and clearing the result.
