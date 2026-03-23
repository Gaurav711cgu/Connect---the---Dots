const Minio = require("minio");

let client;

function getClient() {
  if (!client) {
    client = new Minio.Client({
      endPoint: process.env.MINIO_ENDPOINT || "localhost",
      port: parseInt(process.env.MINIO_PORT || "9000"),
      useSSL: false,
      accessKey: process.env.MINIO_ACCESS_KEY,
      secretKey: process.env.MINIO_SECRET_KEY,
    });
  }
  return client;
}

async function initMinio() {
  const c = getClient();
  const bucket = process.env.MINIO_BUCKET || "uploads";
  const exists = await c.bucketExists(bucket);
  if (!exists) {
    await c.makeBucket(bucket);
    console.log(`[minio] Bucket '${bucket}' created`);
  } else {
    console.log(`[minio] Bucket '${bucket}' already exists`);
  }
}

module.exports = initMinio;
module.exports.getClient = getClient;
