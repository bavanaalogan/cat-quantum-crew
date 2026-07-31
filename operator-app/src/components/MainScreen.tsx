import React, { useState } from 'react';
import { Camera, Search, QrCode, AlertTriangle, ShieldCheck } from 'lucide-react';

interface MainScreenProps {
  onOpenScanner: () => void;
  onSearchId: (equipmentId: string) => void;
  onOpenQrDirectory: () => void;
  searchError: string | null;
}

export const MainScreen: React.FC<MainScreenProps> = ({
  onOpenScanner,
  onSearchId,
  onOpenQrDirectory,
  searchError,
}) => {
  const [manualIdInput, setManualIdInput] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualIdInput.trim()) {
      onSearchId(manualIdInput.trim());
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-8 animate-fadeIn py-2">
      
      {/* Industrial Card Container */}
      <div className="bg-[#1E1E1E] border-2 border-zinc-700 hover:border-[#FFCD00]/70 rounded-2xl p-6 sm:p-10 shadow-2xl relative overflow-hidden transition-all">
        
        {/* Yellow Accent Corner Tag */}
        <div className="absolute top-0 right-0 bg-[#FFCD00] text-black text-[10px] font-extrabold uppercase px-4 py-1 rounded-bl-xl tracking-wider shadow">
          HEAVY EQUIPMENT FIELD SCANNER
        </div>

        <div className="text-center space-y-3 mb-8">
          <h2 className="font-heading text-3xl sm:text-4xl uppercase tracking-wider font-extrabold text-white">
            Scan Equipment QR Code
          </h2>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Point your device camera at the physical QR code asset tag on the machine frame or door panel.
          </p>
        </div>

        {/* Primary Scan QR Button */}
        <div className="flex flex-col items-center justify-center my-6">
          <button
            onClick={onOpenScanner}
            className="group relative w-full sm:w-80 py-5 px-6 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-2xl uppercase tracking-widest font-black rounded-xl shadow-[0_0_25px_rgba(255,205,0,0.3)] hover:shadow-[0_0_35px_rgba(255,205,0,0.5)] transition-all flex items-center justify-center gap-3 active:scale-98"
          >
            <Camera className="w-8 h-8 group-hover:scale-110 transition-transform" />
            <span>📷 SCAN QR</span>
          </button>
          <span className="text-[11px] text-zinc-500 mt-2 font-medium">
            Requires camera permissions
          </span>
        </div>

        {/* OR Divider */}
        <div className="relative my-8 flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-800"></div>
          </div>
          <div className="relative bg-[#1E1E1E] px-6 text-xs uppercase tracking-widest text-zinc-500 font-bold">
            ─────── OR ───────
          </div>
        </div>

        {/* Manual Equipment ID Fallback */}
        <div className="space-y-4 max-w-md mx-auto">
          <div className="text-center">
            <label htmlFor="equipment-id-input" className="block text-sm font-bold text-zinc-300 uppercase tracking-wider mb-1">
              Enter Equipment ID
            </label>
            <p className="text-xs text-zinc-500">
              Manual fallback if camera access is unavailable
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <input
                id="equipment-id-input"
                type="text"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value.toUpperCase())}
                placeholder="e.g. EQ1001"
                className="w-full px-4 py-3 bg-[#111111] border-2 border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-lg rounded-xl focus:outline-none transition-colors uppercase placeholder:text-zinc-600"
              />
            </div>
            <button
              type="submit"
              disabled={!manualIdInput.trim()}
              className="px-6 py-3 bg-zinc-800 hover:bg-[#FFCD00] text-white hover:text-black font-heading font-extrabold text-lg uppercase tracking-wider rounded-xl transition-all disabled:opacity-40 disabled:hover:bg-zinc-800 disabled:hover:text-white flex items-center gap-2"
            >
              <Search className="w-5 h-5" /> SEARCH
            </button>
          </form>

          {/* Search Error Alert */}
          {searchError && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-sm font-semibold rounded-xl flex items-center gap-2 animate-shake">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
              <span>{searchError}</span>
            </div>
          )}
        </div>

        {/* View Demo QR Codes Trigger */}
        <div className="mt-8 pt-6 border-t border-zinc-800/80 text-center">
          <button
            onClick={onOpenQrDirectory}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-[#FFCD00] border border-zinc-700 hover:border-[#FFCD00] rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            <QrCode className="w-4 h-4" /> [ View Demo QR Codes ]
          </button>
        </div>

      </div>

    </div>
  );
};
