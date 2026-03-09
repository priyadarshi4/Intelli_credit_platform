const AnalysisResult = require("../models/AnalysisResult");
const FinancialData  = require("../models/FinancialData");
const logger         = require("../config/logger");

exports.getRiskReport = async (req, res) => {
  const { companyId } = req.params;
  try {
    const result = await AnalysisResult.findOne({ companyId }).lean();
    if (!result) return res.status(404).json({ error: "No risk report found. Run analysis first." });

    res.json({
      companyId,
      ml_result:      result.mlResult       || {},
      research:       result.researchResult || {},
      graph:          result.graphResult    || {},
      recommendation: result.recommendation || {},
      status:         result.status,
      updatedAt:      result.updatedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getTimeline = async (req, res) => {
  const { companyId } = req.params;
  try {
    const result = await AnalysisResult.findOne({ companyId }).select("timelineResult").lean();
    if (!result?.timelineResult) {
      return res.status(404).json({ error: "No timeline data. Run analysis first." });
    }
    res.json(result.timelineResult);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getFeatureImportance = async (req, res) => {
  const { companyId } = req.params;
  try {
    const result = await AnalysisResult.findOne({ companyId })
      .select("mlResult researchResult graphResult").lean();
    if (!result) return res.status(404).json({ error: "No analysis found." });

    const features = result.mlResult?.feature_importance || [];
    const financials = await FinancialData.find({ companyId }).sort({ fiscalYear: -1 }).limit(1).lean();
    const latest = financials[0] || {};

    res.json({
      feature_importance: features,
      key_metrics: {
        risk_score:          result.mlResult?.risk_score          || 0,
        default_probability: result.mlResult?.default_probability || 0,
        risk_band:           result.mlResult?.risk_band           || "N/A",
        sector_risk_score:   result.researchResult?.sector_risk_score || 0,
        promoter_risk_score: result.graphResult?.promoter_risk_score  || 0,
        litigation_count:    result.researchResult?.litigation_count  || 0,
      },
      financial_snapshot: {
        revenue:    latest.revenue   || 0,
        ebitda:     latest.ebitda    || 0,
        debt:       latest.debt      || 0,
        assets:     latest.assets    || 0,
        fiscalYear: latest.fiscalYear || "N/A",
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
