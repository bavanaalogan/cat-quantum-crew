import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { Equipment } from '../api/types'

interface QrDirectoryModalProps {
  open: boolean
  onClose: () => void
  equipment: Equipment[]
  title: string
}

/**
 * Renders each unit's real QR code (encoding its qr_code string, e.g.
 * "QR-EQ1001") as a scannable image — there's no physical equipment in a
 * hackathon demo, so this is what a second device's camera (or the
 * QrScannerModal on this same device, pointed at another screen) actually
 * scans. Mirrors the reference project's "Demo QR Codes" directory.
 */
export function QrDirectoryModal({ open, onClose, equipment, title }: QrDirectoryModalProps) {
  const [images, setImages] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      const entries = await Promise.all(
        equipment.map(async (e) => [e.equipment_id, await QRCode.toDataURL(e.qr_code, { width: 220, margin: 1 })] as const),
      )
      if (!cancelled) setImages(Object.fromEntries(entries))
    })()
    return () => {
      cancelled = true
    }
  }, [open, equipment])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-cat-grey-700 bg-cat-grey-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-cat-grey-800 px-5 py-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-cat-grey-100">{title}</h3>
            <p className="text-xs text-cat-grey-200/60">Scan one of these with a phone camera, or the scanner above pointed at this screen.</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-cat-grey-200/60 hover:bg-cat-grey-800 hover:text-cat-yellow" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 overflow-auto p-5 sm:grid-cols-3">
          {equipment.length === 0 && <p className="col-span-full text-sm text-cat-grey-200/50">Nothing to show right now.</p>}
          {equipment.map((e) => (
            <div key={e.equipment_id} className="flex flex-col items-center gap-2 rounded-xl border border-cat-grey-800 bg-cat-grey-950 p-3">
              {images[e.equipment_id] ? (
                <img src={images[e.equipment_id]} alt={`QR code for ${e.equipment_id}`} className="h-28 w-28 rounded-md bg-white p-1" />
              ) : (
                <div className="h-28 w-28 animate-pulse rounded-md bg-cat-grey-800" />
              )}
              <p className="font-mono text-sm font-bold text-cat-yellow">{e.equipment_id}</p>
              <p className="text-center text-[11px] text-cat-grey-200/60">{e.equipment_type_name}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
