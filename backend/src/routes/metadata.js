const router = require("express").Router();
const Metadata = require("../models/Metadata");

// POST /api/metadata — store metadata
router.post("/", async (req, res) => {
  try {
    const { title, description, filePath } = req.body;
    if (!title || !description || !filePath) {
      return res.status(400).json({ error: "title, description, and filePath are required" });
    }
    const doc = await Metadata.create({ title, description, filePath });
    res.status(201).json({ id: doc._id, title: doc.title, description: doc.description, filePath: doc.filePath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metadata — retrieve all metadata
router.get("/", async (_req, res) => {
  try {
    const docs = await Metadata.find({}, { title: 1, description: 1, filePath: 1, _id: 0 }).lean();
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
