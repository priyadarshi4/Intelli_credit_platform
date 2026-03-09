const mongoose = require("mongoose");
const logger   = require("./logger");

const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/intellicredit";

async function connectDB() {
  await mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
  logger.info("MongoDB connected: " + mongoose.connection.host);
  return mongoose.connection;
}

function getDB() {
  return mongoose.connection;
}

mongoose.connection.on("error",        (err) => logger.error("MongoDB error:", err.message));
mongoose.connection.on("disconnected", ()    => logger.warn("MongoDB disconnected"));

module.exports = { connectDB, getDB };
