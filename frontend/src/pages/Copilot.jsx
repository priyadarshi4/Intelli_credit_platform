import { useState, useRef, useEffect } from "react";
import { copilotAPI } from "../services/api";
import useStore from "../store/useStore";
import toast from "react-hot-toast";

const QUICK = ["Why is the risk score high?", "What loan amount is safe?", "Show litigation history", "What if revenue drops 20%?", "Explain the Five Cs assessment"];

export default function Copilot() {
  const { selectedCompany } = useStore();
  const companyId = selectedCompany?.id;
  const [messages, setMessages] = useState([{ role: "assistant", content: "Hello! I'm your AI Credit Copilot. I can answer questions about this credit application using RAG over the analyzed data. Select a company first or ask me anything." }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  useEffect(() => {
    if (companyId) {
      copilotAPI.history(companyId).then(r => {
        if (r.data.messages?.length) setMessages(r.data.messages.map(m => ({ role: m.role, content: m.content })));
      }).catch(() => {});
    }
  }, [companyId]);

  async function send(q) {
    const text = q || input.trim();
    if (!text) return;
    if (!companyId) { toast.error("Select a company first"); return; }
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    try {
      const r = await copilotAPI.chat(companyId, text);
      setMessages(prev => [...prev, { role: "assistant", content: r.data.reply }]);
    } catch { setMessages(prev => [...prev, { role: "assistant", content: "Error getting response. Check API connection." }]); }
    setLoading(false);
  }

  return (
    <div style={{ background: "#050d1a", border: "1px solid #1e293b", borderRadius: 12, overflow: "hidden", minHeight: 560, display: "flex", flexDirection: "column" }} className="fade-up">
      {/* Header */}
      <div style={{ padding: "14px 20px", borderBottom: "1px solid #1e293b", display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg,#1d4ed8,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>✦</div>
        <div>
          <div style={{ fontSize: 13, fontWeight: "bold", fontFamily: "monospace" }}>AI Credit Copilot</div>
          <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace" }}>RAG-powered • {selectedCompany ? selectedCompany.name : "No company selected"} • Powered by Claude</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          {["RAG: ACTIVE", "VECTOR DB: CHROMA"].map(t => (
            <div key={t} style={{ padding: "2px 8px", borderRadius: 12, background: "#1e3a5f22", color: "#38bdf8", border: "1px solid #1e3a5f44", fontSize: 9, fontFamily: "monospace" }}>{t}</div>
          ))}
        </div>
      </div>

      {/* Quick questions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "10px 16px", borderBottom: "1px solid #0f172a" }}>
        {QUICK.map(q => (
          <button key={q} onClick={() => send(q)}
            style={{ fontSize: 10, padding: "4px 10px", borderRadius: 20, border: "1px solid #1e3a5f", background: "#0a1628", color: "#38bdf8", cursor: "pointer", fontFamily: "monospace", transition: "all 0.2s" }}
            onMouseOver={e => e.target.style.background="#1e3a5f"} onMouseOut={e => e.target.style.background="#0a1628"}>
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: 12 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
            <div style={{
              maxWidth: "85%", padding: "10px 14px",
              borderRadius: m.role === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
              background: m.role === "user" ? "linear-gradient(135deg,#1d4ed8,#2563eb)" : "#0f172a",
              border: m.role === "assistant" ? "1px solid #1e293b" : "none",
              fontSize: 12, color: "#e2e8f0", lineHeight: 1.65,
            }}>
              {m.role === "assistant" && (
                <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 6 }}>
                  <div style={{ width: 16, height: 16, borderRadius: "50%", background: "linear-gradient(135deg,#3b82f6,#8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8 }}>✦</div>
                  <span style={{ fontSize: 9, color: "#3b82f6", fontWeight: "bold", fontFamily: "monospace" }}>CREDIT COPILOT</span>
                </div>
              )}
              <span style={{ whiteSpace: "pre-wrap" }}>{m.content}</span>
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: "flex", gap: 5, padding: "10px 14px", background: "#0f172a", borderRadius: "16px 16px 16px 4px", border: "1px solid #1e293b", width: "fit-content" }}>
            {[0,1,2].map(i => <div key={i} className="pulse-dot" style={{ width: 6, height: 6, borderRadius: "50%", background: "#3b82f6", animationDelay: `${i*0.2}s` }} />)}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ padding: "10px 16px", borderTop: "1px solid #1e293b", display: "flex", gap: 8 }}>
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()}
          placeholder="Ask about this credit application..."
          style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: "1px solid #1e3a5f", background: "#0a1628", color: "#e2e8f0", fontSize: 12, outline: "none" }} />
        <button onClick={() => send()}
          style={{ padding: "10px 16px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#1d4ed8,#7c3aed)", color: "white", cursor: "pointer", fontSize: 14 }}>
          ↑
        </button>
      </div>
    </div>
  );
}
