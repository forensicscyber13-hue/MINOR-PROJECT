/**
 * Convert any API/axios error into a safe, human-readable string.
 *
 * FastAPI returns `detail` as a plain string for HTTPException, but as an
 * array of objects for 422 validation errors. Rendering those objects
 * directly crashes React ("Objects are not valid as a React child" —
 * minified error #31), so every error message must go through this helper.
 */
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  // Permission denials (403) are never surfaced as a message: role gates
  // redirect the UI before an authorized user can trigger them, and a page's
  // empty state explains itself better than a permission warning banner.
  if (err && err.response && err.response.status === 403) return ''

  const detail = err && err.response && err.response.data
    ? err.response.data.detail
    : undefined

  if (typeof detail === 'string' && detail.trim()) return detail

  if (Array.isArray(detail)) {
    const msg = detail
      .map((d) => {
        if (typeof d === 'string') return d
        if (d && typeof d.msg === 'string') {
          const loc = Array.isArray(d.loc) ? d.loc.join('.') : ''
          return loc ? `${loc}: ${d.msg}` : d.msg
        }
        return ''
      })
      .filter(Boolean)
      .join(' | ')
    if (msg) return msg
  }

  if (detail && typeof detail === 'object' && typeof detail.msg === 'string') {
    return detail.msg
  }

  if (typeof err === 'string' && err.trim()) return err
  if (err && typeof err.message === 'string' && !err.response && err.message.trim()) {
    return err.message
  }

  return fallback
}

export default errorMessage
