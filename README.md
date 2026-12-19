# Wordhaven

Wordhaven is a full-stack English dictionary and personal vocabulary notebook built with React 18, Vite, Express, and MongoDB, containerised with separate frontend and backend Dockerfiles and automated for CI/CD deployment to AWS EC2 via GitHub Actions.

## Overview & Key Features

- **Word lookup**: Fetches phonetics, audio pronunciation, origins, definitions, usage examples, synonyms, and antonyms from the Free Dictionary API (`dictionaryapi.dev`).
- **Lookup history**: Records every lookup in MongoDB with lookup counts and timestamps, surfaced in the **Recent** tab.
- **Personal vocabulary notebook**: Bookmark words to your **Saved** list, filter by word or note, sort by recent or A–Z, and attach personal notes (`PATCH /api/saved/:word/note`).
- **Same-origin API communication**: In development Vite proxies `/api` to Express; in Docker production Nginx serves the built React app and proxies `/api/*` to the backend container via `BACKEND_URL`.
- **Live health status**: Reports API and MongoDB connection status via `GET /api/health`.

## Technologies Used

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite, JavaScript, JSX, Nginx (Alpine) |
| **Backend** | Node.js, Express, JavaScript, Mongoose |
| **Database** | MongoDB 7 |
| **Containerisation** | Docker (separate `client/Dockerfile` & `server/Dockerfile`), Docker Compose |
| **CI/CD** | GitHub, GitHub Actions (`.github/workflows/ci-cd.yml`), GitHub Container Registry (`ghcr.io`) |
| **Cloud & OS** | Linux (Ubuntu / Amazon Linux), AWS VPC, Security Groups, AWS EC2 |

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       └── ci-cd.yml              # CI/CD pipeline: test, build, push images, deploy to EC2
├── client/
│   ├── Dockerfile                 # Multi-stage Vite build + Nginx runtime
│   ├── .dockerignore
│   ├── nginx.conf.template        # Serves SPA and proxies /api/ to BACKEND_URL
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
├── server/
│   ├── Dockerfile                 # Node.js Express API container
│   ├── src/
│   │   ├── index.js
│   │   ├── app.js
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── models/Word.js
│   │   ├── routes/api.js
│   │   └── services/dictionaryService.js
│   └── test/api.test.js
├── compose.yml                    # Local multi-container build & run (mongo, backend, frontend)
├── compose.prod.yml               # Production Compose file used on EC2 with GHCR images
├── .dockerignore
├── .env.example
├── package.json
├── ANTIGRAVITY.md
└── README.md
```

## Local Development (Without Docker)

1. **Configure environment variables**

   Copy `.env.example` to `.env` and set `MONGODB_URI`:

   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/wordhaven
   ```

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

## Dockerisation (Build & Run)

### Option 1: Build and run with Docker Compose (recommended)

```bash
docker compose up --build -d
```

- Frontend (Nginx): `http://localhost` (or set `FRONTEND_PORT=8080` to use another host port)
- Backend API (Express): `http://localhost:5000/api/health`
- MongoDB: `localhost:27017`

Verify running containers and logs:

```bash
docker ps
docker logs wordhaven-backend
docker logs wordhaven-frontend
```

### Option 2: Build and run each container individually

1. Create a shared bridge network and start MongoDB:

   ```bash
   docker network create wordhaven-net
   docker run -d --name wordhaven-mongo --network wordhaven-net -v mongo_data:/data/db mongo:7
   ```

2. Build and run the **backend** image (`server/Dockerfile`):

   ```bash
   docker build -f server/Dockerfile -t wordhaven-backend .
   docker run -d --name wordhaven-backend --network wordhaven-net \
     -p 5000:5000 \
     -e PORT=5000 \
     -e MONGODB_URI=mongodb://wordhaven-mongo:27017/wordhaven \
     wordhaven-backend
   ```

3. Build and run the **frontend** image (`client/Dockerfile`):

   ```bash
   docker build -f client/Dockerfile -t wordhaven-frontend ./client
   docker run -d --name wordhaven-frontend --network wordhaven-net \
     -p 80:80 \
     -e BACKEND_URL=http://wordhaven-backend:5000 \
     wordhaven-frontend
   ```

4. Verify frontend-to-backend communication:

   ```bash
   curl http://localhost/api/health
   curl http://localhost/api/words/lucid
   ```

## CI/CD Pipeline (GitHub Actions)

The workflow at [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) runs automatically on pushes and pull requests to `main`:

1. **`test-and-build`**: Installs dependencies, runs `npm test` (`node --test`), and runs `npm --prefix client run build`.
2. **`docker-build-and-push`**: Builds both `server/Dockerfile` and `client/Dockerfile` with Docker Buildx, and on pushes to `main` pushes tagged images (`:<sha>` and `:latest`) to GitHub Container Registry (`ghcr.io`).
3. **`deploy-ec2`**: On pushes to `main`, copies `compose.prod.yml` to `~/wordhaven/compose.yml` on the EC2 instance over SSH, pulls the new images, restarts the stack, and verifies `/api/health` and HTTP port `80`.

### Required GitHub Repository Secrets

Configure these in **GitHub Repository → Settings → Secrets and variables → Actions**:

| Secret | Description |
| --- | --- |
| `EC2_HOST` | Public IPv4 address or public DNS of your AWS EC2 instance |
| `EC2_USER` | SSH username (e.g., `ubuntu` for Ubuntu AMI or `ec2-user` for Amazon Linux) |
| `EC2_SSH_KEY` | Contents of your private `.pem` SSH key |
| `EC2_PORT` *(optional)* | SSH port if not `22` |
| `MONGODB_URI` *(optional)* | External MongoDB Atlas URI; defaults to `mongodb://mongo:27017/wordhaven` |

## AWS VPC & EC2 Deployment Guide

1. **VPC & Security Group**:
   - Launch an Ubuntu 24.04 LTS EC2 instance inside your VPC with a public IPv4 address.
   - Configure the Security Group inbound rules to allow **only** required ports:
     - **HTTP (`80`)**: `0.0.0.0/0` (public web access to the Nginx frontend container)
     - **SSH (`22`)**: restricted to your IP (and GitHub Actions runner access during deployment)
   - Keep ports `5000` and `27017` closed in the Security Group; `frontend` communicates with `backend` and `mongo` internally over the Docker bridge network.

2. **Install Docker & Docker Compose on EC2 (Ubuntu)**:

   ```bash
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker "$USER"
   newgrp docker
   docker --version
   docker compose version
   ```

3. **Trigger & Verify Deployment**:
   - Push to `main` on GitHub and open the **Actions** tab to confirm `Test & Build Application`, `Build & Push Docker Images`, and `Deploy to AWS EC2` succeed.
   - On EC2, run `docker ps` and `docker logs wordhaven-backend` / `docker logs wordhaven-frontend`.
   - Open `http://<EC2_PUBLIC_IP>` in a browser, look up a word (e.g., `serendipity`), save it to your notebook, and verify the Recent & Saved tabs update.

## API Endpoints

- `GET /api/health` — Service and MongoDB connection status
- `GET /api/words/:word` — Look up a word and record/increment its lookup in MongoDB
- `GET /api/recent` — Latest lookups (`?limit=20`, up to `50`)
- `GET /api/saved` — Saved vocabulary (`?q=` search filter, `?sort=recent|alpha`)
- `PUT /api/saved/:word` — Toggle whether a word is saved
- `PATCH /api/saved/:word/note` — Update the personal note (`{ "note": "..." }`) on a recorded word
