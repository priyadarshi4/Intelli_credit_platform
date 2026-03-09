const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const AnalysisController = require("../controllers/AnalysisController");

// POST /api/analysis/start - Kick off full analysis pipeline
router.post("/start", auth, AnalysisController.startAnalysis);

// GET /api/analysis/:jobId/status - Poll job status
router.get("/:jobId/status", auth, AnalysisController.getStatus);

// GET /api/analysis/:companyId/result - Fetch final result
router.get("/:companyId/result", auth, AnalysisController.getResult);

// GET /api/analysis/:companyId/risk-score - Get credit risk score
router.get("/:companyId/risk-score", auth, AnalysisController.getRiskScore);

// GET /api/analysis/:companyId/timeline - Get risk timeline
router.get("/:companyId/timeline", auth, AnalysisController.getTimeline);

// GET /api/analysis/:companyId/graph - Get corporate graph
router.get("/:companyId/graph", auth, AnalysisController.getGraph);

module.exports = router;
