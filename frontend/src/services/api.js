import axios from 'axios'

import axios from 'axios'

// Use relative URLs in dev (same-origin via backend SPA fallback),
// or VITE_API_BASE_URL in production when frontend and backend are on
// different domains (e.g. Vercel frontend + Render/Railway backend).
const baseURL = import.meta.env.VITE_API_BASE_URL || ''
const api = axios.create({ baseURL })

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 401 -> clear session and redirect to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
}

export const casesAPI = {
  list: () => api.get('/cases/'),
  create: (data) => api.post('/cases/', data),
  get: (id) => api.get(`/cases/${id}`),
}

export const evidenceAPI = {
  list: (caseId) => api.get(`/evidence/${caseId}`),
  upload: (caseId, file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post(`/evidence/${caseId}/upload`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  correlate: (caseId) => api.post(`/evidence/${caseId}/correlate`),
}

export const antiTraceAPI = {
  verify: (evidenceId) => api.get(`/anti-trace/${evidenceId}/verify`),
  verifyCase: (caseId) => api.get(`/anti-trace/case/${caseId}/verify-all`),
}

export const threatReplayAPI = {
  addEvent: (data) => api.post('/threat-replay/events', data),
  timeline: (caseId) => api.get(`/threat-replay/case/${caseId}/timeline`),
  mitre: (caseId) => api.get(`/threat-replay/case/${caseId}/mitre`),
}

export const investigationAPI = {
  summary: (caseId) => api.get(`/investigation/case/${caseId}/summary`),
}

export const auditAPI = {
  list: () => api.get('/audit/'),
}

export default api
