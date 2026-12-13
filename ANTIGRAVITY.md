# Antigravity — Wordhaven

## Project
Wordhaven is a full-stack English dictionary and personal vocabulary notebook.

## Stack
- Frontend: React 18, Vite, JavaScript and JSX
- Backend: Node.js, Express and JavaScript
- Database: MongoDB with Mongoose
- Definitions: Free Dictionary API (`dictionaryapi.dev`)

## Run locally
1. Install Node.js 18+ and MongoDB (or use a MongoDB Atlas URI).
2. Copy `.env.example` to `.env` and set `MONGODB_URI`.
3. Run `npm install` and `npm --prefix client install`.
4. Run `npm run dev` and open `http://localhost:5173`.

The API listens on port 5000 by default; Vite proxies `/api` requests to it.

## API
- `GET /api/health` — service and database status
- `GET /api/words/:word` — look up a word and record it
- `GET /api/recent` — latest lookups
- `GET /api/saved` — saved vocabulary
- `PUT /api/saved/:word` — toggle a saved word

## Conventions
- Keep all application code in JavaScript and JSX; do not introduce TypeScript.
- Keep API calls same-origin under `/api` in the browser.
- Word lookup records and saved vocabulary are stored in MongoDB.
- Keep secrets in `.env`; never commit credentials.
