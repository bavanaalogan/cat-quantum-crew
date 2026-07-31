import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, AlertTriangle, Zap } from 'lucide-react';
import { soundFx } from '../utils/audio';

interface QRCameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (decodedText: string) => void;
}

// Unique DOM element ID
const QR_ELEMENT_ID = 'qr-scanner-container-main';

export const QRCameraScannerModal: React.FC<QRCameraScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess
}) => {
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const alreadyScanned = useRef(false);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch { /* ignore */ }
      scannerRef.current = null;
    }
  };

  const startScanner = async () => {
    alreadyScanned.current = false;
    setStatus('starting');
    setErrorMsg(null);

    // Small delay to ensure DOM element is mounted and modal animation done
    await new Promise(r => setTimeout(r, 300));

    const element = document.getElementById(QR_ELEMENT_ID);
    if (!element) {
      setStatus('error');
      setErrorMsg('Camera mount failed. Please close and try again.');
      return;
    }

    try {
      const html5Qrcode = new Html5Qrcode(QR_ELEMENT_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false
      });
      scannerRef.current = html5Qrcode;

      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        throw new Error('No camera devices found on this device.');
      }

      // Prefer the back/environment camera
      const backCamera = cameras.find(
        c => c.label.toLowerCase().includes('back') || c.label.toLowerCase().includes('rear') || c.label.toLowerCase().includes('environment')
      );
      const cameraId = backCamera ? backCamera.id : cameras[cameras.length - 1].id;

      await html5Qrcode.start(
        cameraId,
        {
          fps: 15,
          qrbox: { width: 260, height: 260 },
          aspectRatio: 1.0,
          disableFlip: false
        },
        (decodedText) => {
          if (alreadyScanned.current) return;
          alreadyScanned.current = true;
          soundFx.playScanBeep();
          stopScanner().then(() => {
            onScanSuccess(decodedText);
          });
        },
        () => {
          // Per-frame failure - expected when no QR in frame, ignore
        }
      );

      setStatus('scanning');
    } catch (err) {
      console.error('QR Scanner start error:', err);
      const msg = err instanceof Error ? err.message : String(err);

      if (msg.includes('Permission') || msg.includes('permission') || msg.includes('NotAllowedError')) {
        setErrorMsg('Camera permission denied. Please allow camera access in your browser settings and try again.');
      } else if (msg.includes('NotFoundError') || msg.includes('no camera')) {
        setErrorMsg('No camera found. Please use the manual Equipment ID entry below instead.');
      } else {
        setErrorMsg(`Camera error: ${msg}`);
      }
      setStatus('error');
    }
  };

  useEffect(() => {
    if (isOpen) {
      startScanner();
    } else {
      stopScanner();
    }

    return () => {
      stopScanner();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClose = async () => {
    await stopScanner();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm">
      <div className="relative w-full max-w-md bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl shadow-2xl overflow-hidden text-zinc-100">

        {/* Header */}
        <div className="bg-[#111111] px-5 py-4 flex items-center justify-between border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#FFCD00] text-black rounded-lg">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading text-xl uppercase tracking-wider text-white">Live QR Scanner</h3>
              <p className="text-xs text-zinc-400">Point at the equipment QR code asset tag</p>
            </div>
          </div>
          <button onClick={handleClose} className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hazard stripe */}
        <div className="h-1.5 hazard-stripe w-full"></div>

        {/* Camera Area */}
        <div className="p-5 space-y-4">
          {status === 'error' ? (
            <div className="w-full py-8 px-4 text-center bg-red-950/40 border border-red-800/60 rounded-xl space-y-4">
              <div className="inline-flex p-3 bg-red-900/50 text-red-400 rounded-full">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-red-300">Camera Unavailable</h4>
                <p className="text-xs text-zinc-300 max-w-xs mx-auto leading-relaxed">{errorMsg}</p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  onClick={startScanner}
                  className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-lg text-sm transition-colors"
                >
                  Retry Camera
                </button>
                <button
                  onClick={handleClose}
                  className="w-full py-2.5 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-bold rounded-lg text-sm transition-colors"
                >
                  Use Manual ID Entry Instead
                </button>
              </div>
            </div>
          ) : (
            <div className="relative w-full bg-black rounded-xl overflow-hidden" style={{ aspectRatio: '1' }}>
              {/* html5-qrcode target div — must always be in DOM while modal open */}
              <div id={QR_ELEMENT_ID} className="w-full h-full" />

              {/* Scanning reticle overlay */}
              {status === 'scanning' && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="relative w-64 h-64">
                    {/* Dim areas outside reticle */}
                    <div className="absolute inset-0 border-[60px] border-black/50 rounded-sm" />
                    {/* Corner markers */}
                    <div className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-4 border-l-4 border-[#FFCD00] rounded-tl"></div>
                    <div className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-4 border-r-4 border-[#FFCD00] rounded-tr"></div>
                    <div className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-4 border-l-4 border-[#FFCD00] rounded-bl"></div>
                    <div className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-4 border-r-4 border-[#FFCD00] rounded-br"></div>
                    {/* Scanning laser */}
                    <div className="absolute left-1 right-1 h-0.5 bg-[#FFCD00]/90 shadow-[0_0_10px_#FFCD00] animate-scan" />
                  </div>
                </div>
              )}

              {/* Starting state */}
              {status === 'starting' && (
                <div className="absolute inset-0 bg-[#1A1A1A] flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <div className="w-10 h-10 border-4 border-[#FFCD00] border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm font-medium">Initializing camera...</span>
                </div>
              )}
            </div>
          )}

          {status === 'scanning' && (
            <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
              <span className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#FFCD00]" />
                <span className="text-zinc-300 font-semibold">Scanning — hold QR code steady</span>
              </span>
              <button onClick={handleClose} className="text-[#FFCD00] hover:underline font-bold">
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
