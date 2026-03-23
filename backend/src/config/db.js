const mongoose = require("mongoose");

async function connectDB() {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/ctd";
  await mongoose.connect(uri);
  console.log("[db] Connected to MongoDB");
}

module.exports = connectDB;
