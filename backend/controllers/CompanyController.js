const Company        = require("../models/Company");
const AnalysisResult = require("../models/AnalysisResult");

exports.list = async (req, res) => {
  try {
    const companies = await Company.find().sort({ createdAt: -1 }).limit(100).lean();
    // Attach analysis status
    const ids = companies.map(c => c._id);
    const analyses = await AnalysisResult.find({ companyId: { $in: ids } })
      .select("companyId status updatedAt").lean();
    const statusMap = {};
    analyses.forEach(a => { statusMap[a.companyId.toString()] = { status: a.status, updatedAt: a.updatedAt }; });
    const result = companies.map(c => ({
      ...c,
      id: c._id,
      analysis_status: statusMap[c._id.toString()]?.status || null,
      last_analyzed:   statusMap[c._id.toString()]?.updatedAt || null,
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.create = async (req, res) => {
  const { name, cin, sector, founded, founded_year, headquarters, employees, credit_rating, creditRating } = req.body;
  if (!name) return res.status(400).json({ error: "Company name is required" });
  try {
    const company = await Company.create({
      name:         name.trim(),
      cin:          cin          || null,
      sector:       sector       || null,
      founded:      (founded || founded_year) ? parseInt(founded || founded_year) : null,
      headquarters: headquarters || null,
      employees:    employees    ? parseInt(employees) : null,
      creditRating: credit_rating || creditRating || null,
    });
    res.status(201).json({ ...company.toObject(), id: company._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) return res.status(404).json({ error: "Company not found" });
    res.json({ ...company, id: company._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.update = async (req, res) => {
  const { name, cin, sector, founded, headquarters, employees, credit_rating } = req.body;
  try {
    const company = await Company.findByIdAndUpdate(
      req.params.id,
      { name, cin, sector, founded: founded ? parseInt(founded) : null,
        headquarters, employees: employees ? parseInt(employees) : null,
        creditRating: credit_rating },
      { new: true, runValidators: true }
    ).lean();
    if (!company) return res.status(404).json({ error: "Company not found" });
    res.json({ ...company, id: company._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    await Company.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
