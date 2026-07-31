import React, { useEffect } from 'react';
import { Asset, OperatorOption } from '../types';
import {
  CheckCircle2,
  AlertOctagon,
  Wrench,
  ArrowRight,
  ArrowLeft,
  MapPin,
  User,
  Clock,
  Gauge,
  Fuel,
  Users,
} from 'lucide-react';
import { soundFx } from '../utils/audio';

interface EquipmentFoundCardProps {
  asset: Asset;
  currentOperator: OperatorOption;
  onProceedToWorkflow: () => void;
  onJoinWaitingList: () => void;
  onBackToScan: () => void;
}

export const EquipmentFoundCard: React.FC<EquipmentFoundCardProps> = ({
  asset,
  currentOperator,
  onProceedToWorkflow,
  onJoinWaitingList,
  onBackToScan,
}) => {
  useEffect(() => {
    if (asset.status === 'MAINTENANCE') soundFx.playWarningSound();
  }, [asset]);

  const formattedDate = asset.last_updated
    ? new Date(asset.last_updated).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Just now';

  // Determine if this operator is the assigned one for RENTED assets
  const isAssignedOperator = !asset.operator || asset.operator === currentOperator.id;
  const isRentedByOther = asset.status === 'RENTED' && !isAssignedOperator;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
      <button
        onClick={onBackToScan}
        className="inline-flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Scanner
      </button>

      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 relative overflow-hidden">

        {/* Ping dot + found header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#FFCD00] animate-ping"></span>
            <h2 className="font-heading text-xl uppercase tracking-widest text-[#FFCD00] font-bold">
              Equipment Found
            </h2>
          </div>
          <span className="font-mono-code text-xs text-zinc-400 font-semibold bg-zinc-900 px-3 py-1 rounded-md border border-zinc-800">
            SN: {asset.serial_number}
          </span>
        </div>

        {/* Equipment ID + Status */}
        <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="font-mono-code font-black text-3xl text-white tracking-wider">{asset.id}</div>
            <div className="font-heading text-2xl uppercase tracking-wide text-[#FFCD00] font-bold mt-0.5">{asset.name}</div>
            <div className="text-xs text-zinc-400 mt-1">{asset.model}</div>
          </div>

          <div>
            {asset.status === 'AVAILABLE' && (
              <div className="bg-emerald-950/90 border-2 border-emerald-500 text-emerald-300 px-4 py-2 rounded-xl text-center shadow-lg">
                <div className="text-[10px] uppercase font-bold tracking-widest text-emerald-400">Current Status</div>
                <div className="font-heading font-extrabold text-xl tracking-wider flex items-center justify-center gap-1.5 mt-0.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" /> AVAILABLE
                </div>
              </div>
            )}
            {asset.status === 'RENTED' && (
              <div className="bg-amber-950/90 border-2 border-[#FFCD00] text-[#FFCD00] px-4 py-2 rounded-xl text-center shadow-lg">
                <div className="text-[10px] uppercase font-bold tracking-widest text-amber-400">Current Status</div>
                <div className="font-heading font-extrabold text-xl tracking-wider flex items-center justify-center gap-1.5 mt-0.5">
                  <AlertOctagon className="w-5 h-5 text-[#FFCD00]" /> RENTED
                </div>
                {isRentedByOther && (
                  <div className="text-[10px] text-amber-300 mt-1 font-semibold">
                    Assigned to: {asset.operator}
                  </div>
                )}
              </div>
            )}
            {asset.status === 'MAINTENANCE' && (
              <div className="bg-red-950/90 border-2 border-red-500 text-red-300 px-4 py-2 rounded-xl text-center shadow-lg">
                <div className="text-[10px] uppercase font-bold tracking-widest text-red-400">Current Status</div>
                <div className="font-heading font-extrabold text-xl tracking-wider flex items-center justify-center gap-1.5 mt-0.5">
                  <Wrench className="w-5 h-5 text-red-400" /> MAINTENANCE
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Rented-by-other warning */}
        {isRentedByOther && (
          <div className="bg-amber-950/40 border border-amber-700/60 rounded-xl p-4 flex items-start gap-3">
            <Users className="w-5 h-5 text-[#FFCD00] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <span className="font-bold text-[#FFCD00]">This asset is currently checked out to {asset.operator}.</span>
              <span className="text-zinc-300 ml-1">
                You can join the waiting list and the Anomaly Monitor will automatically flag this asset for
                reallocation if usage irregularities (high idle time, zero productive hours, overdue return) are detected.
              </span>
            </div>
          </div>
        )}

        {/* Equipment Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800/80 flex items-center gap-3">
            <div className="p-2.5 bg-zinc-800 text-[#FFCD00] rounded-lg"><MapPin className="w-5 h-5" /></div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">Current Site</div>
              <div className="font-bold text-sm text-zinc-100">{asset.site || 'Main Depot Yard'}</div>
            </div>
          </div>
          <div className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800/80 flex items-center gap-3">
            <div className="p-2.5 bg-zinc-800 text-[#FFCD00] rounded-lg"><User className="w-5 h-5" /></div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">Current Operator</div>
              <div className="font-bold text-sm text-zinc-100">{asset.operator || 'Unassigned'}</div>
            </div>
          </div>
          <div className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800/80 flex items-center gap-3">
            <div className="p-2.5 bg-zinc-800 text-[#FFCD00] rounded-lg"><Gauge className="w-5 h-5" /></div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">Engine Meter</div>
              <div className="font-bold text-sm text-zinc-100">{asset.engine_hours} hrs</div>
            </div>
          </div>
          <div className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800/80 flex items-center gap-3">
            <div className="p-2.5 bg-zinc-800 text-[#FFCD00] rounded-lg"><Fuel className="w-5 h-5" /></div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">Fuel Level</div>
              <div className="font-bold text-sm text-zinc-100">{asset.fuel_level}%</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-zinc-400 pt-2 border-t border-zinc-800/60">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-zinc-500" /> Last Updated: {formattedDate}
          </span>
          <span className="font-mono-code text-[11px]">ID: {asset.id}</span>
        </div>

        {/* Action Buttons — branched by status + who's scanning */}
        <div className="pt-2 space-y-3">
          {/* AVAILABLE → Check-Out for anyone */}
          {asset.status === 'AVAILABLE' && (
            <button
              onClick={onProceedToWorkflow}
              className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-xl uppercase tracking-wider font-extrabold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 group"
            >
              <span>PROCEED TO CHECK-OUT</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          )}

          {/* RENTED + this is the assigned operator → Check-In */}
          {asset.status === 'RENTED' && isAssignedOperator && (
            <button
              onClick={onProceedToWorkflow}
              className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-xl uppercase tracking-wider font-extrabold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 group"
            >
              <span>PROCEED TO CHECK-IN</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          )}

          {/* RENTED + different operator → Join Waiting List */}
          {isRentedByOther && (
            <button
              onClick={onJoinWaitingList}
              className="w-full py-4 bg-zinc-800 hover:bg-zinc-700 border-2 border-[#FFCD00]/50 hover:border-[#FFCD00] text-white font-heading text-xl uppercase tracking-wider font-extrabold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 group"
            >
              <Users className="w-5 h-5 text-[#FFCD00]" />
              <span>JOIN WAITING LIST</span>
              <ArrowRight className="w-5 h-5 text-[#FFCD00] group-hover:translate-x-1 transition-transform" />
            </button>
          )}

          {/* MAINTENANCE → block */}
          {asset.status === 'MAINTENANCE' && (
            <div className="bg-red-950/80 border border-red-700 p-4 rounded-xl space-y-3 text-center">
              <p className="text-sm font-bold text-red-200">
                ⚠️ Equipment is currently under maintenance and cannot be checked out.
              </p>
              <button
                onClick={onBackToScan}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-lg transition-colors"
              >
                Scan Another Asset
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
