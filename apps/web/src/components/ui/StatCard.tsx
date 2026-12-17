export function StatCard({ label, value, hint, tone = 'default' }: { label: string; value: string; hint?: string; tone?: 'default' | 'success' | 'danger' | 'warn' }) {
  const toneClass = {
    default: 'text-ink',
    success: 'text-success',
    danger: 'text-danger',
    warn: 'text-amber-600',
  }[tone]
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</p>
      {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}
