// Colors reuse the dataviz skill's validated dark-mode categorical/status
// steps (see index.css) rather than ad-hoc hex — equipment status is
// treated as a state encoding (good/warning/serious/critical + two
// categorical slots for the two "in normal use" states).
const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: 'bg-status-good/15 text-status-good border-status-good/30',
  RENTED: 'bg-cat-yellow/15 text-cat-yellow border-cat-yellow/30',
  IDLE: 'bg-viz-blue/15 text-viz-blue border-viz-blue/30',
  IN_TRANSIT: 'bg-viz-violet/15 text-viz-violet border-viz-violet/30',
  MAINTENANCE: 'bg-status-warning/15 text-status-warning border-status-warning/30',
  OVERDUE: 'bg-status-critical/15 text-status-critical border-status-critical/30',
  ACTIVE: 'bg-cat-yellow/15 text-cat-yellow border-cat-yellow/30',
  RETURNED: 'bg-status-good/15 text-status-good border-status-good/30',
  OPEN: 'bg-status-critical/15 text-status-critical border-status-critical/30',
  ACK: 'bg-status-warning/15 text-status-warning border-status-warning/30',
  RESOLVED: 'bg-status-good/15 text-status-good border-status-good/30',
}

const SEVERITY_COLORS: Record<string, string> = {
  LOW: 'bg-cat-grey-700 text-cat-grey-100 border-cat-grey-600',
  MEDIUM: 'bg-status-warning/15 text-status-warning border-status-warning/30',
  HIGH: 'bg-status-serious/15 text-status-serious border-status-serious/30',
  CRITICAL: 'bg-status-critical/20 text-status-critical border-status-critical/40',
}

function Badge({ text, className }: { text: string; className: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${className}`}>
      {text}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge text={status.replace(/_/g, ' ')} className={STATUS_COLORS[status] ?? 'bg-cat-grey-700 text-cat-grey-100 border-cat-grey-600'} />
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <Badge text={severity} className={SEVERITY_COLORS[severity] ?? 'bg-cat-grey-700 text-cat-grey-100'} />
}

export const STATUS_HEX: Record<string, string> = {
  AVAILABLE: '#0ca30c',
  RENTED: '#ffcd11',
  IDLE: '#3987e5',
  IN_TRANSIT: '#9085e9',
  MAINTENANCE: '#fab219',
  OVERDUE: '#d03b3b',
}
