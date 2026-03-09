const axios          = require("axios");
const path           = require("path");
const fs             = require("fs");
const Company        = require("../models/Company");
const AnalysisResult = require("../models/AnalysisResult");
const FinancialData  = require("../models/FinancialData");
const logger         = require("../config/logger");

const CAM_URL     = () => process.env.CAM_GENERATOR_URL || "http://localhost:8015";
const UPLOAD_DIR  = process.env.UPLOAD_DIR || "./uploads";

// In-memory store for generated CAM paths per company
const camCache = {};

exports.generate = async (req, res) => {
  const { companyId } = req.params;
  try {
    const [company, analysis, financials] = await Promise.all([
      Company.findById(companyId).lean(),
      AnalysisResult.findOne({ companyId }).lean(),
      FinancialData.find({ companyId }).sort({ fiscalYear: -1 }).limit(5).lean(),
    ]);

    if (!company) return res.status(404).json({ error: "Company not found" });
    if (!analysis) return res.status(404).json({ error: "Run analysis first before generating CAM" });

    const payload = {
      company:        company,
      financials:     financials,
      risk_score:     analysis.mlResult      || {},
      research:       analysis.researchResult || {},
      recommendation: analysis.recommendation || {},
      graph:          analysis.graphResult    || {},
      timeline:       analysis.timelineResult || {},
    };

    let camResult;
    try {
      const r = await axios.post(`${CAM_URL()}/generate`, payload, { timeout: 60000 });
      camResult = r.data;
    } catch (e) {
      logger.warn("CAM generator unreachable, using fallback:", e.message);
      // Fallback: generate paths that will return 404 gracefully
      camResult = {
        pdf_path:     null,
        docx_path:    null,
        generated_at: new Date().toISOString(),
        company:      company.name,
        error:        "CAM generator service unavailable",
      };
    }

    camCache[companyId] = camResult;

    res.json({
      ...camResult,
      download_pdf:  `/api/cam/download/${companyId}/pdf`,
      download_docx: `/api/cam/download/${companyId}/docx`,
    });
  } catch (err) {
    logger.error("CAM generate error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

exports.downloadPDF = async (req, res) => {
  const { companyId } = req.params;
  const cached = camCache[companyId];
  if (!cached?.pdf_path) {
    return res.status(404).json({ error: "PDF not generated. POST /api/cam/generate/:companyId first." });
  }
  if (!fs.existsSync(cached.pdf_path)) {
    return res.status(404).json({ error: "PDF file not found on server." });
  }
  res.download(cached.pdf_path);
};

exports.downloadDOCX = async (req, res) => {
  const { companyId } = req.params;
  const cached = camCache[companyId];
  if (!cached?.docx_path) {
    return res.status(404).json({ error: "DOCX not generated. POST /api/cam/generate/:companyId first." });
  }
  if (!fs.existsSync(cached.docx_path)) {
    return res.status(404).json({ error: "DOCX file not found on server." });
  }
  res.download(cached.docx_path);
};
