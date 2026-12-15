/* Case lifecycle labels/badges shared by every page that shows a status. */

export const STATUS_META = {
  submitted: { label: 'Submitted', badge: 'badge-info' },
  pending_review: { label: 'Pending Admin Review', badge: 'badge-warn' },
  accepted: { label: 'Accepted', badge: 'badge-info' },
  rejected: { label: 'Rejected', badge: 'badge-invalid' },
  additional_info_required: { label: 'Additional Info Required', badge: 'badge-warn' },
  under_examination: { label: 'Under Examination', badge: 'badge-info' },
  report_in_progress: { label: 'Report in Progress', badge: 'badge-info' },
  report_ready: { label: 'Report Ready', badge: 'badge-valid' },
  feedback_submitted: { label: 'Feedback Submitted', badge: 'badge-warn' },
  closed: { label: 'Closed', badge: 'badge' },
  // legacy values (migrated to "closed" at boot, still displayable)
  open: { label: 'Open', badge: 'badge-valid' },
  archived: { label: 'Archived', badge: 'badge-info' },
}

export const statusMeta = (status) =>
  STATUS_META[status] || { label: status || '—', badge: 'badge-info' }

/* Admin status transitions offered in the case detail stepper. */
export const ADMIN_STATUSES = [
  'accepted',
  'under_examination',
  'report_in_progress',
  'report_ready',
  'feedback_submitted',
  'closed',
]

/* The complete 10-step lifecycle, in workflow order (dashboard strips). */
export const CASE_LIFECYCLE = [
  'submitted',
  'pending_review',
  'accepted',
  'rejected',
  'additional_info_required',
  'under_examination',
  'report_in_progress',
  'report_ready',
  'feedback_submitted',
  'closed',
]
