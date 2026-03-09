const axios        = require("axios");
const Company      = require("../models/Company");
const AnalysisResult = require("../models/AnalysisResult");
const logger       = require("../config/logger");

const GRAPH_ENGINE_URL = () => process.env.GRAPH_ENGINE_URL || "http://localhost:8014";

exports.buildGraph = async (req, res) => {
  const { companyId } = req.params;
  try {
    const company = await Company.findById(companyId).lean();
    if (!company) return res.status(404).json({ error: "Company not found" });

    const analysis = await AnalysisResult.findOne({ companyId }).lean();
    const research = analysis?.researchResult || {};

    const r = await axios.post(`${GRAPH_ENGINE_URL()}/build-graph`, {
      company_id:   companyId,
      company_name: company.name,
      sector:       company.sector || "General",
      cin:          company.cin    || "",
      research,
    }, { timeout: 30000 });

    // Persist graph result back to AnalysisResult
    await AnalysisResult.findOneAndUpdate(
      { companyId },
      { graphResult: r.data },
      { upsert: true, new: true }
    );

    res.json(r.data);
  } catch (err) {
    logger.error("buildGraph error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

exports.getGraph = async (req, res) => {
  const { companyId } = req.params;
  try {
    // Try graph engine first
    try {
      const r = await axios.get(`${GRAPH_ENGINE_URL()}/graph/${companyId}`, { timeout: 10000 });
      if (r.data?.nodes?.length > 0) return res.json(r.data);
    } catch {}

    // Fallback: return stored graph from MongoDB
    const analysis = await AnalysisResult.findOne({ companyId }).select("graphResult").lean();
    if (analysis?.graphResult) return res.json(analysis.graphResult);

    res.status(404).json({ error: "Graph not yet built. POST /api/graph/build/:companyId first." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getPageRank = async (req, res) => {
  const { companyId } = req.params;
  try {
    const r = await axios.post(`${GRAPH_ENGINE_URL()}/pagerank`, { company_id: companyId }, { timeout: 15000 });
    res.json(r.data);
  } catch (err) {
    res.status(500).json({ error: err.message, message: "PageRank requires Neo4j GDS plugin" });
  }
};
