# Connect the Dots — Infrastructure Integration Challenge

A production-ready system that connects an API service, document database, and object storage behind a single reverse proxy — all containerised and deployable from a clean machine in one command.

---

## Architecture Overview

```
                     ┌──────────────────────────┐
          :80        │     NGINX (Reverse Proxy) │
  Client ──────────► │                          │
                     │  /        → React SPA     │
                     │  /api/*   → Express API   │
                     │  /storage/* → MinIO       │
                     └────────┬────────┬─────────┘
                              │        │
                    ┌─────────▼─┐  ┌───▼──────┐
                    │  Express  │  │  MinIO   │
                    │  Node.js  │  │ (S3-compat│
                    │  :4000    │  │  :9000)  │
                    └─────┬─────┘  └──────────┘
                          │ mongoose
                    ┌─────▼─────┐
                    │  MongoDB  │
                    │  :27017   │
                    └───────────┘
```

All services communicate on a private Docker bridge network. Only Nginx is exposed on port 80.

---

## Requirements

- [Docker](https://docs.docker.com/get-docker/) >= 24.x
- [Docker Compose](https://docs.docker.com/compose/) >= 2.x (included with Docker Desktop)
- [Node.js](https://nodejs.org/) >= 20.x *(only needed to build the frontend)*
- `curl` *(for running the integration tests)*

---

## Quick Start

```bash
# 1. Clone
git clone <your-repo-url>
cd connect-the-dots

# 2. Configure environment (defaults work out of the box)
cp .env.example .env

# 3. Build the frontend
cd frontend
npm install
npm run build
cd ..

# 4. Start all services
docker compose up --build -d

# 5. Verify everything is running
docker compose ps

# 6. Run end-to-end tests
chmod +x test/e2e.sh
./test/e2e.sh
```

The system is now available at **http://localhost**.

---

## Services & Ports

| Service    | Internal address | Exposed |
|------------|-----------------|---------|
| Nginx      | ctd_nginx:80    | **:80** |
| Backend    | backend:4000    | No      |
| MongoDB    | mongo:27017     | No      |
| MinIO      | minio:9000      | No      |

> Internal services are intentionally not exposed. All traffic enters through Nginx.

---

## Endpoints

### Health Check
```
GET /api/health
→ { "status": "ok" }
```

### Metadata

```
POST /api/metadata
Content-Type: application/json
Body: { "title": "...", "description": "...", "filePath": "..." }
→ 201 { "id": "...", "title": "...", "description": "...", "filePath": "..." }

GET /api/metadata
→ 200 [ { "title": "...", "description": "...", "filePath": "..." }, ... ]
```

### File Storage

```
POST /api/upload-file
Content-Type: multipart/form-data
Field: file=<binary>
→ 201 { "message": "File uploaded successfully", "objectName": "...", "filePath": "/storage/uploads/..." }

GET /api/get-file?name=<objectName>
→ 200 <file stream>
```

### Object Storage Direct Access
```
GET /storage/<bucket>/<objectName>
→ proxied to MinIO
```

---

## Environment Variables

See `.env.example` for all variables. Key ones:

| Variable         | Description                        | Default              |
|------------------|------------------------------------|----------------------|
| `MINIO_ACCESS_KEY` | MinIO root user / access key     | `minioadmin`         |
| `MINIO_SECRET_KEY` | MinIO root password / secret key | `minioadmin`         |
| `MINIO_BUCKET`     | Bucket name for uploads           | `uploads`            |
| `MONGO_URI`        | MongoDB connection string          | `mongodb://mongo:27017/ctd` |
| `PORT`             | Backend listen port                | `4000`               |

> ⚠️ Change `MINIO_ACCESS_KEY` and `MINIO_SECRET_KEY` for any non-local deployment.

---

## Running Tests

```bash
# Against local stack (default)
./test/e2e.sh

# Against a remote host
./test/e2e.sh http://your-server-ip
```

The script tests:
1. `GET /api/health` returns `{ status: ok }`
2. `POST /api/metadata` stores a record
3. `GET /api/metadata` returns the stored record
4. `POST /api/upload-file` uploads a file to MinIO
5. `GET /api/get-file` retrieves the uploaded file
6. Unknown routes return `404`

---

## Stopping the System

```bash
# Stop containers
docker compose down

# Stop and remove volumes (wipes all data)
docker compose down -v
```

---

## Project Structure

```
connect-the-dots/
├── docker-compose.yml          # Full system orchestration
├── .env.example                # Environment variable template
├── nginx/
│   └── nginx.conf              # Reverse proxy routing rules
├── backend/
│   ├── Dockerfile              # Multi-stage Node.js image
│   ├── package.json
│   └── src/
│       ├── index.js            # Express app entry point
│       ├── config/
│       │   ├── db.js           # MongoDB connection
│       │   └── minio.js        # MinIO client + bucket init
│       ├── models/
│       │   └── Metadata.js     # Mongoose schema
│       └── routes/
│           ├── health.js       # GET /api/health
│           ├── metadata.js     # POST/GET /api/metadata
│           └── file.js         # POST /api/upload-file, GET /api/get-file
├── frontend/
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx
│       ├── App.jsx             # Main UI
│       ├── App.module.css
│       └── index.css
├── test/
│   └── e2e.sh                  # End-to-end integration tests
└── docs/
    └── engineering-justification.md
```

---

## Assumptions

- TLS termination is handled upstream (load balancer / CDN) in production. Nginx runs HTTP for this challenge.
- The React frontend is built locally before `docker compose up`. In a CI/CD pipeline, a multi-stage Dockerfile or a build container would handle this.
- MinIO runs in single-drive mode. For production HA, a distributed MinIO deployment or an S3-compatible cloud provider (AWS S3, Cloudflare R2) would be used — the backend code requires zero changes due to the S3-compatible API.
- MongoDB runs without authentication for local development simplicity. Enable `MONGO_INITDB_ROOT_USERNAME/PASSWORD` and update the URI for production.

---

## Engineering Justification

See [`docs/engineering-justification.md`](docs/engineering-justification.md) for a detailed breakdown of:
- Architectural topology
- Tool and technology choices with rationale
- Routing decisions
- Trade-offs
- Resource allocation and cost optimisation strategy
