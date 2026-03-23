const { Schema, model } = require("mongoose");

const MetadataSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    filePath: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = model("Metadata", MetadataSchema);
