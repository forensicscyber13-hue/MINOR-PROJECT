import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || ''
const api = axios.create({ baseURL })

/* Wake the backend once per minute: Render's free tier sleeps after idle and
   a cold start costs 30-60 s on the first request. Firing /health at SPA boot
   and on nav-menu hover overlaps that wait with the user's own reading time.
   Fire-and-forget — failures are irrelevant, the real calls retry anyway. */
let lastWarm = 0
export function warmApi() {
  const now = Date.now()
  if (now - lastWarm < 60000) return
  lastWarm = now
  fetch(`${baseURL}/health`, { cache: 'no-store' }).catch(() => {})
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => {
    const ct = String(res.headers?.['content-type'] || '')
    if (ct.includes('text/html')) {
      return Promise.reject({
        response: {
          status: 0,
          data: {
            detail:
              'API base URL is not configured. Set VITE_API_BASE_URL to your backend URL in the Netlify environment variables, then redeploy.',
          },
        },
        __apiBaseError: true,
      })
    }
    return res
  },
  (err) => {
    const ct = String(err.response?.headers?.['content-type'] || '')
    if (err.response && ct.includes('text/html')) {
      return Promise.reject({
        response: {
          status: err.response.status,
          data: {
            detail:
              'API base URL is not configured. Set VITE_API_BASE_URL to your backend URL in the Netlify environment variables, then redeploy.',
          },
        },
        __apiBaseError: true,
      })
    }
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
  passwordResetRequest: (data) => api.post('/auth/password-reset-request', data),
  passwordResetConfirm: (data) => api.post('/auth/password-reset-confirm', data),
  verifyEmail: (data) => api.post('/auth/verify-email', data),
  resendVerification: (data) => api.post('/auth/resend-verification', data),
  changePassword: (data) => api.post('/auth/change-password', data),
}

export const usersAPI = {
  getMe: () => api.get('/users/me'),
  updateMe: (data) => api.put('/users/me', data),
  changePassword: (data) => api.post('/users/change-password', data),
  listApiKeys: () => api.get('/users/api-keys'),
  createApiKey: (data) => api.post('/users/api-keys', data),
  deleteApiKey: (id) => api.delete(`/users/api-keys/${id}`),
  getPreferences: () => api.get('/users/preferences'),
  updatePreferences: (data) => api.put('/users/preferences', data),
  dataDeletionRequestCreate: (data) => api.post('/users/data-deletion-request', data),
  listDataDeletionRequests: () => api.get('/users/data-deletion-request'),
  deleteAccount: () => api.delete('/users/delete-account'),
}

export const casesAPI = {
  list: () => api.get('/cases/'),
  create: (data) => api.post('/cases/', data),
  get: (id) => api.get(`/cases/${id}`),
  update: (id, data) => api.put(`/cases/${id}`, data),
}

export const evidenceAPI = {
  list: (caseId) => api.get(`/evidence/${caseId}`),
  upload: (caseId, file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post(`/evidence/${caseId}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  correlate: (caseId) => api.post(`/evidence/${caseId}/correlate`),
  correlations: (caseId) => api.get(`/evidence/${caseId}/correlations`),
  // Reads one exhibit: extracted text, parsed case study and derived graph.
  content: (evidenceId) => api.get(`/evidence/${evidenceId}/content`),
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