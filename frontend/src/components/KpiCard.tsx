interface KpiCardProps {
  label: string
  value: string | number
  accent?: 'yellow' | 'red' | 'green' | 'neutral'
  onClick?: () => void
  sublabel?: string
}

const accentClasses: Record<string, string> = {
  yellow: 'text-cat-yellow',
  red: 'text-red-400',
  green: 'text-emerald-400',
  neutral: 'text-cat-grey-100',
}

export function KpiCard({ label, value, accent = 'neutral', onClick, sublabel }: KpiCardProps) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={`flex flex-col gap-1 rounded-lg border border-cat-grey-700 bg-cat-grey-900 px-4 py-3 text-left transition ${
        onClick ? 'cursor-pointer hover:border-cat-yellow/60 hover:bg-cat-grey-800' : 'cursor-default'
      }`}
    >
      <span className="text-xs uppercase tracking-wide text-cat-grey-200/60">{label}</span>
      <span className={`text-2xl font-semibold ${accentClasses[accent]}`}>{value}</span>
      {sublabel && <span className="text-xs text-cat-grey-200/50">{sublabel}</span>}
    </button>
  )
}
