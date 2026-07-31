import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, QrCode, Play, Printer, CheckCircle2, AlertOctagon, Wrench } from 'lucide-react';
import { Asset } from '../types';

interface DemoQRCodesModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: Asset[];
  onSimulateScan: (equipmentId: string) => void;
}

export const DemoQRCodesModal: React.FC<DemoQRCodesModalProps> = ({
  isOpen,
  onClose,
  assets,
  onSimulateScan
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;

    // Generate QR Data URLs for each asset ID
    const generateQRs = async () => {
      const map: Record<string, string> = {};
      for (const asset of assets) {
        try {
          const url = await QRCode.toDataURL(asset.id, {
            width: 280,
            margin: 2,
            color: {
              dark: '#111111',
              light: '#FFFFFF'
            },
            errorCorrectionLevel: 'H'
          });
          map[asset.id] = url;
        } catch (err) {
          console.error(`Error generating QR for ${asset.id}:`, err);
        }
      }
      setQrMap(map);
    };

    generateQRs();
  }, [isOpen, assets]);

  if (!isOpen) return null;

  const handlePrintTag = (asset: Asset) => {
    const qrDataUrl = qrMap[asset.id];
    const printWindow = window.open('', '_blank', 'width=600,height=700');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Equipment Tag - ${asset.id}</title>
          <style>
            body {
              font-family: system-ui, -apple-system, sans-serif;
              padding: 40px;
              text-align: center;
              background: #fff;
              color: #111;
            }
            .tag-card {
              border: 4px solid #111;
              border-radius: 12px;
              padding: 24px;
              max-width: 380px;
              margin: 0 auto;
              background: #F9FAFB;
            }
            .header-bar {
              background: #FFCD00;
              color: #111;
              font-weight: 800;
              font-size: 20px;
              padding: 8px 0;
              letter-spacing: 2px;
              margin-bottom: 16px;
              text-transform: uppercase;
            }
            .qr-img {
              width: 220px;
              height: 220px;
              margin: 12px auto;
            }
            .asset-id {
              font-size: 32px;
              font-weight: 900;
              letter-spacing: 1px;
              margin: 8px 0 4px;
            }
            .asset-model {
              font-size: 14px;
              color: #4B5563;
              margin-bottom: 12px;
            }
            .serial {
              font-size: 11px;
              font-family: monospace;
              color: #6B7280;
            }
          </style>
        </head>
        <body>
          <div class="tag-card">
            <div class="header-bar">CAT FLEET ASSET TAG</div>
            <div class="asset-id">${asset.id}</div>
            <div class="asset-model">${asset.name} - ${asset.model}</div>
            ${qrDataUrl ? `<img src="${qrDataUrl}" class="qr-img" alt="QR Code" />` : ''}
            <div class="serial">SN: ${asset.serial_number}</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-xl shadow-2xl overflow-hidden text-zinc-100 my-8">
        
        {/* Modal Header */}
        <div className="bg-[#111111] px-6 py-4 flex items-center justify-between border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#FFCD00] text-black rounded-lg">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-heading text-2xl uppercase tracking-wider text-white">Equipment QR Code Directory</h3>
              <p className="text-xs text-zinc-400">Scan codes with mobile phone or use quick test scan buttons</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Hazard strip */}
        <div className="h-1.5 hazard-stripe w-full"></div>

        {/* Content Body */}
        <div className="p-6">
          <div className="mb-4 bg-zinc-900/80 p-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 flex items-center justify-between flex-wrap gap-2">
            <span>💡 <strong>Tip for Hackathon Presenters:</strong> Point your smartphone camera at any QR code on screen, or click <strong>"Test Scan"</strong> to trigger the workflow.</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {assets.map((asset) => {
              const qrUrl = qrMap[asset.id];
              return (
                <div
                  key={asset.id}
                  className="bg-[#141414] border border-zinc-800 hover:border-[#FFCD00]/50 rounded-xl p-4 flex flex-col items-center justify-between transition-all group shadow-md"
                >
                  {/* Status Badge */}
                  <div className="w-full flex items-center justify-between mb-3">
                    <span className="font-mono-code font-bold text-lg text-white group-hover:text-[#FFCD00] transition-colors">
                      {asset.id}
                    </span>
                    {asset.status === 'AVAILABLE' && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 bg-emerald-950/80 border border-emerald-700/80 text-emerald-400 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> AVAILABLE
                      </span>
                    )}
                    {asset.status === 'RENTED' && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 bg-amber-950/80 border border-amber-600/80 text-[#FFCD00] rounded-full">
                        <AlertOctagon className="w-3.5 h-3.5" /> RENTED
                      </span>
                    )}
                    {asset.status === 'MAINTENANCE' && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 bg-red-950/80 border border-red-700/80 text-red-400 rounded-full">
                        <Wrench className="w-3.5 h-3.5" /> MAINTENANCE
                      </span>
                    )}
                  </div>

                  {/* QR Image Frame */}
                  <div className="bg-white p-3 rounded-lg shadow-inner my-2 flex items-center justify-center min-h-[170px] min-w-[170px]">
                    {qrUrl ? (
                      <img src={qrUrl} alt={`QR for ${asset.id}`} className="w-40 h-40 object-contain" />
                    ) : (
                      <div className="w-40 h-40 flex items-center justify-center text-zinc-400 text-xs">
                        Generating...
                      </div>
                    )}
                  </div>

                  {/* Asset Details */}
                  <div className="text-center my-2">
                    <div className="font-bold text-sm text-zinc-100">{asset.name}</div>
                    <div className="text-xs text-zinc-400 line-clamp-1">{asset.model}</div>
                  </div>

                  {/* Actions */}
                  <div className="w-full grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-zinc-800/80">
                    <button
                      onClick={() => {
                        onClose();
                        onSimulateScan(asset.id);
                      }}
                      className="flex items-center justify-center gap-1.5 py-2 px-3 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-bold text-xs rounded-lg transition-colors shadow"
                    >
                      <Play className="w-3.5 h-3.5 fill-black" /> Test Scan
                    </button>

                    <button
                      onClick={() => handlePrintTag(asset)}
                      className="flex items-center justify-center gap-1.5 py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs rounded-lg transition-colors"
                      title="Print physical tag"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print Tag
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#111111] px-6 py-3 border-t border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-lg transition-colors"
          >
            Close Directory
          </button>
        </div>

      </div>
    </div>
  );
};
