import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import useStore from "../store/useStore";

const nav = [
  { to: "/", label: "Dashboard", icon: "⬡" },
  { to: "/analysis", label: "Risk Analysis", icon: "◈" },
  { to: "/timeline", label: "Risk Timeline", icon: "◉" },
  { to: "/graph", label: "Corp. Graph", icon: "◎" },
  { to: "/cam", label: "CAM Report", icon: "▣" },
  { to: "/copilot", label: "✦ Copilot", icon: "✦" },
];

export default function Layout() {
  const { selectedCompany } = useStore();
  return (
    <div style={{ minHeight: "100vh", background: "#020810", color: "#e2e8f0" }}>
      {/* Header */}
      <header style={{ background: "linear-gradient(to right,#050d1a,#0a1628)", borderBottom: "1px solid #1e293b", padding: "10px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: "linear-gradient(135deg,#1d4ed8,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>⬡</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: "bold", fontFamily: "monospace", letterSpacing: 1 }}>INTELLI-CREDIT</div>
            <div style={{ fontSize: 9, color: "#475569", fontFamily: "monospace" }}>AI Corporate Credit Underwriting Platform</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {selectedCompany && (
            <div style={{ padding: "4px 12px", borderRadius: 20, background: "#0f172a", border: "1px solid #1e3a5f", fontSize: 11, fontFamily: "monospace", color: "#38bdf8" }}>
              {selectedCompany.name}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#22c55e", boxShadow: "0 0 6px #22c55e" }} />
            <span style={{ fontSize: 10, color: "#22c55e", fontFamily: "monospace" }}>LIVE</span>
          </div>
        </div>
      </header>
      {/* Nav */}
      <nav style={{ background: "#050d1a", borderBottom: "1px solid #1e293b", display: "flex", overflowX: "auto" }}>
        {nav.map(n => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"}
            style={({ isActive }) => ({
              padding: "10px 18px", fontSize: 12, textDecoration: "none", whiteSpace: "nowrap",
              color: isActive ? "#38bdf8" : "#64748b",
              borderBottom: isActive ? "2px solid #3b82f6" : "2px solid transparent",
              fontFamily: "monospace", fontWeight: isActive ? "bold" : "normal",
              transition: "color 0.2s",
            })}>
            {n.label}
          </NavLink>
        ))}
      </nav>
      {/* Content */}
      <main style={{ padding: "20px 24px", maxWidth: 1120, margin: "0 auto" }}>
        <Outlet />
      </main>
    </div>
  );
}
