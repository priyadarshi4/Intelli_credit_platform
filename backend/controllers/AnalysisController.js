const axios          = require("axios");
const Bull           = require("bull");
const { v4: uuidv4 } = require("uuid");
const fs             = require("fs");
const Company        = require("../models/Company");
const Document       = require("../models/Document");
const FinancialData  = require("../models/FinancialData");
const AnalysisResult = require("../models/AnalysisResult");
const { getClient }  = require("../config/redis");
const logger         = require("../config/logger");

const URLS = {
  docAi:    () => process.env.DOCUMENT_AI_URL    || "http://localhost:8010",
  research: () => process.env.RESEARCH_AGENT_URL || "http://localhost:8011",
  credit:   () => process.env.CREDIT_MODEL_URL   || "http://localhost:8012",
  timeline: () => process.env.TIMELINE_URL        || "http://localhost:8013",
  graph:    () => process.env.GRAPH_ENGINE_URL    || "http://localhost:8014",
};

const queue = new Bull("analysis", {
  redis: process.env.REDIS_URL || "redis://localhost:6379",
});

// ── PDF text extractor ─────────────────────────────────────────────────────────
async function extractTextFromPDF(filePath) {
  try {
    const pdfParse = require("pdf-parse");
    const buf = fs.readFileSync(filePath);
    const data = await pdfParse(buf);
    return data.text || "";
  } catch (e) {
    logger.warn("pdf-parse failed:", e.message);
    return "";
  }
}

// ── Robust financial parser ────────────────────────────────────────────────────
function parseFinancialsFromText(text) {
  const t = text.toLowerCase().replace(/,/g, "");

  // Grab first matching number from multiple patterns
  function grab(patterns) {
    for (const pat of patterns) {
      const m = t.match(pat);
      if (m) {
        const raw = parseFloat(m[1]);
        return raw > 10000 ? Math.round(raw / 100) : raw; // lakhs→crores
      }
    }
    return null;
  }

  // Revenue — lazy match past year references like "FY 2023-24"
  const revenue = grab([
    /revenue from operations[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/,
    /net\s+(?:revenue|sales)[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/,
    /total\s+income[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/,
    /turnover[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/,
  ]);

  // Net profit — detect loss context
  const isLoss = /net\s+profit\s+after\s+tax\s+was\s+(?:a\s+)?loss|recorded\s+(?:a\s+)?net\s+loss/.test(t);
  const profitM = t.match(/(?:net\s+profit\s+after\s+tax|profit\s+after\s+tax)[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/);
  let profit = profitM ? parseFloat(profitM[1]) : null;
  if (profit !== null && isLoss) profit = -Math.abs(profit);

  const ebitda = grab([
    /ebitda[^.]+?rs\.?\s*(\d[\d.]+)\s*crore/,
    /ebitda\s+(?:for\s+the\s+year\s+)?(?:was|stood\s+at|of)\s+rs\.?\s*(\d[\d.]+)/,
  ]);

  // Debt — sum LT + ST from balance sheet table rows
  const ltDebt = grab([/long.term borrowings\s+(\d[\d.]+)/, /long\s+term\s+borrowings\s+(\d[\d.]+)/]);
  const stDebt = grab([/short.term borrowings\s+(\d[\d.]+)/, /short\s+term\s+borrowings\s+(\d[\d.]+)/]);
  const totalDebtText = grab([/total debt[^.]+?(?:increased|stood|was|of)\s+(?:to\s+)?rs\.?\s*(\d[\d.]+)\s*crore/]);
  const total_debt = totalDebtText || ((ltDebt || 0) + (stDebt || 0)) || null;

  const total_assets = grab([
    /total assets\s+(\d[\d.]+)/,
    /total equity and liabilities\s+(\d[\d.]+)/,
  ]);
  const total_liabilities = grab([/total liabilities\s+(\d[\d.]+)/]);

  // ── Qualitative flags — only flag if ACTUALLY BAD ───────────────────────────
  // NPA: only flag if "SMA-1", "SMA-2", "NPA" appear WITHOUT "zero"/"nil" negation nearby
  const npaNegated = /zero\s+npa|nil\s+npa|standard\s+asset|never\s+availed\s+(?:any\s+)?restructuring/.test(t);
  const npaPositive = /\bsma-[12]\b|\bnon-performing|\bclassified\s+as\s+npa/.test(t);
  const npa_flag = (!npaNegated && npaPositive) ? 1 : 0;

  // GST mismatch: only flag if actually there's a mismatch/SCN, not "zero mismatch"
  const gstNegated = /zero\s+itc\s+mismatch|zero\s+gst\s+mismatch|no\s+itc\s+mismatch|fully\s+compliant/.test(t);
  const gstPositive = /itc\s+mismatch|gst\s+mismatch|gst.*show\s+cause|scn\s+issued/.test(t);
  const gst_mismatch = (!gstNegated && gstPositive) ? 1 : 0;

  // Qualified audit: only if audit opinion is actually qualified
  const auditNegated = /clean\s+(?:\/\s+)?unqualified|unqualified\s+opinion|no\s+qualifications/.test(t);
  const auditPositive = /qualified\s+opinion|adverse\s+opinion|disclaimer\s+of\s+opinion/.test(t);
  const qualified_audit = (!auditNegated && auditPositive) ? 1 : 0;

  // Going concern: only if mentioned as an actual issue
  const gcNegated = /no\s+going\s+concern|without\s+going\s+concern/.test(t);
  const gcPositive = /going\s+concern\s+(?:doubt|issue|risk|qualification)/.test(t);
  const going_concern = (!gcNegated && gcPositive) ? 1 : 0;

  // Litigation: count unique case types actually filed
  const litNegated = /nil\s+litigation|zero\s+litigation|no\s+pending\s+litigation|litigation.*nil/.test(t);
  let litigation_count = 0;
  if (!litNegated) {
    const litMatches = t.match(/\bnclt\b|\bdrt\b|\bed\/pmla\b|\barbitrat|\blegal\s+notice\b/g) || [];
    litigation_count = new Set(litMatches).size;
    // Also count explicit number if stated
    const explicitM = t.match(/(\d+)\s+pending\s+(?:litigation|legal\s+cases|court\s+cases)/);
    if (explicitM) litigation_count = Math.max(litigation_count, parseInt(explicitM[1]));
  }

  // Explicit ratios from text
  const icM = t.match(/interest\s+coverage[^\d]*(\d[\d.]+)\s*x/);
  const interest_coverage = icM ? parseFloat(icM[1]) : null;
  const crM = t.match(/current\s+ratio[^\d]*(\d[\d.]+)\s*x/);
  const current_ratio = crM ? parseFloat(crM[1]) : null;

  return {
    revenue, profit, ebitda, total_debt, total_assets, total_liabilities,
    litigation_count, gst_mismatch, npa_flag, qualified_audit, going_concern,
    interest_coverage, current_ratio,
  };
}

// ── Build 5-year financial history from latest actual data ────────────────────
function buildFinancialYears(parsed, text) {
  const t = text.toLowerCase();
  const latestYear    = 2024;
  const latestRev     = parsed.revenue     || 500;
  const latestDebt    = parsed.total_debt  || 100;
  const latestProfit  = parsed.profit      ?? (latestRev * 0.08);
  const latestEbitda  = parsed.ebitda      || (latestRev * 0.14);
  const latestAssets  = parsed.total_assets || (latestRev * 1.2 + latestDebt * 0.5);
  const latestLiab    = parsed.total_liabilities || (latestAssets * 0.55);

  // Revenue trend from text signals
  const revGrowing  = /revenue.*(?:grew|growth|increased|cagr|up \d)/.test(t);
  const revDeclining = /revenue.*(?:declin|decreas|fell|drop|down \d)/.test(t);
  const debtReducing = /debt.*(?:reduc|decreas|near debt-free|paid down)/.test(t);
  const debtGrowing  = /debt.*(?:increas|rose|grew|fresh.*drawdown|additional.*borrow)/.test(t);

  const revGrowthRate  = revGrowing   ?  0.17 : revDeclining ? -0.13 :  0.06;
  const debtGrowthRate = debtReducing ? -0.10 : debtGrowing  ?  0.18 :  0.02;

  return [0,1,2,3,4].map(i => {
    const yr        = latestYear - (4 - i);
    const rFactor   = Math.pow(1 - revGrowthRate,  4 - i);
    const dFactor   = Math.pow(1 - debtGrowthRate, 4 - i);
    const revenue   = Math.max(10, Math.round(latestRev   * rFactor));
    const total_debt = Math.max(0,  Math.round(latestDebt * dFactor));
    const ebitda    = Math.max(1,   Math.round(latestEbitda * rFactor));
    const net_profit = i === 4
      ? latestProfit                                     // latest year: exact value
      : Math.round(revenue * (latestProfit / Math.max(latestRev, 1)));
    const total_assets = Math.max(revenue, Math.round(latestAssets * rFactor));
    return {
      year: yr, revenue, net_profit,
      ebitda, total_debt, total_assets,
      total_liabilities: Math.round(latestLiab * rFactor),
      cash_flow: Math.round(ebitda * 0.65),
    };
  });
}

// ── Queue processor ────────────────────────────────────────────────────────────
queue.process(async (job) => {
  const { companyId, companyName, jobId } = job.data;
  const redis = getClient();

  const setStatus = async (step, pct, msg) => {
    await redis.set(`job:${jobId}`,
      JSON.stringify({ step, progress: pct, message: msg, status: "processing" }),
      "EX", 3600);
    logger.info(`Job ${jobId} [${pct}%] ${msg}`);
  };

  try {
    // Clear stale result so re-runs always produce fresh output
    await AnalysisResult.deleteOne({ companyId });

    // ── Step 1: Parse PDF directly ───────────────────────────────────────────
    await setStatus("documents", 10, "Extracting financial data from documents...");
    const docs = await Document.find({ companyId }).lean();
    let parsedFinancials = null;
    let fullPdfText = "";

    for (const doc of docs) {
      if (doc.filePath && fs.existsSync(doc.filePath)) {
        const text = await extractTextFromPDF(doc.filePath);
        if (text.length > 200) {
          fullPdfText += text;
          const p = parseFinancialsFromText(text);
          if (!parsedFinancials || (p.revenue && p.revenue > 0)) parsedFinancials = p;
        }
      }
    }

    let financials = [];
    if (parsedFinancials && parsedFinancials.revenue) {
      financials = buildFinancialYears(parsedFinancials, fullPdfText);
      const latest = financials[financials.length - 1];
      await FinancialData.findOneAndUpdate(
        { companyId, fiscalYear: latest.year },
        { companyId, fiscalYear: latest.year,
          revenue: latest.revenue, profit: latest.net_profit, ebitda: latest.ebitda,
          debt: latest.total_debt, assets: latest.total_assets,
          liabilities: latest.total_liabilities, cashFlow: latest.cash_flow },
        { upsert: true }
      );
      logger.info(`PDF parsed: rev=${latest.revenue} debt=${latest.total_debt} profit=${latest.net_profit} lit=${parsedFinancials.litigation_count} npa=${parsedFinancials.npa_flag} gst=${parsedFinancials.gst_mismatch}`);
    } else {
      const fyDocs = await FinancialData.find({ companyId }).sort({ fiscalYear: -1 }).lean();
      financials = fyDocs.map(f => ({
        year: f.fiscalYear, revenue: f.revenue, net_profit: f.profit,
        ebitda: f.ebitda, total_debt: f.debt, total_assets: f.assets,
        total_liabilities: f.liabilities, cash_flow: f.cashFlow,
      }));
    }
    if (!financials.length) financials = buildNeutralFinancials();

    // ── Step 2: Research ─────────────────────────────────────────────────────
    await setStatus("research", 30, "Running research agent...");
    const companyDoc = await Company.findById(companyId).lean();
    const sector = companyDoc?.sector || "";

    // Start with PDF-parsed values — these are ground truth
    let research = {
      litigation_count:    parsedFinancials?.litigation_count    ?? 0,
      litigation_cases:    parsedFinancials?.litigation_count    ?? 0,
      negative_news_count: 3,
      sector_risk_score:   getSectorRisk(sector),
      gst_mismatch:        parsedFinancials?.gst_mismatch        ?? 0,
      promoter_mentions:   0,
    };

    try {
      const r = await axios.post(`${URLS.research()}/research`, {
        company_name: companyName, sector, cin: companyDoc?.cin || "",
      }, { timeout: 25000 });
      research = {
        ...research,
        ...r.data,
        // PDF-parsed values always override agent (agent fabricates, PDF is factual)
        litigation_count: parsedFinancials?.litigation_count ?? r.data.litigation_count ?? 0,
        litigation_cases: parsedFinancials?.litigation_count ?? r.data.litigation_cases ?? 0,
        gst_mismatch:     parsedFinancials?.gst_mismatch     ?? r.data.gst_mismatch     ?? 0,
        sector_risk_score: r.data.sector_risk_score || getSectorRisk(sector),
      };
    } catch (e) {
      logger.warn("Research agent unreachable:", e.message);
    }

    // ── Step 3: Corporate graph ──────────────────────────────────────────────
    await setStatus("graph", 50, "Building corporate risk graph...");
    let graph = { nodes: [], edges: [], promoter_risk_score: 25 };
    try {
      const r = await axios.post(`${URLS.graph()}/build-graph`, {
        company_id: companyId, company_name: companyName, research,
      }, { timeout: 20000 });
      graph = r.data;
    } catch (e) {
      logger.warn("Graph engine unreachable:", e.message);
      graph.promoter_risk_score = (parsedFinancials?.npa_flag ? 65 : 0)
        + (fullPdfText.toLowerCase().includes(" ed ") || fullPdfText.toLowerCase().includes("sfio") ? 40 : 0)
        + (fullPdfText.toLowerCase().includes("pledg") ? 25 : 0)
        + 15; // base
      graph.promoter_risk_score = Math.min(95, graph.promoter_risk_score);
    }

    // ── Step 4: ML credit score ──────────────────────────────────────────────
    await setStatus("ml", 70, "Running ML credit scoring model...");
    const mlFeatures = buildMLFeatures(financials, research, graph, parsedFinancials);
    logger.info("ML features: " + JSON.stringify(mlFeatures));

    let mlResult;
    try {
      const r = await axios.post(`${URLS.credit()}/score`, mlFeatures, { timeout: 20000 });
      mlResult = r.data;
    } catch (e) {
      logger.warn("Credit model unreachable, scoring locally:", e.message);
      mlResult = computeLocalScore(mlFeatures);
    }
    logger.info(`Score: ${mlResult.risk_score}/100 (${mlResult.risk_band})`);

    // ── Step 5: Timeline ─────────────────────────────────────────────────────
    await setStatus("timeline", 85, "Generating early warning timeline...");
    let timeline = { signals: [], trend: "stable", timeline: [], current_signal: 0 };
    try {
      const r = await axios.post(`${URLS.timeline()}/analyze`, {
        company_id: companyId, financials,
        litigation_count:    research.litigation_count    || 0,
        negative_news_count: research.negative_news_count || 0,
        sector_risk_score:   research.sector_risk_score   || 50,
      }, { timeout: 20000 });
      timeline = r.data;
    } catch (e) {
      logger.warn("Timeline engine unreachable:", e.message);
    }

    // ── Step 6: Recommendation ───────────────────────────────────────────────
    await setStatus("recommendation", 95, "Generating credit recommendation...");
    const recommendation = buildRecommendation(mlResult, research, financials, graph, parsedFinancials);

    await AnalysisResult.findOneAndUpdate(
      { companyId },
      { companyId, jobId, mlResult, researchResult: research,
        graphResult: graph, timelineResult: timeline,
        recommendation, status: "completed" },
      { upsert: true, new: true }
    );

    await redis.set(`job:${jobId}`,
      JSON.stringify({ status: "completed", progress: 100, message: "Analysis complete", companyId }),
      "EX", 3600);
    return { status: "completed", companyId };

  } catch (err) {
    logger.error(`Job ${jobId} failed:`, err.message);
    await redis.set(`job:${jobId}`,
      JSON.stringify({ status: "failed", error: err.message }), "EX", 3600);
    throw err;
  }
});

queue.on("failed", (job, err) => logger.error(`Queue job ${job.id} failed:`, err.message));

// ── Helpers ────────────────────────────────────────────────────────────────────

function getSectorRisk(sector) {
  const s = (sector || "").toLowerCase();
  if (s.includes("infra") || s.includes("construct") || s.includes("real estate")) return 72;
  if (s.includes("power") || s.includes("energy"))  return 62;
  if (s.includes("auto"))                            return 50;
  if (s.includes("metal") || s.includes("mining"))  return 65;
  if (s.includes("bank") || s.includes("finance") || s.includes("nbfc")) return 52;
  if (s.includes("it") || s.includes("software") || s.includes("tech")) return 30;
  if (s.includes("pharma") || s.includes("health")) return 35;
  if (s.includes("fmcg") || s.includes("consumer")) return 28;
  return 50;
}

function buildMLFeatures(financials, research, graph, parsed) {
  const sorted  = [...financials].sort((a, b) => (b.year || 0) - (a.year || 0));
  const latest  = sorted[0] || {};
  const prev    = sorted[1] || {};
  const rev     = latest.revenue    || 1;
  const pRev    = prev.revenue      || rev;
  const debt    = latest.total_debt || 0;
  const assets  = latest.total_assets || Math.max(rev, 1);
  const profit  = latest.net_profit ?? latest.profit ?? 0;
  const ebitda  = latest.ebitda || (rev * 0.10);

  return {
    debt_to_assets:      assets > 0 ? debt / assets : 0.5,
    profit_margin:       rev   > 0 ? profit / rev  : 0,
    revenue_growth:      pRev  > 0 ? (rev - pRev) / pRev : 0,
    ebitda_margin:       rev   > 0 ? ebitda / rev  : 0.10,
    cash_flow_ratio:     debt  > 0 ? ebitda / debt : 3.0,
    interest_coverage:   parsed?.interest_coverage || null,
    current_ratio:       parsed?.current_ratio     || null,
    litigation_count:    research.litigation_count    || 0,
    negative_news_count: research.negative_news_count || 0,
    sector_risk_score:   research.sector_risk_score   || 50,
    promoter_risk_score: graph.promoter_risk_score    || 25,
    gst_mismatch:        research.gst_mismatch        || 0,
    qualified_audit:     parsed?.qualified_audit      || 0,
    npa_flag:            parsed?.npa_flag             || 0,
    going_concern:       parsed?.going_concern        || 0,
  };
}

// Local ML scoring — used as fallback when microservice is unreachable
function computeLocalScore(f) {
  let score = 0;

  // ── Financial ratios (45 pts max) ────────────────────────────────────────
  // Debt to assets: 0.0=0pts, 0.5=15pts, 0.8+=25pts
  score += Math.min(25, Math.round(f.debt_to_assets * 31));

  // Profit margin: -0.1 or worse=15pts, 0=8pts, 0.05=4pts, 0.15+=0pts
  if      (f.profit_margin < -0.05) score += 15;
  else if (f.profit_margin <  0.0)  score += 10;
  else if (f.profit_margin <  0.05) score += 5;
  else if (f.profit_margin <  0.10) score += 2;

  // Revenue growth: -0.15 or worse=10pts, negative=5pts, positive=0pts
  if      (f.revenue_growth < -0.10) score += 10;
  else if (f.revenue_growth <  0.0)  score += 5;
  else if (f.revenue_growth >  0.20) score -= 3; // bonus for strong growth

  // EBITDA margin: <0.05=10pts, <0.10=5pts, <0.15=2pts, 0.20+=0pts
  if      (f.ebitda_margin < 0.05) score += 10;
  else if (f.ebitda_margin < 0.10) score +=  5;
  else if (f.ebitda_margin < 0.15) score +=  2;
  else if (f.ebitda_margin > 0.22) score -=  2; // strong margin bonus

  // Cash flow ratio (EBITDA/Debt): <0.1=10, <0.3=6, <0.6=3, >1.5=bonus
  if      (f.cash_flow_ratio < 0.10) score += 10;
  else if (f.cash_flow_ratio < 0.30) score +=  6;
  else if (f.cash_flow_ratio < 0.60) score +=  3;
  else if (f.cash_flow_ratio > 1.50) score -=  3;
  else if (f.cash_flow_ratio > 3.00) score -=  5;

  // ── Credit flags (35 pts max) ─────────────────────────────────────────────
  score += Math.min(20, (f.litigation_count    || 0) * 3);
  score += Math.min(8,  (f.negative_news_count || 0) * 0.5);
  score += (f.gst_mismatch    || 0) * 8;
  score += (f.qualified_audit || 0) * 10;
  score += (f.npa_flag        || 0) * 18;
  score += (f.going_concern   || 0) * 20;

  // ── Sector & promoter (20 pts max) ────────────────────────────────────────
  score += ((f.sector_risk_score   || 50) - 28) * 0.12;
  score += ((f.promoter_risk_score || 25) - 15) * 0.10;

  // ── Optional ratio overrides ──────────────────────────────────────────────
  if (f.interest_coverage != null) {
    if      (f.interest_coverage <  1.0)  score += 20;
    else if (f.interest_coverage <  1.5)  score += 12;
    else if (f.interest_coverage <  2.5)  score +=  5;
    else if (f.interest_coverage > 10.0)  score -= 10;
    else if (f.interest_coverage >  5.0)  score -=  5;
  }
  if (f.current_ratio != null) {
    if      (f.current_ratio < 1.0)  score += 10;
    else if (f.current_ratio < 1.2)  score +=  4;
    else if (f.current_ratio > 2.5)  score -=  5;
  }

  score = Math.min(99, Math.max(2, Math.round(score)));

  const band = score >= 75 ? "VERY HIGH"
             : score >= 55 ? "HIGH"
             : score >= 35 ? "MEDIUM"
             : score >= 20 ? "LOW-MEDIUM"
             :               "LOW";

  const feature_importance = [
    { name: "litigation_count",    importance: 0.20, direction: (f.litigation_count||0)    > 1  ? "negative" : "positive" },
    { name: "debt_to_assets",      importance: 0.18, direction: f.debt_to_assets            > 0.4 ? "negative" : "positive" },
    { name: "npa_flag",            importance: 0.15, direction: (f.npa_flag||0)             > 0  ? "negative" : "positive" },
    { name: "profit_margin",       importance: 0.14, direction: f.profit_margin             < 0.05 ? "negative" : "positive" },
    { name: "ebitda_margin",       importance: 0.12, direction: f.ebitda_margin             < 0.12 ? "negative" : "positive" },
    { name: "sector_risk_score",   importance: 0.11, direction: (f.sector_risk_score||50)   > 55 ? "negative" : "positive" },
    { name: "cash_flow_ratio",     importance: 0.10, direction: f.cash_flow_ratio           < 0.5 ? "negative" : "positive" },
  ].sort((a,b) => b.importance - a.importance);

  return {
    risk_score: score,
    default_probability: Math.min(0.99, parseFloat((score / 100 * 1.05).toFixed(4))),
    risk_band: band,
    feature_importance,
  };
}

function buildRecommendation(ml, research, financials, graph, parsed) {
  const score  = ml.risk_score || 50;
  const sorted = [...financials].sort((a,b) => (b.year||0)-(a.year||0));
  const latest = sorted[0] || {};
  const revenue = latest.revenue || 500;
  const base    = Math.round(revenue * 0.12);

  let decision, limitMult, rateBase, tenor;
  if      (score >= 75) { decision = "REJECT";                  limitMult = 0;    rateBase = 0;     tenor = "0 months";  }
  else if (score >= 55) { decision = "CONDITIONAL APPROVE";     limitMult = 0.50; rateBase = 12.0;  tenor = "24 months"; }
  else if (score >= 35) { decision = "APPROVE WITH CONDITIONS"; limitMult = 0.75; rateBase = 10.25; tenor = "36 months"; }
  else                  { decision = "APPROVE";                  limitMult = 1.00; rateBase = 9.0;   tenor = "48 months"; }

  const conditions = [];
  const litCount = research.litigation_cases || research.litigation_count || 0;
  if (litCount > 3)                            conditions.push("Personal guarantee from all promoters");
  if ((graph.promoter_risk_score || 0) > 50)  conditions.push("Independent director on board required");
  if ((ml.default_probability || 0) > 0.08)   conditions.push("Quarterly financial covenant review");
  if (score >= 35 && score < 75)               conditions.push("Escrow of receivables from major contracts");
  if (score < 35)                              conditions.push("Standard documentation and KYC compliance");

  const latestAssets = latest.total_assets || latest.assets || 0;
  const latestLiab   = latest.total_liabilities || latest.liabilities || 0;
  const sectorRisk   = research.sector_risk_score || 50;
  const negNews      = research.negative_news_count || 0;

  return {
    decision,
    recommended_limit: decision === "REJECT" ? 0 : Math.max(10, Math.round(base * limitMult)),
    interest_rate:     decision === "REJECT" ? 0 : parseFloat((rateBase + score * 0.018).toFixed(2)),
    tenor,
    conditions,
    five_cs: {
      character:  Math.min(92, Math.max(8,  88 - litCount * 8  - negNews * 1.5 - (parsed?.npa_flag||0) * 25)),
      capacity:   Math.min(92, Math.max(8,  95 - Math.round(score * 0.78))),
      capital:    latestAssets > latestLiab && latestAssets > 0
                    ? Math.min(88, Math.round(((latestAssets - latestLiab) / latestAssets) * 100))
                    : Math.max(8, 50 - score * 0.3),
      collateral: Math.min(78, Math.max(18, 78 - score * 0.28)),
      conditions: Math.min(88, Math.max(8,  88 - sectorRisk * 0.5)),
    },
    explanation: `Risk score ${score}/100 (${ml.risk_band || "N/A"}) with default probability ${((ml.default_probability || 0) * 100).toFixed(1)}%.`,
  };
}

function buildNeutralFinancials() {
  return [2020,2021,2022,2023,2024].map((year,i) => ({
    year, revenue: [400,440,480,520,560][i], net_profit: [32,36,40,44,50][i],
    ebitda: [72,79,86,94,101][i], total_debt: [180,165,150,140,130][i],
    total_assets: [520,540,560,580,610][i], total_liabilities: [280,270,260,255,248][i],
    cash_flow: [46,51,56,61,66][i],
  }));
}

// ── Route handlers ─────────────────────────────────────────────────────────────
exports.startAnalysis = async (req, res) => {
  const { companyId, companyName } = req.body;
  if (!companyId) return res.status(400).json({ error: "companyId is required" });
  let name = companyName;
  if (!name) {
    try { const c = await Company.findById(companyId); name = c?.name || "Unknown"; } catch {}
  }
  try {
    const jobId = uuidv4();
    const job   = await queue.add({ companyId, companyName: name, jobId }, { attempts: 2, backoff: 5000 });
    const redis = getClient();
    await redis.set(`job:${jobId}`, JSON.stringify({ status: "queued", progress: 0, message: "Analysis queued" }), "EX", 3600);
    res.json({ jobId, queueJobId: job.id, message: "Analysis started" });
  } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getStatus = async (req, res) => {
  try {
    const redis = getClient();
    const data  = await redis.get(`job:${req.params.jobId}`);
    if (!data) return res.status(404).json({ error: "Job not found or expired" });
    res.json(JSON.parse(data));
  } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getResult = async (req, res) => {
  try {
    const result = await AnalysisResult.findOne({ companyId: req.params.companyId }).lean();
    if (!result) return res.status(404).json({ error: "No analysis found. Run analysis first." });
    res.json({ ...result, id: result._id });
  } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getRiskScore = async (req, res) => {
  try {
    const result = await AnalysisResult.findOne({ companyId: req.params.companyId })
      .select("mlResult recommendation").lean();
    if (!result) return res.status(404).json({ error: "No risk score found" });
    res.json({ ml_result: result.mlResult, recommendation: result.recommendation });
  } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getTimeline = async (req, res) => {
  try {
    const result = await AnalysisResult.findOne({ companyId: req.params.companyId })
      .select("timelineResult").lean();
    if (!result) return res.status(404).json({ error: "No timeline found" });
    res.json(result.timelineResult);
  } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getGraph = async (req, res) => {
  try {
    const result = await AnalysisResult.findOne({ companyId: req.params.companyId })
      .select("graphResult").lean();
    if (!result) return res.status(404).json({ error: "No graph found" });
    res.json(result.graphResult);
  } catch (err) { res.status(500).json({ error: err.message }); }
};
