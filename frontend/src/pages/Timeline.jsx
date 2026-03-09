import { useQuery } from "@tanstack/react-query";
import { riskAPI, analysisAPI } from "../services/api";
import useStore from "../store/useStore";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, BarChart, Bar, Cell
} from "recharts";

const TYPE_COLORS = { positive: "#22c55e", warning: "#f97316", negative: "#ef4444", critical: "#dc2626" };

export default function Timeline() {
  const { selectedCompany } = useStore();
  // ← Fixed: normalise _id vs id
  const companyId = selectedCompany?._id || selectedCompany?.id;

  // Primary: fetch stored timeline from analysis results
  const { data: timelineData, isLoading } = useQuery({
    queryKey: ["timeline", companyId],
    queryFn: () => riskAPI.timeline(companyId).then(r => r.data),
    enabled: !!companyId,
  });

  // Also fetch full results for financial trend data
  const { data: resultsData } = useQuery({
    queryKey: ["results", companyId],
    queryFn: () => analysisAPI.results(companyId).then(r => r.data),
    enabled: !!companyId,
  });

  if (!companyId) return (
    <div style={{ textAlign: "center", paddingTop: 80, color: "#64748b", fontFamily: "monospace" }}>
      No company selected. Go to Dashboard first.
    </div>
  );

  if (isLoading) return (
    <div style={{ textAlign: "center", paddingTop: 80, color: "#64748b", fontFamily: "monospace" }}>
      Loading timeline...
    </div>
  );

  const card  = { background: "#050d1a", border: "1px solid #1e293b", borderRadius: 12, padding: "16px 20px", marginBottom: 16 };
  const label = { fontSize: 11, fontFamily: "monospace", color: "#64748b", letterSpacing: 2, marginBottom: 12 };

  // ← Fixed: use timeline array from the stored analysis result
  // timelineData is the raw timelineResult object from MongoDB
  const rawTimeline = timelineData?.timeline || [];
  const trend       = timelineData?.trend || "stable";
  const warnings    = timelineData?.active_warnings || [];

  // Build chart-friendly arrays
  const signalData = rawTimeline.map(t => ({
    year:    t.year,
    signal:  t.signal_score,
    type:    t.event_type,
    revenue: t.metrics?.revenue  ?? 0,
    debt:    t.metrics?.debt     ?? 0,
    ebitda:  (t.metrics?.ebitda_margin ?? 0),
  }));

  // Revenue/Debt trend from results financials (if available)
  const financialTrend = (resultsData?.timelineResult?.timeline || rawTimeline).map(t => ({
    year:    t.year,
    revenue: t.metrics?.revenue ?? 0,
    debt:    t.metrics?.debt    ?? 0,
  }));

  const trendColor = trend === "improving" ? "#22c55e" : trend === "deteriorating" ? "#ef4444" : "#f97316";

  return (
    <div className="fade-up">
      {/* Summary banner */}
      {(rawTimeline.length > 0 || warnings.length > 0) && (
        <div style={{ ...card, background: "linear-gradient(135deg,#050d1a,#0a1f3d)", border: "1px solid #1e3a5f" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, fontFamily: "monospace", color: "#94a3b8" }}>OVERALL TREND</div>
              <div style={{ fontSize: 20, fontWeight: "bold", color: trendColor, fontFamily: "monospace", textTransform: "uppercase" }}>{trend}</div>
            </div>
            <div>
              <div style={{ fontSize: 13, fontFamily: "monospace", color: "#94a3b8" }}>CURRENT SIGNAL</div>
              <div style={{ fontSize: 20, fontWeight: "bold", color: trendColor, fontFamily: "monospace" }}>
                {timelineData?.current_signal ?? signalData[signalData.length - 1]?.signal ?? "—"}
                <span style={{ fontSize: 11, color: "#64748b" }}>/100</span>
              </div>
            </div>
            {warnings.length > 0 && (
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 11, color: "#ef4444", fontFamily: "monospace", marginBottom: 4 }}>⚠ ACTIVE WARNINGS</div>
                {warnings.map((w, i) => (
                  <div key={i} style={{ fontSize: 11, color: "#f97316" }}>→ {w}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div style={card}>
        <div style={label}>EARLY WARNING SYSTEM — RISK SIGNAL EVOLUTION</div>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>

          {/* Timeline events list */}
          <div style={{ flex: 1, minWidth: 260, position: "relative", paddingLeft: 28 }}>
            <div style={{ position: "absolute", left: 10, top: 0, bottom: 0, width: 2, background: "linear-gradient(to bottom,#22c55e,#ef4444)" }} />
            {signalData.length === 0 && (
              <div style={{ color: "#475569", fontSize: 12, fontFamily: "monospace" }}>
                No timeline data. Run analysis first.
              </div>
            )}
            {signalData.map((t, i) => {
              const c = TYPE_COLORS[t.type] || "#64748b";
              const signals = rawTimeline[i]?.signals || [];
              return (
                <div key={i} style={{ position: "relative", marginBottom: 22, paddingLeft: 18 }}>
                  <div style={{ position: "absolute", left: -4, top: 4, width: 14, height: 14, borderRadius: "50%", background: c, border: "2px solid #020810", boxShadow: `0 0 8px ${c}` }} />
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <span style={{ fontFamily: "monospace", fontSize: 12, color: c, fontWeight: "bold" }}>{t.year}</span>
                      <p style={{ margin: "2px 0 0", fontSize: 11, color: "#94a3b8" }}>
                        Rev: ₹{t.revenue}Cr · Debt: ₹{t.debt}Cr · EBITDA: {t.ebitda}%
                      </p>
                      {signals.map((s, j) => (
                        <p key={j} style={{ margin: "1px 0", fontSize: 10, color: "#f97316" }}>⚠ {s}</p>
                      ))}
                    </div>
                    <div style={{ textAlign: "right", minWidth: 50 }}>
                      <div style={{ fontSize: 13, fontFamily: "monospace", color: c, fontWeight: "bold" }}>{t.signal}</div>
                      <div style={{ fontSize: 9, color: "#475569" }}>signal</div>
                    </div>
                  </div>
                  <div style={{ marginTop: 5, height: 4, background: "#0f172a", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ width: `${t.signal}%`, height: "100%", background: `linear-gradient(to right, ${c}44, ${c})`, borderRadius: 4, transition: "width 1s" }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontSize: 10, color: "#475569", fontFamily: "monospace", marginBottom: 8 }}>RISK SIGNAL INTENSITY</div>
            <ResponsiveContainer width="100%" height={130}>
              <BarChart data={signalData}>
                <CartesianGrid stroke="#1e293b" />
                <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 9 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 9 }} domain={[0, 100]} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #1e293b", fontSize: 10 }} />
                <Bar dataKey="signal" radius={[3, 3, 0, 0]}>
                  {signalData.map((entry, i) => (
                    <Cell key={i} fill={TYPE_COLORS[entry.type] || "#f97316"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>

            <div style={{ fontSize: 10, color: "#475569", fontFamily: "monospace", marginTop: 14, marginBottom: 8 }}>REVENUE vs DEBT TREND</div>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={financialTrend}>
                <CartesianGrid stroke="#1e293b" />
                <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 9 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 9 }} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #1e293b", fontSize: 10 }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line type="monotone" dataKey="revenue" stroke="#22c55e" strokeWidth={2} dot={false} name="Revenue" />
                <Line type="monotone" dataKey="debt" stroke="#ef4444" strokeWidth={2} dot={false} name="Debt" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
