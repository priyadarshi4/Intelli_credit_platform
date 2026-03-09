import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { camAPI, analysisAPI } from "../services/api";
import useStore from "../store/useStore";
import toast from "react-hot-toast";

export default function CAMReport() {
  const { selectedCompany } = useStore();
  const companyId = selectedCompany?._id || selectedCompany?.id;
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);

  const { data: resultsData } = useQuery({
    queryKey: ["results", companyId],
    queryFn: () => analysisAPI.results(companyId).then(r => r.data),
    enabled: !!companyId,
  });

  async function generate() {
    setGenerating(true);
    try {
      await camAPI.generate(companyId);
      setGenerated(true);
      toast.success("CAM Report generated!");
    } catch { toast.error("Generation failed"); }
    setGenerating(false);
  }

  if (!companyId) return <div style={{ textAlign:"center", paddingTop:80, color:"#64748b", fontFamily:"monospace" }}>No company selected.</div>;

  const rec = resultsData?.recommendation;
  const risk = resultsData?.mlResult;
  const card = { background: "#050d1a", border: "1px solid #1e293b", borderRadius: 12, padding: "20px 24px", marginBottom: 16 };

  return (
    <div className="fade-up">
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 11, fontFamily: "monospace", color: "#64748b", letterSpacing: 2 }}>CREDIT APPRAISAL MEMORANDUM GENERATOR</div>
          <div style={{ display: "flex", gap: 8 }}>
            {generated && (
              <>
                <a href={camAPI.downloadPDF(companyId)} target="_blank" style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #1e3a5f", background: "#0a1628", color: "#38bdf8", cursor: "pointer", fontSize: 11, fontFamily: "monospace", textDecoration: "none" }}>⬇ PDF</a>
                <a href={camAPI.downloadDOCX(companyId)} target="_blank" style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #1e3a5f", background: "#0a1628", color: "#38bdf8", cursor: "pointer", fontSize: 11, fontFamily: "monospace", textDecoration: "none" }}>⬇ DOCX</a>
              </>
            )}
            <button onClick={generate} disabled={generating}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: generating ? "#1e3a5f" : "linear-gradient(135deg,#1d4ed8,#7c3aed)", color: "white", cursor: generating ? "wait" : "pointer", fontSize: 11, fontFamily: "monospace" }}>
              {generating ? "Generating…" : "⚡ Generate CAM"}
            </button>
          </div>
        </div>

        {/* Preview */}
        <div style={{ fontFamily: "Georgia, serif" }}>
          <div style={{ textAlign: "center", borderBottom: "2px solid #334155", paddingBottom: 16, marginBottom: 20 }}>
            <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace", letterSpacing: 3, marginBottom: 4 }}>CREDIT APPRAISAL MEMORANDUM</div>
            <div style={{ fontSize: 20, fontWeight: "bold" }}>{selectedCompany?.name}</div>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 4, fontFamily: "monospace" }}>CAM Ref: IC-{new Date().getFullYear()}-{selectedCompany?.name?.slice(0,3).toUpperCase()}-AUTO | {new Date().toLocaleDateString("en-IN")} | Confidential</div>
          </div>

          {rec && risk && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginBottom: 20 }}>
              {[["Proposed Limit", `₹${rec.recommended_limit} Cr`, "#3b82f6"], ["Risk Score", `${risk.risk_score}/100`, "#f97316"], ["Decision", rec.decision, rec.decision?.includes("APPROVE") ? "#22c55e" : "#ef4444"]].map(([l,v,c]) => (
                <div key={l} style={{ padding: "12px 14px", background: "#0a1628", borderRadius: 8, border: `1px solid ${c}33`, textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: "bold", color: c, fontFamily: "monospace" }}>{v}</div>
                  <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{l}</div>
                </div>
              ))}
            </div>
          )}

          {[
            ["1. Company Overview", `${selectedCompany?.name} (CIN: ${selectedCompany?.cin || "N/A"}) is a ${selectedCompany?.sector || "N/A"} company founded in ${selectedCompany?.founded || selectedCompany?.founded_year || "N/A"} headquartered in ${selectedCompany?.headquarters || "N/A"} with approximately ${selectedCompany?.employees || "N/A"} employees.`],
            ["2. Financial Analysis", risk ? `Risk band: ${risk.risk_band}. Default probability: ${(risk.default_probability*100).toFixed(1)}%. Full financial trend analysis available in the detailed report.` : "Run analysis to populate financial data."],
            ["3. Research Findings", resultsData?.research ? `Litigation cases identified: ${resultsData.research.litigation_count}. Negative news items: ${resultsData.research.negative_news_count}. Sector risk score: ${resultsData.research.sector_risk_score}/100.` : "Run analysis to populate research data."],
            ["4. Risk Score & Analysis", risk ? `ML Credit Model assigns Risk Score: ${risk.risk_score}/100 (${risk.risk_band}). Default probability: ${(risk.default_probability*100).toFixed(1)}%.` : "Run analysis to see risk score."],
            ["5. Recommendation", rec ? `Decision: ${rec.decision}. Credit limit: ₹${rec.recommended_limit} Cr at ${rec.interest_rate}% p.a. for ${rec.tenor_months} months. ${rec.explanation || ""}` : "Run analysis to see recommendation."],
          ].map(([h, c]) => (
            <div key={h} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: "bold", color: "#3b82f6", fontFamily: "monospace", marginBottom: 6, borderLeft: "3px solid #3b82f6", paddingLeft: 8 }}>{h}</div>
              <p style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7, margin: 0, paddingLeft: 11 }}>{c}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
