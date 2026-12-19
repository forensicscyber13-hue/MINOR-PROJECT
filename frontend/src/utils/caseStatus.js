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

/* ---- Report workflow statuses (per-report) ---- */
export const REPORT_STATUS_META = {
  draft: { label: 'Draft', badge: 'badge-info' },
  pending_approval: { label: 'Awaiting Admin Approval', badge: 'badge-warn' },
  approved: { label: 'Approved', badge: 'badge-valid' },
  released: { label: 'Released', badge: 'badge-valid' },
  rejected: { label: 'Rejected', badge: 'badge-invalid' },
}

export const reportStatusMeta = (status) =>
  REPORT_STATUS_META[status] || { label: status || '—', badge: 'badge-info' }

/* ---- Case-level report status (aggregate across versions) ---- */
export const CASE_REPORT_STATUS_META = {
  not_generated: { label: 'Report Not Generated', badge: 'badge' },
  draft: { label: 'Draft Generated', badge: 'badge-info' },
  pending_approval: { label: 'Awaiting Admin Approval', badge: 'badge-warn' },
  approved: { label: 'Approved', badge: 'badge-valid' },
  released: { label: 'Released', badge: 'badge-valid' },
  rejected: { label: 'Rejected', badge: 'badge-invalid' },
  revised: { label: 'Revised', badge: 'badge-warn' },
}

export const caseReportStatusMeta = (status) =>
  CASE_REPORT_STATUS_META[status] ||
  { label: status || 'Not Generated', badge: 'badge' }

/* ---- Case-level analysis status (aggregate across modules) ---- */
export const ANALYSIS_STATUS_META = {
  not_run: { label: 'Not Run', badge: 'badge' },
  executed: { label: 'Executed', badge: 'badge-valid' },
  partial: { label: 'Partial', badge: 'badge-warn' },
  failed: { label: 'Failed', badge: 'badge-invalid' },
}

export const analysisStatusMeta = (status) =>
  ANALYSIS_STATUS_META[status] || { label: status || 'Not Run', badge: 'badge' }

/* ---- Per-module execution status ---- */
export const MODULE_STATUS_META = {
  executed: { label: 'Executed', badge: 'badge-valid' },
  failed: { label: 'Failed', badge: 'badge-invalid' },
  not_applicable: { label: 'Not Applicable', badge: 'badge' },
  not_executed: { label: 'Not Executed', badge: 'badge' },
}

export const moduleStatusMeta = (status) =>
  MODULE_STATUS_META[status] || { label: status || 'Not Executed', badge: 'badge' }

/* ---- The 15 report section titles (for TOC / preview) ---- */
export const REPORT_SECTIONS = [
  'Case Identification',
  'Executive Summary',
  'Investigation Request & Scope',
  'Evidence Inventory',
  'Chain of Custody',
  'Methodology & Tools',
  'Evidence Examination Findings',
  'Integrity / AntiTrace Verification',
  'Threat Timeline Reconstruction',
  'MITRE ATT&CK Mapping',
  'Evidence Correlation Analysis',
  'AI Investigation Summary',
  'Module Execution Status',
  'Findings & Conclusions',
  'Recommendations & Appendix',
]

/* ---- The 9-step report workflow chain (for display strips) ---- */
export const REPORT_WORKFLOW_CHAIN = [
  'Case Submitted',
  'Admin Review',
  'Evidence Examination',
  'Forensic Module Execution',
  'Analysis Results Saved',
  'Draft Report Generated',
  'Admin Verification',
  'Report Approved',
  'Report Released',
]
