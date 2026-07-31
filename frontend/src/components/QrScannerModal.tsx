import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

interface QrScannerModalProps {
  open: boolean
  onClose: () => void
  onScanSuccess: (decodedText: string) => void
}

const ELEMENT_ID = 'qr-scanner-viewport'

/**
 * Real camera-based QR scanning (html5-qrcode — the same library the
 * quantum_crew_cat reference project uses). getUserMedia only grants camera
 * access on a secure context, so this works on `localhost` out of the box;
 * scanning from a *separate* phone over a plain http://<lan-ip> dev URL
 * needs HTTPS (a tunnel, or a dev cert) — the "Show scannable codes" +
 * manual-entry paths exist specifically so the flow is still fully testable
 * without that.
 */
export function QrScannerModal({ open, onClose, onScanSuccess }: QrScannerModalProps) {
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const handledRef = useRef(false)

  async function stopScanner() {
    const scanner = scannerRef.current
    if (scanner) {
      try {
        if (scanner.isScanning) await scanner.stop()
        scanner.clear()
      } catch {
        /* already stopped */
      }
      scannerRef.current = null
    }
  }

  async function startScanner() {
    handledRef.current = false
    setStatus('starting')
    setErrorMsg(null)
    await new Promise((r) => setTimeout(r, 250)) // let the modal mount the target div

    const el = document.getElementById(ELEMENT_ID)
    if (!el) {
      setStatus('error')
      setErrorMsg('Camera mount failed — close and reopen the scanner.')
      return
    }

    try {
      const scanner = new Html5Qrcode(ELEMENT_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      })
      scannerRef.current = scanner

      const cameras = await Html5Qrcode.getCameras()
      if (!cameras.length) throw new Error('No camera devices found on this device.')
      const back = cameras.find((c) => /back|rear|environment/i.test(c.label))
      const cameraId = (back ?? cameras[cameras.length - 1]).id

      await scanner.start(
        cameraId,
        { fps: 15, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0, disableFlip: false },
        (decodedText) => {
          if (handledRef.current) return
          handledRef.current = true
          stopScanner().then(() => onScanSuccess(decodedText))
        },
        () => {
          /* per-frame miss — expected while no code is in view */
        },
      )
      setStatus('scanning')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (/permission|notallowed/i.test(msg)) {
        setErrorMsg('Camera permission denied — allow camera access in your browser and retry.')
      } else if (/notfound|no camera/i.test(msg)) {
        setErrorMsg('No camera found on this device. Use manual entry instead.')
      } else {
        setErrorMsg(`Camera error: ${msg}`)
      }
      setStatus('error')
    }
  }

  useEffect(() => {
    if (open) startScanner()
    else stopScanner()
    return () => {
      stopScanner()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  async function handleClose() {
    await stopScanner()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-sm rounded-2xl border-2 border-cat-yellow bg-cat-grey-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-cat-grey-800 px-5 py-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-cat-grey-100">Live QR Scanner</h3>
            <p className="text-xs text-cat-grey-200/60">Point the camera at the equipment's QR tag</p>
          </div>
          <button onClick={handleClose} className="rounded-md p-1.5 text-cat-grey-200/60 hover:bg-cat-grey-800 hover:text-cat-yellow" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="p-4">
          {status === 'error' ? (
            <div className="space-y-3 rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-5 text-center">
              <p className="text-sm font-semibold text-status-critical">Camera unavailable</p>
              <p className="text-xs text-cat-grey-200/70">{errorMsg}</p>
              <div className="flex flex-col gap-2 pt-1">
                <button onClick={startScanner} className="rounded-md border border-cat-grey-700 px-3 py-2 text-xs font-medium text-cat-grey-100 hover:border-cat-yellow hover:text-cat-yellow">
                  Retry camera
                </button>
                <button onClick={handleClose} className="rounded-md bg-cat-yellow px-3 py-2 text-xs font-bold text-cat-black hover:bg-cat-yellow-dark">
                  Use manual entry instead
                </button>
              </div>
            </div>
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
              <div id={ELEMENT_ID} className="h-full w-full" />
              {status === 'scanning' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-56 w-56">
                    <div className="absolute -left-0.5 -top-0.5 h-8 w-8 rounded-tl border-l-4 border-t-4 border-cat-yellow" />
                    <div className="absolute -right-0.5 -top-0.5 h-8 w-8 rounded-tr border-r-4 border-t-4 border-cat-yellow" />
                    <div className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl border-b-4 border-l-4 border-cat-yellow" />
                    <div className="absolute -bottom-0.5 -right-0.5 h-8 w-8 rounded-br border-b-4 border-r-4 border-cat-yellow" />
                  </div>
                </div>
              )}
              {status === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-cat-grey-950 text-cat-grey-200/60">
                  <div className="h-9 w-9 animate-spin rounded-full border-4 border-cat-yellow border-t-transparent" />
                  <span className="text-xs font-medium">Starting camera…</span>
                </div>
              )}
            </div>
          )}

          {status === 'scanning' && (
            <div className="mt-3 flex items-center justify-between text-xs text-cat-grey-200/60">
              <span>Hold the QR code steady in frame</span>
              <button onClick={handleClose} className="font-semibold text-cat-yellow hover:underline">Cancel</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
