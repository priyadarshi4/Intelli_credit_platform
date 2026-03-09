const Document      = require("../models/Document");
const FinancialData = require("../models/FinancialData");
const axios         = require("axios");
const logger        = require("../config/logger");

exports.upload = async (req, res) => {
  try {
    const companyId = req.body.companyId || req.params.companyId;
    if (!req.files?.length)
      return res.status(400).json({ error: "No files uploaded" });

    const saved = [];
    for (const file of req.files) {
      const doc = await Document.create({
        companyId,
        filename:     file.filename,
        originalName: file.originalname,
        filePath:     file.path,
        fileSize:     file.size,
        mimeType:     file.mimetype,
        status:       "uploaded",
      });
      triggerExtraction(doc._id.toString(), file.path, companyId)
        .catch(e => logger.error("Extraction error:", e.message));
      saved.push({ id: doc._id, filename: file.originalname, size: file.size });
    }
    res.status(201).json({ message: "Files uploaded", documents: saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

async function triggerExtraction(docId, filePath, companyId) {
  const docAiUrl = process.env.DOCUMENT_AI_URL || "http://localhost:8010";
  await Document.findByIdAndUpdate(docId, { status: "processing" });
  try {
    const response = await axios.post(`${docAiUrl}/extract`, {
      document_id: docId,
      file_path:   filePath,
      company_id:  companyId,
    }, { timeout: 60000 });

    const data = response.data;
    await Document.findByIdAndUpdate(docId, {
      status:        "processed",
      extractedData: data,
      processedAt:   new Date(),
    });

    if (data.financials) {
      const f = data.financials;
      await FinancialData.findOneAndUpdate(
        { companyId, fiscalYear: f.fiscal_year },
        { companyId, fiscalYear: f.fiscal_year,
          revenue: f.revenue, profit: f.profit, debt: f.debt,
          assets: f.assets, liabilities: f.liabilities, ebitda: f.ebitda,
          sourceDocumentId: docId },
        { upsert: true, new: true }
      );
    }
  } catch (err) {
    await Document.findByIdAndUpdate(docId, { status: "failed" });
    throw err;
  }
}

exports.list = async (req, res) => {
  try {
    const docs = await Document.find({ companyId: req.params.companyId })
      .select("-filePath -extractedData")
      .sort({ createdAt: -1 })
      .lean();
    res.json(docs.map(d => ({ ...d, id: d._id })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    await Document.findByIdAndDelete(req.params.id);
    res.json({ message: "Document deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
