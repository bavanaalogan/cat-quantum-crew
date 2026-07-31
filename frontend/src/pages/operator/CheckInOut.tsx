import { useState } from 'react'
import {
  useAvailableEquipment, useCheckin, useCheckout, useCheckinEvents, useHandover, useMyEquipment, useSites,
} from '../../api/hooks'
import { QrScannerModal } from '../../components/QrScannerModal'
import { QrDirectoryModal } from '../../components/QrDirectoryModal'

type Mode = 'CHECKOUT' | 'CHECKIN' | 'HANDOVER'

/** A physical QR tag encodes the unit's `qr_code` string (e.g. "QR-EQ1001") —
 * strip the prefix to recover the equipment_id the rest of the app uses. */
function equipmentIdFromScan(decodedText: string): string {
  return decodedText.trim().replace(/^QR-/i, '').toUpperCase()
}

export function CheckInOut() {
  const [mode, setMode] = useState<Mode>('CHECKOUT')
  const available = useAvailableEquipment()
  const mine = useMyEquipment()
  const sites = useSites()
  const events = useCheckinEvents()
  const checkout = useCheckout()
  const checkin = useCheckin()
  const handover = useHandover()

  const [equipmentId, setEquipmentId] = useState('')
  const [siteId, setSiteId] = useState('')
  const [returnDate, setReturnDate] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10))
  const [toOperator, setToOperator] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const [scannedCode, setScannedCode] = useState<string | null>(null)

  function handleScanSuccess(decodedText: string) {
    setScannerOpen(false)
    setScannedCode(decodedText)
    setEquipmentId(equipmentIdFromScan(decodedText))
    setMessage({ kind: 'ok', text: `Scanned ${decodedText} — confirm the details below and submit.` })
  }

  async function submit() {
    setMessage(null)
    const scanMeta = scannedCode
      ? { method: 'QR' as const, code_scanned: scannedCode }
      : { method: 'MANUAL' as const, code_scanned: equipmentId }
    try {
      if (mode === 'CHECKOUT') {
        if (!equipmentId || !siteId) throw new Error('Scan or pick an equipment code, and choose a site.')
        await checkout.mutateAsync({ equipment_id: equipmentId, expected_return_date: returnDate, site_id: siteId, ...scanMeta })
        setMessage({ kind: 'ok', text: `Checked out ${equipmentId} — due back ${returnDate}.` })
      } else if (mode === 'CHECKIN') {
        if (!equipmentId) throw new Error('Scan or pick an equipment code.')
        await checkin.mutateAsync({ equipment_id: equipmentId, ...scanMeta })
        setMessage({ kind: 'ok', text: `Checked in ${equipmentId}.` })
      } else {
        if (!equipmentId || !toOperator) throw new Error('Scan an equipment code and enter the incoming operator.')
        await handover.mutateAsync({ equipment_id: equipmentId, to_operator_id: toOperator, method: scanMeta.method })
        setMessage({ kind: 'ok', text: `Handed ${equipmentId} over to ${toOperator}.` })
      }
      setEquipmentId('')
      setScannedCode(null)
    } catch (e: any) {
      setMessage({ kind: 'err', text: e.response?.data?.detail ?? e.message ?? 'Something went wrong.' })
    }
  }

  const pickerRows = mode === 'CHECKOUT' ? available.data ?? [] : mine.data ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Check-In / Check-Out</h1>
        <p className="text-sm text-cat-grey-200/60">
          Scan the equipment's QR tag with your camera to bind yourself (the logged-in operator) to it — or fall back
          to picking/typing the code manually if a camera isn't available.
        </p>
      </div>

      <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-5">
        <div className="mb-4 flex gap-2">
          {(['CHECKOUT', 'CHECKIN', 'HANDOVER'] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setEquipmentId(''); setScannedCode(null); setMessage(null) }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === m ? 'bg-cat-yellow text-cat-black' : 'border border-cat-grey-700 text-cat-grey-100 hover:border-cat-yellow'}`}
            >
              {m === 'CHECKOUT' ? 'Check Out' : m === 'CHECKIN' ? 'Check In' : 'Shift Handover'}
            </button>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          <button
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 rounded-md bg-cat-yellow px-4 py-2 text-sm font-bold text-cat-black hover:bg-cat-yellow-dark"
          >
            📷 Scan QR with camera
          </button>
          <button
            onClick={() => setDirectoryOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-cat-grey-700 px-4 py-2 text-sm font-medium text-cat-grey-100 hover:border-cat-yellow hover:text-cat-yellow"
          >
            Show scannable QR codes
          </button>
          {scannedCode && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-status-good/40 bg-status-good/10 px-3 py-2 text-xs font-medium text-status-good">
              ✓ Scanned {scannedCode}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
            Equipment (or pick from list)
            <select
              value={equipmentId} onChange={(e) => { setEquipmentId(e.target.value); setScannedCode(null) }}
              className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
            >
              <option value="">— select —</option>
              {pickerRows.map((e) => (
                <option key={e.equipment_id} value={e.equipment_id}>{e.equipment_id} — {e.equipment_type_name} ({e.cat_model})</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
            …or type the code manually
            <input
              value={equipmentId} onChange={(e) => { setEquipmentId(e.target.value.toUpperCase()); setScannedCode(null) }} placeholder="EQ1001"
              className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
            />
          </label>

          {mode === 'CHECKOUT' && (
            <>
              <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
                Site
                <select
                  value={siteId} onChange={(e) => setSiteId(e.target.value)}
                  className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
                >
                  <option value="">— select —</option>
                  {(sites.data ?? []).map((s) => <option key={s.site_id} value={s.site_id}>{s.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
                Expected return date
                <input
                  type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)}
                  className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
                />
              </label>
            </>
          )}

          {mode === 'HANDOVER' && (
            <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
              Incoming operator ID
              <input
                value={toOperator} onChange={(e) => setToOperator(e.target.value.toUpperCase())} placeholder="OP102"
                className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
              />
            </label>
          )}
        </div>

        {message && (
          <p className={`mt-3 text-sm ${message.kind === 'ok' ? 'text-status-good' : 'text-status-critical'}`}>{message.text}</p>
        )}

        <button
          onClick={submit}
          className="mt-4 rounded-md bg-cat-yellow px-5 py-2 text-sm font-bold text-cat-black hover:bg-cat-yellow-dark"
        >
          Submit
        </button>
      </div>

      <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <h3 className="mb-2 text-sm font-semibold text-cat-grey-100">Recent Events</h3>
        <div className="space-y-1.5">
          {(events.data ?? []).length === 0 && <p className="text-sm text-cat-grey-200/50">No events yet.</p>}
          {(events.data ?? []).map((e) => (
            <div key={e.id} className="flex items-center justify-between rounded-md bg-cat-grey-950 px-3 py-1.5 text-xs">
              <span className="text-cat-grey-100">
                <span className="font-semibold text-cat-yellow">{e.event_type}</span> · {e.equipment_id} · via {e.method}
              </span>
              <span className="text-cat-grey-200/50">{new Date(e.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      <QrScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} onScanSuccess={handleScanSuccess} />
      <QrDirectoryModal
        open={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        equipment={pickerRows}
        title={mode === 'CHECKOUT' ? 'Available equipment — scannable codes' : 'Your equipment — scannable codes'}
      />
    </div>
  )
}
