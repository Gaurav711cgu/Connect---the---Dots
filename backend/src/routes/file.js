const router = require("express").Router();
const multer = require("multer");
const { getClient } = require("../config/minio");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const BUCKET = () => process.env.MINIO_BUCKET || "uploads";

// POST /api/upload-file — upload a file to MinIO
router.post("/upload-file", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file provided. Use multipart/form-data with field name 'file'." });
    }

    const objectName = `${Date.now()}-${req.file.originalname}`;
    const client = getClient();

    await client.putObject(BUCKET(), objectName, req.file.buffer, req.file.size, {
      "Content-Type": req.file.mimetype,
    });

    res.status(201).json({
      message: "File uploaded successfully",
      objectName,
      filePath: `/storage/${BUCKET()}/${objectName}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/get-file?name=<objectName> — stream file from MinIO
router.get("/get-file", async (req, res) => {
  try {
    const { name } = req.query;
    if (!name) {
      return res.status(400).json({ error: "Query param 'name' is required" });
    }

    const client = getClient();
    const stat = await client.statObject(BUCKET(), name);
    res.setHeader("Content-Type", stat.metaData["content-type"] || "application/octet-stream");
    res.setHeader("Content-Length", stat.size);

    const stream = await client.getObject(BUCKET(), name);
    stream.pipe(res);
  } catch (err) {
    if (err.code === "NoSuchKey") {
      return res.status(404).json({ error: "File not found" });
    }
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
