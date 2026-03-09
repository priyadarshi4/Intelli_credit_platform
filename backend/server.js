require("dotenv").config();
const express   = require("express");
const cors      = require("cors");
const helmet    = require("helmet");
const morgan    = require("morgan");
const rateLimit = require("express-rate-limit");
const fs        = require("fs");

const logger            = require("./config/logger");
const { connectDB }     = require("./config/database");
const { connectNeo4j }  = require("./config/neo4j");
const { connectRedis }  = require("./config/redis");

const authRoutes     = require("./routes/auth");
const documentRoutes = require("./routes/documents");
const analysisRoutes = require("./routes/analysis");
const reportRoutes   = require("./routes/reports");
const copilotRoutes  = require("./routes/copilot");
const companyRoutes  = require("./routes/companies");
const camRoutes      = require("./routes/cam");
const graphRoutes    = require("./routes/graph");
const riskRoutes     = require("./routes/risk");

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "*", credentials: true }));
app.use(morgan("combined", { stream: { write: (m) => logger.info(m.trim()) } }));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500 }));

const uploadDir = process.env.UPLOAD_DIR || "./uploads";
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
app.use("/uploads", express.static(uploadDir));

app.get("/health", (req, res) =>
  res.json({ status: "ok", service: "intelli-credit-backend", timestamp: new Date().toISOString() })
);

app.use("/api/auth",      authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/analysis",  analysisRoutes);
app.use("/api/reports",   reportRoutes);
app.use("/api/copilot",   copilotRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/cam",       camRoutes);
app.use("/api/graph",     graphRoutes);
app.use("/api/risk",      riskRoutes);

app.use((err, req, res, next) => {
  logger.error(`${err.status || 500} - ${err.message} - ${req.originalUrl}`);
  res.status(err.status || 500).json({ error: err.message || "Internal Server Error" });
});
app.use((req, res) => res.status(404).json({ error: "Route not found" }));

async function start() {
  try {
    await connectDB();
    try { await connectNeo4j(); logger.info("Neo4j connected"); }
    catch (e) { logger.warn("Neo4j unavailable (non-fatal):", e.message); }
    try { await connectRedis(); logger.info("Redis connected"); }
    catch (e) { logger.warn("Redis unavailable (non-fatal):", e.message); }
    app.listen(PORT, () => logger.info("Intelli-Credit Backend on port " + PORT));
  } catch (err) {
    logger.error("Failed to start:", err);
    process.exit(1);
  }
}

start();
module.exports = app;
