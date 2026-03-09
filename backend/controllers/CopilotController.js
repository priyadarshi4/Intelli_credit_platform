const Anthropic      = require("@anthropic-ai/sdk");
const axios          = require("axios");

const Company        = require("../models/Company");
const AnalysisResult = require("../models/AnalysisResult");
const FinancialData  = require("../models/FinancialData");
const CopilotHistory = require("../models/CopilotHistory");

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

async function callOllama(prompt) {
  try {
    const res = await axios.post(
      "http://host.docker.internal:11434/api/generate",
      {
        model: "gemma:2b",
        prompt: prompt,
        stream: false
      }
    );

    return res.data.response;

  } catch (err) {
    console.error("Ollama fallback failed:", err.message);
    return "AI service unavailable.";
  }
}

exports.chat = async (req, res) => {
  const { message, companyId, conversationHistory = [] } = req.body;

  if (!message)   return res.status(400).json({ error: "message is required" });
  if (!companyId) return res.status(400).json({ error: "companyId is required" });

  try {

    const [company, analysis, financials] = await Promise.all([
      Company.findById(companyId).lean(),
      AnalysisResult.findOne({ companyId }).lean(),
      FinancialData.find({ companyId })
        .sort({ fiscalYear: -1 })
        .limit(5)
        .lean()
    ]);

    const systemPrompt = `You are an expert AI Credit Copilot for the Intelli-Credit platform.

COMPANY: ${JSON.stringify(company || {})}
FINANCIALS (last 5 yrs): ${JSON.stringify(financials)}
ML RISK RESULT: ${JSON.stringify(analysis?.mlResult || {})}
RESEARCH: ${JSON.stringify(analysis?.researchResult || {})}
RECOMMENDATION: ${JSON.stringify(analysis?.recommendation || {})}
GRAPH INTELLIGENCE: ${JSON.stringify(analysis?.graphResult || {})}

Rules:
- Use financial numbers from context
- Use professional credit analysis language
- Flag risks with ⚠ and positives with ✓`;

    const messages = [
      ...conversationHistory.slice(-10).map(m => ({
        role: m.role,
        content: m.content
      })),
      { role: "user", content: message }
    ];

    let reply;

    try {

      // 🔵 Try Anthropic first
      const response = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 1024,
        system: systemPrompt,
        messages
      });

      reply = response.content[0].text;

    } catch (err) {

      console.warn("Anthropic failed → switching to Ollama");

      const ollamaPrompt = systemPrompt + "\n\nUser Question:\n" + message;

      reply = await callOllama(ollamaPrompt);
    }

    CopilotHistory.create({
      companyId,
      userMessage: message,
      assistantMessage: reply
    }).catch(() => {});

    res.json({ reply });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const rows = await CopilotHistory.find({
      companyId: req.params.companyId
    })
      .sort({ createdAt: 1 })
      .limit(50)
      .lean();

    const history = rows.flatMap(r => [
      { role: "user", content: r.userMessage },
      { role: "assistant", content: r.assistantMessage }
    ]);

    res.json(history);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.clearHistory = async (req, res) => {
  try {
    await CopilotHistory.deleteMany({
      companyId: req.params.companyId
    });

    res.json({ message: "History cleared" });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};