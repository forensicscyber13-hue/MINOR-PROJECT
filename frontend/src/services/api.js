import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || ''
const api = axios.create({ baseURL })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => {
    // The API returns JSON. An HTML body means the request hit the static
    // host (e.g. Netlify) instead of the backend -> VITE_API_BASE_URL is
    // missing or wrong. Fail loudly instead of rendering a blank screen.
    const ct = String(res.headers?.['content-type'] || '')
    if (ct.includes('text/html')) {
      return Promise.reject({
        response: {
          status: 0,
          data: {
            detail:
              'API base URL is not configured. Set VITE_API_BASE_URL to your ' +
              'backend URL in the Netlify environment variables, then redeploy.',
          },
        },
        __apiBaseError: true,
      })
    }
    return res
  },
  (err) => {
    // Same guard for non-2xx responses: Netlify/other static hosts return an
    // HTML error page for API paths when VITE_API_BASE_URL is unset.
    const ct = String(err.response?.headers?.['content-type'] || '')
    if (err.response && ct.includes('text/html')) {
      return Promise.reject({
        response: {
          status: err.response.status,
          data: {
            detail:
              'API base URL is not configured. Set VITE_API_BASE_URL to your ' +
              'backend URL in the Netlify environment variables, then redeploy.',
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
    return api.post(`/evidence/${caseId}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  correlate: (caseId) => api.post(`/evidence/${caseId}/correlate`),
  correlations: (caseId) => api.get(`/evidence/${caseId}/correlations`),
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