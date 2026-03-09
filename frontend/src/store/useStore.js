import { create } from "zustand";

// Persist selectedCompany to sessionStorage so page refresh doesn't lose context
function loadCompany() {
  try { return JSON.parse(sessionStorage.getItem("ic_company") || "null"); }
  catch { return null; }
}

const useStore = create((set) => ({
  selectedCompany: loadCompany(),
  analysisJob:     null,
  isAnalyzing:     false,
  analysisStep:    0,
  results:         null,

  setCompany: (c) => {
    // Normalise: always store both id and _id so all pages can use either
    const norm = c ? { ...c, id: c._id || c.id, _id: c._id || c.id } : null;
    try { sessionStorage.setItem("ic_company", JSON.stringify(norm)); } catch {}
    set({ selectedCompany: norm });
  },
  setJob:       (j) => set({ analysisJob: j }),
  setAnalyzing: (v) => set({ isAnalyzing: v }),
  setStep:      (s) => set({ analysisStep: s }),
  setResults:   (r) => set({ results: r }),
  reset:        ()  => set({ analysisJob: null, isAnalyzing: false, analysisStep: 0, results: null }),
}));

export default useStore;
