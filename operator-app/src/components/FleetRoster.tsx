import React from 'react';
import { Asset } from '../types';
import { Truck, CheckCircle2, AlertOctagon, Wrench, MapPin, User, Gauge, Fuel, QrCode, Play } from 'lucide-react';

interface FleetRosterProps {
  assets: Asset[];
  onSelectAsset: (assetId: string) => void;
  onOpenQrDirectory: () => void;
}

export const FleetRoster: React.FC<FleetRosterProps> = ({
  assets,
  onSelectAsset,
  onOpenQrDirectory
}) => {
  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-fadeIn py-2">
      
      {/* Top Banner */}
      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#FFCD00] text-black rounded-lg">
              <Truck className="w-6 h-6" />
            </div>
            <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-white">
              Fleet Equipment Roster
            </h2>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Real-time custody tracking and operational status across all mining & construction site assets.
          </p>
        </div>

        <button
          onClick={onOpenQrDirectory}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading font-extrabold text-sm uppercase rounded-xl transition-all shadow"
        >
          <QrCode className="w-4 h-4" /> View QR Codes
        </button>
      </div>

      {/* Grid of Equipment Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {assets.map((asset) => (
          <div
            key={asset.id}
            className="bg-[#1E1E1E] border-2 border-zinc-800 hover:border-[#FFCD00]/70 rounded-2xl p-5 space-y-4 shadow-xl transition-all group relative overflow-hidden"
          >
            {/* Top Row: ID & Status */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <span className="font-mono-code font-black text-2xl text-white group-hover:text-[#FFCD00] transition-colors">
                  {asset.id}
                </span>
                <div className="font-heading font-extrabold text-lg uppercase text-[#FFCD00]">
                  {asset.name}
                </div>
              </div>

              {/* Status Badges per requirements */}
              {asset.status === 'AVAILABLE' && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 bg-emerald-950/90 border border-emerald-500 text-emerald-400 rounded-full shadow">
                  <CheckCircle2 className="w-4 h-4" /> AVAILABLE
                </span>
              )}

              {asset.status === 'RENTED' && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 bg-amber-950/90 border border-[#FFCD00] text-[#FFCD00] rounded-full shadow">
                  <AlertOctagon className="w-4 h-4" /> RENTED
                </span>
              )}

              {asset.status === 'MAINTENANCE' && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 bg-red-950/90 border border-red-500 text-red-400 rounded-full shadow">
                  <Wrench className="w-4 h-4" /> MAINTENANCE
                </span>
              )}
            </div>

            {/* Model & Specs */}
            <div className="text-xs text-zinc-400 font-medium">
              {asset.model}
            </div>

            {/* Metrics List */}
            <div className="bg-[#111111] p-3 rounded-xl border border-zinc-800/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FFCD00]" /> Location
                </span>
                <span className="font-bold text-white">{asset.site || 'Main Depot Yard'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#FFCD00]" /> Operator
                </span>
                <span className="font-bold text-white">{asset.operator || 'Unassigned'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#FFCD00]" /> Engine Meter
                </span>
                <span className="font-mono-code font-bold text-white">{asset.engine_hours} hrs</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-[#FFCD00]" /> Fuel Level
                </span>
                <span className="font-mono-code font-bold text-[#FFCD00]">{asset.fuel_level}%</span>
              </div>
            </div>

            {/* Action Trigger Button */}
            <button
              onClick={() => onSelectAsset(asset.id)}
              className="w-full py-3 bg-zinc-800 hover:bg-[#FFCD00] text-white hover:text-black font-heading font-extrabold text-sm uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 group-hover:shadow-md"
            >
              <Play className="w-4 h-4 fill-current" /> Select & Process Custody
            </button>
          </div>
        ))}
      </div>

    </div>
  );
};
