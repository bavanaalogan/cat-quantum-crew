import { useDssRecommendations } from '../../api/hooks'

function formatInr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}

export function DssPage() {
  const returnEarly = useDssRecommendations('RETURN_EARLY', 'OPEN')
  const reallocate = useDssRecommendations('REALLOCATE', 'OPEN')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Decision Support System</h1>
        <p className="text-sm text-cat-grey-200/60">
          Ranked, dollar-quantified recommendations — only surfaced when the number is clearly positive after
          conservative cost estimates, so this list stays trustworthy rather than noisy.
        </p>
      </div>

      <section className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <h2 className="mb-1 text-sm font-semibold text-cat-grey-100">Return Early — accrued idle cost exceeds re-rental cost</h2>
        <p className="mb-3 text-xs text-cat-grey-200/50">
          idle_hours × hourly_rate accumulated since check-out, compared against the estimated cost of returning now
          and re-renting when actually needed.
        </p>
        <div className="space-y-2">
          {(returnEarly.data ?? []).length === 0 && <p className="text-sm text-cat-grey-200/50">No return-early candidates right now.</p>}
          {(returnEarly.data ?? []).map((r) => (
            <div key={r.id} className="rounded-md border border-cat-grey-800 bg-cat-grey-950 px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-cat-grey-100">
                  #{r.rank} — Return {r.equipment_id} ({r.equipment_type_name})
                </p>
                <p className="text-lg font-bold text-status-good">{formatInr(r.dollar_value)}</p>
              </div>
              <p className="mt-1 text-xs text-cat-grey-200/70">{r.reasoning.explanation}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <h2 className="mb-1 text-sm font-semibold text-cat-grey-100">Reallocate — move idle equipment to where demand is forecast</h2>
        <p className="mb-3 text-xs text-cat-grey-200/50">
          predicted revenue at target site − transport cost − transit downtime cost. Each physical unit appears in at
          most one recommendation.
        </p>
        <div className="space-y-2">
          {(reallocate.data ?? []).length === 0 && <p className="text-sm text-cat-grey-200/50">No reallocation opportunities clear the profitability bar right now.</p>}
          {(reallocate.data ?? []).map((r) => (
            <div key={r.id} className="rounded-md border border-cat-grey-800 bg-cat-grey-950 px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-cat-grey-100">
                  #{r.rank} — Move {r.equipment_id} ({r.equipment_type_name}) to {r.target_site_name}
                </p>
                <p className="text-lg font-bold text-status-good">{formatInr(r.dollar_value)}</p>
              </div>
              <p className="mt-1 text-xs text-cat-grey-200/70">{r.reasoning.explanation}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
