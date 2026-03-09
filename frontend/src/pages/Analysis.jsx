import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { riskAPI, analysisAPI } from "../services/api";
import useStore from "../store/useStore";
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, LineChart, Line, CartesianGrid, Legend
} from "recharts";

function GaugeChart({ score }) {
  const color = score >= 75 ? "#ef4444" : score >= 55 ? "#f97316" : score >= 35 ? "#eab308" : "#22c55e";
  const angle = (score / 100) * 180 - 90;
  const r = 80, cx = 110, cy = 110;
  const rad = d => d * Math.PI / 180;
  const px = (a, radius) => ({ x: cx + radius * Math.cos(rad(a - 90)), y: cy + radius * Math.sin(rad(a - 90)) });
  const np = px(angle, r - 10);
  return (
    <svg viewBox="0 0 220 130" style={{ width: "100%", maxWidth: 260, display: "block", margin: "0 auto" }}>
      <path d={`M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}`} fill="none" stroke="#1e293b" strokeWidth="18" />
      {[["#22c55e",0,60],["#eab308",60,120],["#f97316",120,150],["#ef4444",150,180]].map(([c,s,e]) => (
        <path key={s} d={`M ${px(s-90,r).x} ${px(s-90,r).y} A ${r} ${r} 0 0 1 ${px(e-90,r).x} ${px(e-90,r).y}`} fill="none" stroke={c} strokeWidth="18" opacity="0.7" />
      ))}
      <line x1={cx} y1={cy} x2={np.x} y2={np.y} stroke={color} strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="5" fill={color} />
      <text x={cx} y={cy+22} textAnchor="middle" fill={color} fontSize="28" fontWeight="bold" fontFamily="monospace">{score}</text>
      <text x={cx} y={cy+36} textAnchor="middle" fill="#94a3b8" fontSize="9">RISK SCORE</text>
    </svg>
  );
}

export default function Analysis() {
  const { selectedCompany } = useStore();
  // ← Fixed: Mongoose returns _id, normalise
  const companyId = selectedCompany?._id || selectedCompany?.id;

  const { data: riskData, isLoading: riskLoading } = useQuery({
    queryKey: ["risk", companyId],
    queryFn: () => riskAPI.report(companyId).then(r => r.data),
    enabled: !!companyId,
    refetchInterval: false,
  });

  const { data: resultsData, isLoading: resultsLoading } = useQuery({
    queryKey: ["results", companyId],
    queryFn: () => analysisAPI.results(companyId).then(r => r.data),
    enabled: !!companyId,
    refetchInterval: false,
  });

  if (!companyId) return (
    <div style={{ textAlign: "center", paddingTop: 80 }}>
      <div style={{ fontSize: 40, marginBottom: 12 }}>◈</div>
      <div style={{ fontSize: 14, color: "#64748b", fontFamily: "monospace" }}>No company selected. Go to Dashboard to run an analysis.</div>
    </div>
  );

  if (riskLoading || resultsLoading) return (
    <div style={{ textAlign: "center", paddingTop: 80, color: "#64748b", fontFamily: "monospace" }}>Loading analysis...</div>
  );

  // ← Fixed: correct field names from backend response
  const risk     = riskData?.ml_result     || resultsData?.mlResult     || null;
  const rec      = riskData?.recommendation || resultsData?.recommendation || null;
  const research = riskData?.research       || resultsData?.researchResult || null;
  const graph    = riskData?.graph          || resultsData?.graphResult    || {};

  const features = risk?.feature_importance || [];
  const fiveCs   = rec?.five_cs
    ? Object.entries(rec.five_cs).map(([k,v]) => ({
        subject: k.charAt(0).toUpperCase() + k.slice(1),
        score: v, fullMark: 100
      }))
    : [];

  const chartColor = s => s >= 75 ? "#ef4444" : s >= 55 ? "#f97316" : s >= 35 ? "#eab308" : "#22c55e";

  const card  = { background: "#050d1a", border: "1px solid #1e293b", borderRadius: 12, padding: "16px 20px", marginBottom: 16 };
  const label = { fontSize: 11, fontFamily: "monospace", color: "#64748b", letterSpacing: 2, marginBottom: 12 };

  return (
    <div className="fade-up">
      {/* Company header */}
      {selectedCompany && (
        <div style={{ ...card, background: "linear-gradient(135deg,#050d1a,#0a1f3d)", border: "1px solid #1e3a5f", marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
            <div>
              <div style={{ fontSize: 20, fontWeight: "bold" }}>{selectedCompany.name}</div>
              <div style={{ fontSize: 11, color: "#64748b", fontFamily: "monospace", marginTop: 4 }}>
                {[selectedCompany.cin, selectedCompany.sector, selectedCompany.headquarters].filter(Boolean).join(" • ")}
              </div>
            </div>
            {risk && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <div style={{ padding: "5px 14px", borderRadius: 20, background: chartColor(risk.risk_score)+"22", border: `1px solid ${chartColor(risk.risk_score)}`, fontSize: 11, fontFamily: "monospace", color: chartColor(risk.risk_score) }}>
                  {risk.risk_band}
                </div>
                {rec && (
                  <div style={{ padding: "5px 14px", borderRadius: 20, background: rec.decision?.includes("APPROVE") ? "#22c55e22" : "#ef444422", border: `1px solid ${rec.decision?.includes("APPROVE") ? "#22c55e" : "#ef4444"}`, fontSize: 11, fontFamily: "monospace", color: rec.decision?.includes("APPROVE") ? "#22c55e" : "#ef4444" }}>
                    {rec.decision}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* Risk Gauge */}
        <div style={card}>
          <div style={label}>RISK GAUGE</div>
          {risk ? (
            <>
              <GaugeChart score={risk.risk_score} />
              <div style={{ textAlign: "center", marginTop: 8 }}>
                <div style={{ fontSize: 12, color: "#94a3b8", fontFamily: "monospace" }}>
                  Default Prob: {((risk.default_probability || 0) * 100).toFixed(1)}%
                </div>
                <div style={{ fontSize: 11, color: chartColor(risk.risk_score), fontFamily: "monospace", marginTop: 4 }}>
                  {risk.risk_band}
                </div>
              </div>
            </>
          ) : (
            <div style={{ color: "#475569", fontSize: 12 }}>Run analysis to see risk score</div>
          )}
        </div>

        {/* Five Cs */}
        <div style={card}>
          <div style={label}>FIVE Cs OF CREDIT</div>
          {fiveCs.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <RadarChart data={fiveCs}>
                <PolarGrid stroke="#1e293b" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: "#64748b", fontSize: 11, fontFamily: "monospace" }} />
                <Radar dataKey="score" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ color: "#475569", fontSize: 12 }}>Run analysis to see Five Cs assessment</div>
          )}
        </div>
      </div>

      {/* Feature importance */}
      {features.length > 0 && (
        <div style={card}>
          <div style={label}>ML FEATURE IMPORTANCE (XGBoost)</div>
          {features.slice(0, 6).map((f, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 11, color: "#94a3b8", fontFamily: "monospace" }}>{f.name}</span>
                <span style={{ fontSize: 11, fontFamily: "monospace", color: f.direction === "negative" ? "#ef4444" : "#22c55e" }}>
                  {(f.importance * 100).toFixed(1)}%
                </span>
              </div>
              <div style={{ height: 5, background: "#0f172a", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ width: `${Math.min(f.importance * 100 * 5, 100)}%`, height: "100%", background: f.direction === "negative" ? "linear-gradient(to right,#ef444433,#ef4444)" : "linear-gradient(to right,#22c55e33,#22c55e)", borderRadius: 3, transition: "width 1s" }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Research summary */}
      {research && (
        <div style={card}>
          <div style={label}>RESEARCH INTELLIGENCE</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10 }}>
            {[
              ["Litigation Cases",    research.litigation_count ?? research.litigation_cases ?? 0, research.litigation_count > 5 ? "#ef4444" : "#22c55e"],
              ["Negative News",       research.negative_news_count ?? 0,                           research.negative_news_count > 10 ? "#ef4444" : "#f97316"],
              ["Sector Risk Score",   `${research.sector_risk_score ?? 0}/100`,                   research.sector_risk_score > 60 ? "#ef4444" : "#eab308"],
              ["Promoter Mentions",   research.promoter_mentions ?? 0,                             "#94a3b8"],
            ].map(([lbl, val, col]) => (
              <div key={lbl} style={{ background: "#0a1628", borderRadius: 8, padding: "10px 12px", border: "1px solid #1e293b" }}>
                <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace" }}>{lbl}</div>
                <div style={{ fontSize: 18, fontWeight: "bold", color: col, fontFamily: "monospace", marginTop: 3 }}>{val}</div>
              </div>
            ))}
          </div>
          {research.sector_analysis?.key_risks?.length > 0 && (
            <div style={{ marginTop: 12, fontSize: 11, color: "#94a3b8" }}>
              <span style={{ color: "#64748b", fontFamily: "monospace" }}>KEY SECTOR RISKS: </span>
              {research.sector_analysis.key_risks.join(" · ")}
            </div>
          )}
        </div>
      )}

      {/* Recommendation */}
      {rec && (
        <div style={{ ...card, border: `1px solid ${rec.decision?.includes("APPROVE") ? "#22c55e44" : "#ef444444"}` }}>
          <div style={label}>AI RECOMMENDATION</div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 8, background: rec.decision?.includes("APPROVE") ? "#22c55e22" : "#ef444422", border: `1px solid ${rec.decision?.includes("APPROVE") ? "#22c55e" : "#ef4444"}`, marginBottom: 12 }}>
                <span style={{ fontSize: 14, fontWeight: "bold", color: rec.decision?.includes("APPROVE") ? "#22c55e" : "#ef4444", fontFamily: "monospace" }}>
                  {rec.decision}
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  ["Credit Limit",   `₹${rec.recommended_limit ?? 0} Cr`],
                  ["Interest Rate",  `${rec.interest_rate ?? "N/A"}% p.a.`],
                  ["Tenor",          rec.tenor || `${rec.tenor_months ?? "N/A"} months`],  // ← Fixed
                  ["Risk Band",      risk?.risk_band || "N/A"],
                ].map(([l, v]) => (
                  <div key={l} style={{ padding: "8px 12px", background: "#0a1628", borderRadius: 8, border: "1px solid #1e293b" }}>
                    <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace" }}>{l}</div>
                    <div style={{ fontSize: 14, fontWeight: "bold", fontFamily: "monospace" }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontSize: 10, color: "#475569", fontFamily: "monospace", marginBottom: 8 }}>CONDITIONS</div>
              {(Array.isArray(rec.conditions) ? rec.conditions : []).map((c, i) => (
                <div key={i} style={{ display: "flex", gap: 6, marginBottom: 5, fontSize: 11, color: "#94a3b8" }}>
                  <span style={{ color: "#f97316" }}>→</span><span>{c}</span>
                </div>
              ))}
              {rec.explanation && (
                <p style={{ fontSize: 11, color: "#64748b", marginTop: 8 }}>{rec.explanation}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {!risk && !rec && (
        <div style={{ ...card, textAlign: "center", padding: 40 }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⚡</div>
          <div style={{ fontSize: 13, color: "#64748b", fontFamily: "monospace" }}>No analysis results yet.</div>
          <div style={{ fontSize: 11, color: "#475569", marginTop: 6 }}>Go to Dashboard and run an analysis first.</div>
        </div>
      )}
    </div>
  );
}
