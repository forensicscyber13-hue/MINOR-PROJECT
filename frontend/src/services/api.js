import axios from 'axios'
import { getToken, clearSession } from '../utils/session'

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
  // Per-tab session: this tab's pinned token (falls back to the browser
  // default) — never another tab's login.
  const token = getToken()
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
      // This tab's token is dead — end only this tab's session; other tabs
      // may hold valid sessions of their own.
      clearSession()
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
  update: (id, data) => api.patch(`/cases/${id}`, data),
  // Full case-detail aggregate: info + evidence + latest analyses +
  // reports + feedback + merged activity in one request.
  detail: (id) => api.get(`/cases/${id}/detail`),
}

/* ---- Submission workflow (Investigator -> Admin review) ---- */
export const submissionsAPI = {
  // multipart: title, nature_of_investigation, investigation_request,
  // description, case_details, remarks, files[]
  submit: (formData) =>
    api.post('/cases/submit', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  review: (id, data) => api.post(`/cases/${id}/review`, data),
  respond: (id, data) => api.post(`/cases/${id}/respond`, data),
  setStatus: (id, status) => api.post(`/cases/${id}/status`, { status }),
  assign: (id, userId) => api.post(`/cases/${id}/assign`, { user_id: userId }),
  share: (id, userId) => api.post(`/cases/${id}/share`, { user_id: userId }),
  unshare: (id, userId) => api.delete(`/cases/${id}/share/${userId}`),
  // The submitting investigator's OWN tracking view (status + review
  // dialogue only — never case content; access to the case itself still
  // requires an explicit Administrator assignment).
  mine: () => api.get('/cases/submissions/mine'),
}

/* ---- Final analysed reports (Admin uploads, system-generated drafts,
       approval workflow, released downloads) ---- */
export const reportsAPI = {
  all: () => api.get('/reports/'),
  mine: () => api.get('/reports/mine'),
  byCase: (caseId) => api.get(`/cases/${caseId}/reports`),
  upload: (caseId, formData) =>
    api.post(`/cases/${caseId}/reports`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  get: (id) => api.get(`/reports/${id}`),
  download: (id) => api.get(`/reports/${id}/download`, { responseType: 'blob' }),
  // --- System-generated 15-section reports ---
  generate: (caseId, data) => api.post(`/cases/${caseId}/reports/generate`, data || {}),
  submitForApproval: (id, note) =>
    api.post(`/reports/${id}/submit-for-approval`, { note }),
  approve: (id, note) => api.post(`/reports/${id}/approve`, { note }),
  reject: (id, note) => api.post(`/reports/${id}/reject`, { note }),
  release: (id, note) => api.post(`/reports/${id}/release`, { note }),
}

/* ---- Forensic module runs (persisted against Case ID) ---- */
export const analysesAPI = {
  // Latest run per module for a case (?history=1 for full history)
  latest: (caseId, history) =>
    api.get(`/cases/${caseId}/analyses`, { params: history ? { history: 1 } : {} }),
  run: (caseId, module) => api.post(`/cases/${caseId}/analyses/${module}`),
  get: (runId) => api.get(`/analyses/${runId}`),
}

/* ---- Dashboard statistics (8 role-scoped counters) ---- */
export const dashboardAPI = {
  stats: () => api.get('/dashboard/stats'),
}

/* ---- Investigator feedback (stored separately from the report) ---- */
export const feedbackAPI = {
  all: () => api.get('/feedback/'),
  mine: () => api.get('/feedback/mine'),
  byCase: (caseId) => api.get(`/cases/${caseId}/feedback`),
  submit: (caseId, data) => api.post(`/cases/${caseId}/feedback`, data),
  respond: (id, response) => api.post(`/feedback/${id}/respond`, { response }),
}

/* ---- In-app notifications ---- */
export const notificationsAPI = {
  list: () => api.get('/notifications/'),
  markRead: (id) => api.post(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all'),
}

/* ---- Administrator: Case Assignment & Access Management ---- */
export const assignmentsAPI = {
  // Complete assignment history (grant/revoke/transfer/modify) — Admin-only
  history: (params) => api.get('/assignments/history', { params }),
  // Move an existing access grant between investigators (atomic)
  transfer: (data) => api.post('/assignments/transfer', data),
}

/* ---- Administrator: account management ---- */
export const adminUsersAPI = {
  list: () => api.get('/users/'),
  update: (id, data) => api.patch(`/users/${id}`, data),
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