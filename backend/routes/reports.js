const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const ReportController = require("../controllers/ReportController");

// GET /api/reports/:companyId/cam - Get CAM report data
router.get("/:companyId/cam", auth, ReportController.getCAM);

// GET /api/reports/:companyId/cam/pdf - Download CAM as PDF
router.get("/:companyId/cam/pdf", auth, ReportController.downloadPDF);

// GET /api/reports/:companyId/cam/docx - Download CAM as DOCX
router.get("/:companyId/cam/docx", auth, ReportController.downloadDOCX);

module.exports = router;
