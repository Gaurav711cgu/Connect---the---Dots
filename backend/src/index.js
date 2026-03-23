require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const connectDB = require("./config/db");
const initMinio = require("./config/minio");
const healthRouter = require("./routes/health");
const metadataRouter = require("./routes/metadata");
const fileRouter = require("./routes/file");

const app = express();
const PORT = process.env.PORT || 4000;

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(morgan("combined"));
app.use(express.json());

// ─── Routes ─────────────────────────────────────────────────────────────────
app.use("/api/health", healthRouter);
app.use("/api/metadata", metadataRouter);
app.use("/api", fileRouter);

// ─── 404 fallthrough ────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// ─── Global error handler ────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Bootstrap ──────────────────────────────────────────────────────────────
(async () => {
  try {
    await connectDB();
    await initMinio();
    app.listen(PORT, () => {
      console.log(`[backend] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error("[bootstrap] Fatal error:", err.message);
    process.exit(1);
  }
})();
