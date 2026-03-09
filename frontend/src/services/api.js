import axios from "axios";
import toast from "react-hot-toast";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3001",
  timeout: 60000
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    toast.error(err.response?.data?.error || "Request failed");
    return Promise.reject(err);
  }
);

/* ---------------------- Companies ---------------------- */

export const companyAPI = {
  list: () => api.get("/api/companies"),
  create: (data) => api.post("/api/companies", data),
  get: (id) => api.get(`/api/companies/${id}`)
};

/* ---------------------- Documents ---------------------- */

export const documentAPI = {
  upload: (companyId, files) => {
    const form = new FormData();

    files.forEach((f) => form.append("files", f)); // backend expects "files"
    form.append("companyId", companyId);

    return api.post("/api/documents/upload", form, {
      headers: { "Content-Type": "multipart/form-data" }
    });
  },

  list: (companyId) => api.get(`/api/documents/${companyId}`)
};

/* ---------------------- Analysis ---------------------- */

export const analysisAPI = {
  start: (companyId) =>
    api.post("/api/analysis/start", { companyId }),

  status: (jobId) =>
    api.get(`/api/analysis/${jobId}/status`),

  results: (companyId) =>
    api.get(`/api/analysis/${companyId}/result`)
};

/* ---------------------- Risk ---------------------- */

export const riskAPI = {
  report: (companyId) =>
    api.get(`/api/risk/${companyId}`),

  timeline: (companyId) =>
    api.get(`/api/risk/${companyId}/timeline`),

  features: (companyId) =>
    api.get(`/api/risk/${companyId}/features`)
};

/* ---------------------- CAM Report ---------------------- */

export const camAPI = {
  generate: (companyId) =>
    api.post(`/api/cam/generate/${companyId}`),

  downloadPDF: (companyId) =>
    `${api.defaults.baseURL}/api/cam/download/${companyId}/pdf`,

  downloadDOCX: (companyId) =>
    `${api.defaults.baseURL}/api/cam/download/${companyId}/docx`
};

/* ---------------------- Copilot ---------------------- */

export const copilotAPI = {
  chat: (companyId, message) =>
    api.post("/api/copilot/chat", { companyId, message }),

  history: (companyId) =>
    api.get(`/api/copilot/${companyId}/history`),

  clear: (companyId) =>
    api.delete(`/api/copilot/${companyId}/history`)
};

/* ---------------------- Graph ---------------------- */

export const graphAPI = {
  build: (companyId) =>
    api.post(`/api/graph/build/${companyId}`),

  get: (companyId) =>
    api.get(`/api/graph/${companyId}`)
};

export default api;