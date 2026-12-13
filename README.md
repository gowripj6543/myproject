# Wordhaven

Wordhaven is a full-stack English dictionary and personal vocabulary notebook built with React 18, Vite, Express, and MongoDB.

## Features

- **Word lookup**: Fetches phonetics, audio pronunciation, origins, definitions, usage examples, synonyms, and antonyms from the Free Dictionary API (`dictionaryapi.dev`).
- **Lookup history**: Records every lookup in MongoDB with lookup counts and timestamps, surfaced in the **Recent** tab.
- **Personal vocabulary notebook**: Bookmark words to your **Saved** list, filter by word or note, sort by recent or A–Z, and attach personal notes (`PATCH /api/saved/:word/note`).
- **Live health status**: Reports API and MongoDB connection status via `/api/health`.

## Tech Stack

- **Frontend**: React 18, Vite, JavaScript & JSX (`client/`)
- **Backend**: Node.js, Express, JavaScript (`server/`)
- **Database**: MongoDB with Mongoose
- **Definitions**: Free Dictionary API (`https://api.dictionaryapi.dev`)

## Prerequisites

- **Node.js 18+**
- **MongoDB** (local installation, Docker container, or MongoDB Atlas URI)

## Getting Started

1. **Configure environment variables**

   Copy `.env.example` to `.env` and set `MONGODB_URI`:

   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/wordhaven
   ```

   > If you don't have a local MongoDB server running, start only the database service with Docker Compose:
   > `docker compose up -d mongo`
   >
   > Or run the full containerized stack (Express + built React client + MongoDB) on `http://localhost:5000`:
   > `docker compose up --build`

2. **Install dependencies**

   ```bash
   npm install
   npm --prefix client install
   ```

   *(On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.)*

3. **Run the development servers**

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173`. The Express API listens on port `5000` by default, and Vite proxies `/api` requests to it.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run both Express API (`--watch`) and Vite dev server concurrently |
| `npm run dev:server` | Run only the Express API server |
| `npm run dev:client` | Run only the Vite React frontend |
| `npm run build` | Build the frontend production bundle to `client/dist/` |
| `npm start` | Start the Express API server (`NODE_ENV=production` also serves `client/dist/`) |
| `npm test` | Run backend unit/route tests with `node --test` |

## API Endpoints

- `GET /api/health` — Service and MongoDB connection status
- `GET /api/words/:word` — Look up a word and record/increment its lookup in MongoDB
- `GET /api/recent` — Latest lookups (`?limit=20`, up to `50`)
- `GET /api/saved` — Saved vocabulary (`?q=` search filter, `?sort=recent|alpha`)
- `PUT /api/saved/:word` — Toggle whether a word is saved
- `PATCH /api/saved/:word/note` — Update the personal note (`{ "note": "..." }`) on a recorded word

## Project Structure

```text
.
├── ANTIGRAVITY.md
├── Dockerfile
├── README.md
├── compose.yml
├── .dockerignore
├── .env.example
├── package.json
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── api/wordhavenApi.js
│       ├── components/
│       │   ├── Header.jsx
│       │   ├── SearchBar.jsx
│       │   ├── SidebarPanel.jsx
│       │   └── WordEntry.jsx
│       └── styles/index.css
└── server/
    ├── src/
    │   ├── index.js
    │   ├── app.js
    │   ├── config/
    │   │   ├── db.js
    │   │   └── env.js
    │   ├── models/Word.js
    │   ├── routes/api.js
    │   └── services/dictionaryService.js
    └── test/api.test.js
```
