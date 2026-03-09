import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { graphAPI } from "../services/api";
import useStore from "../store/useStore";
import toast from "react-hot-toast";

const NODE_COLORS = {
  company: "#3b82f6", director: "#06b6d4", subsidiary: "#6366f1",
  shareholder: "#f59e0b", promoter: "#8b5cf6", bank: "#22c55e", legalcase: "#ef4444"
};

export default function GraphView() {
  const { selectedCompany } = useStore();
  const companyId = selectedCompany?._id || selectedCompany?.id;
  const [hovered, setHovered] = useState(null);
  const [building, setBuilding] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ["graph", companyId],
    queryFn: () => graphAPI.get(companyId).then(r => r.data),
    enabled: !!companyId,
  });

  async function buildGraph() {
    setBuilding(true);
    try {
      await graphAPI.build(companyId);
      await refetch();
      toast.success("Graph built successfully");
    } catch { toast.error("Failed to build graph (check Neo4j)"); }
    setBuilding(false);
  }

  if (!companyId) return <div style={{ textAlign:"center", paddingTop:80, color:"#64748b", fontFamily:"monospace" }}>No company selected.</div>;

  const nodes = data?.nodes || [];
  const edges = data?.edges || [];
  const W = 700, H = 400;
  const card = { background: "#050d1a", border: "1px solid #1e293b", borderRadius: 12, padding: "16px 20px", marginBottom: 16 };

  // Position nodes in a circle layout
  const positionedNodes = nodes.map((n, i) => ({
    ...n,
    x: W/2 + Math.cos((i / nodes.length) * 2 * Math.PI) * (W * 0.35),
    y: H/2 + Math.sin((i / nodes.length) * 2 * Math.PI) * (H * 0.38),
    color: NODE_COLORS[(n.type || "company").toLowerCase()] || "#64748b",
    displayLabel: (n.label || n.name || n.id || "").toString().slice(0, 22),
  }));

  return (
    <div className="fade-up">
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 11, fontFamily: "monospace", color: "#64748b", letterSpacing: 2 }}>CORPORATE RELATIONSHIP GRAPH — Neo4j</div>
          <button onClick={buildGraph} disabled={building}
            style={{ padding: "7px 16px", borderRadius: 8, border: "1px solid #1e3a5f", background: building ? "#1e3a5f" : "#0a1628", color: "#38bdf8", cursor: building ? "wait" : "pointer", fontSize: 11, fontFamily: "monospace" }}>
            {building ? "Building..." : "⟳ Build Graph"}
          </button>
        </div>

        {nodes.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 0", color: "#475569", fontFamily: "monospace" }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>◎</div>
            <div style={{ fontSize: 12 }}>No graph data. Click "Build Graph" to create the corporate network in Neo4j.</div>
          </div>
        ) : (
          <div style={{ background: "#020810", borderRadius: 10, overflow: "hidden" }}>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%" }}>
              <defs>
                <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L8,3 z" fill="#334155" />
                </marker>
              </defs>
              {edges.map((e, i) => {
                const fn = positionedNodes.find(n => n.id === e.from || n.identity === e.from);
                const tn = positionedNodes.find(n => n.id === e.to || n.identity === e.to);
                if (!fn || !tn) return null;
                return (
                  <g key={i}>
                    <line x1={fn.x} y1={fn.y} x2={tn.x} y2={tn.y} stroke="#1e3a5f" strokeWidth="1.5" markerEnd="url(#arr)" opacity="0.7" />
                    <text x={(fn.x+tn.x)/2} y={(fn.y+tn.y)/2-4} textAnchor="middle" fill="#334155" fontSize="8" fontFamily="monospace">{e.label || e.type}</text>
                  </g>
                );
              })}
              {positionedNodes.map((n) => (
                <g key={n.id} onMouseEnter={() => setHovered(n.id)} onMouseLeave={() => setHovered(null)} style={{ cursor: "pointer" }}>
                  <circle cx={n.x} cy={n.y} r={hovered === n.id ? 18 : 14} fill={n.color} opacity="0.15" />
                  <circle cx={n.x} cy={n.y} r={hovered === n.id ? 10 : 7} fill={n.color} opacity="0.9" />
                  {hovered === n.id && (
                    <>
                      <rect x={n.x - 60} y={n.y - 38} width="120" height="22" rx="4" fill="#0a1628" stroke={n.color} strokeWidth="0.8" opacity="0.95" />
                      <text x={n.x} y={n.y - 23} textAnchor="middle" fill={n.color} fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                        {n.displayLabel}
                      </text>
                    </>
                  )}
                  <text x={n.x} y={n.y + 22} textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                    {n.displayLabel}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}

        {/* Legend */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
          {Object.entries(NODE_COLORS).map(([type, color]) => (
            <div key={type} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
              <span style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace" }}>{type.charAt(0).toUpperCase()+type.slice(1)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
