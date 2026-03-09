import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' }
})

api.interceptors.response.use(
  res => res.data,
  err => {
    const msg = err.response?.data?.error || err.message || 'Request failed'
    return Promise.reject(new Error(msg))
  }
)

// Companies
export const companiesAPI = {
  list: () => api.get('/companies'),
  get: (id) => api.get(`/companies/${id}`),
  create: (data) => api.post('/companies', data),
  createApplication: (id, data) => api.post(`/companies/${id}/applications`, data),
  getApplications: (id) => api.get(`/companies/${id}/applications`),
  seedDemo: () => api.post('/companies/seed/demo')
}

// Documents
export const documentsAPI = {
  upload: (formData) => api.post('/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getByApplication: (appId) => api.get(`/documents/application/${appId}`),
  getFinancials: (companyId) => api.get(`/documents/financial/${companyId}`)
}

// Analysis
export const analysisAPI = {
  runFull: (data) => api.post('/analysis/run', data),
  getResults: (appId) => api.get(`/analysis/${appId}`),
  getStatus: (appId) => api.get(`/analysis/${appId}/status`),
  getRisk: (appId) => api.get(`/analysis/${appId}/risk`),
  getTimeline: (appId) => api.get(`/analysis/${appId}/timeline`),
  getSignals: (appId) => api.get(`/analysis/${appId}/signals`)
}

// Reports
export const reportsAPI = {
  generateCAM: (appId) => api.post(`/reports/generate/${appId}`),
  getCAM: (appId) => api.get(`/reports/${appId}`)
}

// Copilot
export const copilotAPI = {
  createSession: (applicationId) => api.post('/copilot/session', { applicationId }),
  chat: (data) => api.post('/copilot/chat', data),
  getHistory: (sessionId) => api.get(`/copilot/history/${sessionId}`)
}

// Health
export const healthAPI = {
  check: () => api.get('/health')
}

export default api
