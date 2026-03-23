# Engineering Justification Report
## Connect the Dots — Infrastructure Integration Challenge

---

## 1. Architectural Topology

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT                               │
└───────────────────────────┬─────────────────────────────────┘
                            │ :80 (all traffic)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    NGINX (Reverse Proxy)                     │
│   /          → static files (React SPA, served by nginx)    │
│   /api/*     → upstream: backend:4000                       │
│   /storage/* → upstream: minio:9000  (rewrite + proxy)      │
└────────┬────────────────────────────────────┬───────────────┘
         │                                    │
         ▼                                    ▼
┌────────────────────┐             ┌──────────────────────┐
│  Node.js / Express │             │  MinIO (S3-compat.)  │
│  (backend:4000)    │◄────────────│  (minio:9000)        │
│                    │  putObject  │                       │
│  Routes:           │  getObject  │  Bucket: uploads     │
│  /api/health       │             └──────────────────────┘
│  /api/metadata     │
│  /api/upload-file  │
│  /api/get-file     │
└────────┬───────────┘
         │ mongoose
         ▼
┌────────────────────┐
│  MongoDB           │
│  (mongo:27017)     │
│  DB: ctd           │
│  Collection:       │
│  metadata          │
└────────────────────┘
```

**All inter-service traffic stays on the internal Docker bridge network `ctd_net`.
Only nginx exposes port 80 to the host.**

---

## 2. Tool & Technology Choices

### Reverse Proxy → **Nginx**
- Industry-standard, battle-tested, minimal resource footprint (~5 MB image).
- Native static file serving means the React SPA is served directly by Nginx without an extra Node process.
- Simple, declarative configuration via `nginx.conf` — no daemon, no plugins required.
- Alternatives considered: Caddy (auto-TLS is a benefit not needed here), Traefik (dynamic config excellent for Kubernetes but adds complexity for this scale).

### Backend → **Node.js + Express**
- Lightweight, fast startup, single-threaded event loop ideal for I/O-bound API work (DB + object storage).
- Extensive ecosystem: `mongoose`, `minio`, `multer` all have stable, well-maintained packages.
- Docker image is small (node:20-alpine, ~50 MB).
- Alternatives considered: Fastify (marginally faster, but Express has better middleware ecosystem for this scope); Go Fiber (excellent performance but adds compilation step).

### Database → **MongoDB**
- Document-model maps naturally to the metadata schema (title, description, filePath).
- No schema migrations needed for this challenge scope.
- Official `mongo:7.0` image is production-ready and well-supported.
- Alternatives considered: PostgreSQL (excellent choice but relational overhead unnecessary here); SQLite (not suitable for containerized multi-replica scenarios).

### Object Storage → **MinIO**
- S3-compatible API allows drop-in replacement with AWS S3, Cloudflare R2, or any other provider.
- Runs entirely in Docker — no external service dependency.
- Supports bucket policies, presigned URLs, and streaming — all used or ready to use.
- `minio-init` sidecar pattern ensures the bucket exists before the backend starts, without baking bucket logic into the backend itself.

### Frontend → **React + Vite**
- React satisfies the mandatory UI requirement.
- Vite produces optimised, tree-shaken static bundles (`dist/`) that Nginx serves directly.
- No SSR needed — all API calls are client-side fetch.
- The UI remains intentionally minimal per the challenge requirements.

### Containerisation → **Docker Compose**
- Single `docker-compose.yml` captures the full system topology declaratively.
- `depends_on` with `healthcheck` conditions guarantee correct startup order (Mongo and MinIO must be healthy before the backend starts).
- Kubernetes is out of scope for this single-node challenge and would add unnecessary complexity.

---

## 3. Routing Decisions

| External Path    | Nginx Action                        | Rationale |
|------------------|-------------------------------------|-----------|
| `GET /`          | Serve `dist/index.html` (static)    | SPA entry, no backend involved |
| `GET /assets/*`  | Serve Vite build assets (static)    | Direct file serving, fastest possible |
| `/api/*`         | `proxy_pass http://backend:4000`    | All API logic lives in Express |
| `/storage/*`     | Rewrite → `proxy_pass http://minio:9000` | Direct MinIO access for file downloads |

**Why proxy MinIO through Nginx instead of exposing it directly?**
Exposing MinIO's port to the host would violate the "internal services must not be unnecessarily exposed" constraint and break the single-entrypoint design. Proxying through Nginx also allows future auth middleware, rate limiting, or CDN caching without touching the storage layer.

**Why serve the React build from Nginx instead of a separate container?**
A second static-file container (e.g. an additional Node/Nginx) would add resource overhead with zero benefit. Nginx already serves static files natively and efficiently.

---

## 4. Service Communication Map

```
nginx      ──► backend   (HTTP/1.1, keepalive, /api/* proxy)
nginx      ──► minio     (HTTP/1.1, /storage/* rewrite proxy)
backend    ──► mongo     (TCP:27017, Mongoose connection pool)
backend    ──► minio     (HTTP:9000, AWS S3-SDK via minio-js)
minio-init ──► minio     (HTTP:9000, mc alias + mb, one-shot)
```

No other connections exist. Each service communicates only with the services it requires.

---

## 5. Trade-offs Made

| Decision | Trade-off |
|---|---|
| MongoDB over PostgreSQL | Flexibility and simplicity vs. ACID transactions and relational integrity |
| No Redis cache | Removes complexity; acceptable for this challenge scale |
| Single Nginx worker process | Simplified config; `worker_processes auto` enables multi-core in production |
| Multer in-memory storage | Files buffered in RAM before upload to MinIO; fine up to 50 MB limit set |
| No TLS termination | Out of scope for local dev; in production, Nginx would terminate TLS |
| UI not containerised | Per challenge rules; Nginx serves the pre-built `dist/` folder |

---

## 6. Resource Allocation & Cost Optimisation

### Container resource limits (set in `docker-compose.yml`)

| Service    | CPU limit | Memory limit | Rationale |
|------------|-----------|--------------|-----------|
| nginx      | (none)    | (none)       | Tiny footprint, OS-managed |
| backend    | 0.5 core  | 256 MB       | I/O-bound, low CPU need |
| mongo      | 0.5 core  | 512 MB       | Working set fits in 512 MB for dev |
| minio      | 0.5 core  | 512 MB       | Single-drive mode is lightweight |
| minio-init | —         | —            | One-shot container, exits immediately |

**Total peak: ~2 vCPUs, ~1.3 GB RAM** — fits comfortably on a `t3.small` (2 vCPU, 2 GB) AWS instance (~$0.023/hr).

### Cost optimisation decisions
- **Alpine base images** — node:20-alpine, nginx:1.25-alpine reduce image size by ~70% vs. Debian variants.
- **Multi-stage Docker build** — backend `Dockerfile` uses a `deps` stage so dev dependencies never land in the runtime image.
- **No unnecessary services** — Redis and Kafka are listed as optional in the challenge; they are omitted because no caching or async messaging is required.
- **Single MinIO instance** — distributed mode (multiple nodes) would be needed for production HA but is wasteful for this challenge.
- **Static frontend served by existing Nginx** — avoids a dedicated web server container.

---

## 7. Reliability & Failure Handling

- **Healthchecks** on MongoDB and MinIO prevent the backend from starting before dependencies are ready.
- **`restart: unless-stopped`** on all long-running services ensures recovery after unexpected crashes.
- **Express global error handler** returns structured JSON errors instead of crashing.
- **Mongoose auto-reconnect** is enabled by default in Mongoose 8.x.
- **MinIO bucket idempotency** — both the `minio-init` container and the backend's `initMinio()` function use `bucketExists` checks before creating, preventing boot failures on restarts.

---

## 8. Reproducibility

1. Clone the repository.
2. Copy `.env.example` → `.env` (defaults work out of the box).
3. Build the frontend: `cd frontend && npm install && npm run build`.
4. Run `docker compose up --build -d`.
5. Execute `./test/e2e.sh` to validate all endpoints.

No manual steps, no secrets hardcoded, no undocumented dependencies.
