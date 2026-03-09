import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import toast from "react-hot-toast";
import { companyAPI, documentAPI, analysisAPI } from "../services/api";
import useStore from "../store/useStore";

const STEPS = [
  "Document Extraction",
  "Research Agent",
  "Corporate Graph",
  "ML Risk Scoring",
  "CAM Generation"
];

export default function Dashboard() {
  const nav = useNavigate();

  const {
    selectedCompany,
    setCompany,
    isAnalyzing,
    setAnalyzing,
    analysisStep,
    setStep,
    analysisJob,
    setJob
  } = useStore();

  const [companies, setCompanies] = useState([]);
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({
    name: "",
    cin: "",
    sector: "Infrastructure & Construction",
    headquarters: "",
    founded_year: ""
  });

  const [polling, setPolling] = useState(null);

  useEffect(() => {
    companyAPI
      .list()
      .then((r) => setCompanies(r.data || []))
      .catch(() => {});
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: setFiles,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"]
    },
    maxFiles: 10
  });

  async function handleAnalyze() {
    if (!form.name.trim()) return toast.error("Enter company name");

    setAnalyzing(true);
    setStep(0);

    try {
      // Create company
      const compRes = await companyAPI.create(form);
      const company = compRes.data;

      // Normalise id: Mongoose returns _id, store both
      const companyNorm = { ...company, id: company._id || company.id };
      setCompany(companyNorm);
      setCompanies((prev) => [companyNorm, ...prev]);

      // Upload documents
      if (files.length > 0) {
        setStep(1);
        await documentAPI.upload(companyNorm._id, files);
      }

      // Start analysis
      setStep(1);
      const jobRes = await analysisAPI.start(companyNorm._id);
      setJob(jobRes.data);

      // Polling — statusRes.data IS the job status object directly
      const interval = setInterval(async () => {
        try {
          const statusRes = await analysisAPI.status(jobRes.data.jobId);
          const job = statusRes.data; // ← Fixed: was statusRes.data.job

          // Map backend message substrings → UI step index
          const msg = (job.message || job.step || "").toLowerCase();
          let stepIdx = Math.min(4, Math.ceil((job.progress || 0) / 20));
          if (msg.includes("extracting"))    stepIdx = 1;
          if (msg.includes("research"))      stepIdx = 2;
          if (msg.includes("graph"))         stepIdx = 2;
          if (msg.includes("ml") || msg.includes("scoring") || msg.includes("credit")) stepIdx = 3;
          if (msg.includes("timeline"))      stepIdx = 3;
          if (msg.includes("recommendation") || msg.includes("cam")) stepIdx = 4;
          if (msg.includes("complete"))      stepIdx = 5;

          setStep(stepIdx);

          if (job.status === "completed") {
            clearInterval(interval);
            setAnalyzing(false);
            setStep(5);
            toast.success("Analysis complete!");
            nav("/analysis");
          }

          if (job.status === "failed") {
            clearInterval(interval);
            setAnalyzing(false);
            toast.error("Analysis failed: " + (job.error || "Unknown error"));
          }
        } catch {}
      }, 2000);

      setPolling(interval);
    } catch (err) {
      setAnalyzing(false);
      toast.error("Failed to start analysis");
    }
  }

  const card = {
    background: "#050d1a",
    border: "1px solid #1e293b",
    borderRadius: 12,
    padding: "16px 20px",
    marginBottom: 16
  };

  return (
    <div className="fade-up">
      <div style={card}>
        <div
          style={{
            fontSize: 11,
            fontFamily: "monospace",
            color: "#64748b",
            letterSpacing: 2,
            marginBottom: 14
          }}
        >
          DOCUMENT INTELLIGENCE — UPLOAD & ANALYZE
        </div>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 2, minWidth: 280 }}>
            <div
              {...getRootProps()}
              style={{
                border: `2px dashed ${isDragActive ? "#3b82f6" : "#1e3a5f"}`,
                borderRadius: 10,
                padding: "24px",
                textAlign: "center",
                cursor: "pointer",
                marginBottom: 12
              }}
            >
              <input {...getInputProps()} />

              <div style={{ fontSize: 28 }}>📄</div>

              <div
                style={{
                  fontSize: 12,
                  color: "#64748b",
                  fontFamily: "monospace"
                }}
              >
                {files.length > 0
                  ? `${files.length} file(s) selected`
                  : "Drop financial reports"}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 10
              }}
            >
              {[
                { key: "name", placeholder: "Company Name *", span: 2 },
                { key: "cin", placeholder: "CIN (optional)" },
                { key: "sector", placeholder: "Sector" },
                { key: "headquarters", placeholder: "Headquarters" },
                { key: "founded_year", placeholder: "Founded Year" }
              ].map((f) => (
                <input
                  key={f.key}
                  value={form[f.key]}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, [f.key]: e.target.value }))
                  }
                  placeholder={f.placeholder}
                  style={{
                    gridColumn: f.span ? `span ${f.span}` : "auto",
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: "1px solid #1e3a5f",
                    background: "#0a1628",
                    color: "#e2e8f0",
                    fontSize: 11
                  }}
                />
              ))}
            </div>

            <button
              onClick={handleAnalyze}
              disabled={isAnalyzing}
              style={{
                width: "100%",
                padding: "11px",
                borderRadius: 8,
                border: "none",
                background: isAnalyzing
                  ? "#1e3a5f"
                  : "linear-gradient(135deg,#1d4ed8,#7c3aed)",
                color: "white",
                cursor: isAnalyzing ? "wait" : "pointer"
              }}
            >
              {isAnalyzing ? "⚡ ANALYZING…" : "⚡ RUN FULL ANALYSIS"}
            </button>
          </div>

          {/* Pipeline */}
          <div style={{ minWidth: 200 }}>
            {STEPS.map((s, i) => (
              <div key={i} style={{ padding: "6px 0", opacity: analysisStep >= i + 1 ? 1 : 0.3 }}>
                {s}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent companies */}
      {companies?.length > 0 && (
        <div style={card}>
          <div style={{ fontSize: 11, marginBottom: 12 }}>RECENT COMPANIES</div>

          {companies.slice(0, 5).map((c) => (
            <div
              key={c._id}
              onClick={() => {
                setCompany(c);
                nav("/analysis");
              }}
              style={{
                padding: "10px 14px",
                background: "#0a1628",
                borderRadius: 10,
                border: "1px solid #1e293b",
                marginBottom: 8
              }}
            >
              <div style={{ fontSize: 13, fontWeight: "bold" }}>
                {c?.name || "Unknown Company"}
              </div>

              <div style={{ fontSize: 10, color: "#64748b" }}>
                {c?.sector} • {c?.headquarters}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}