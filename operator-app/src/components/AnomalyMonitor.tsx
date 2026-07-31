import React, { useState } from 'react';
import {
  Asset,
  RentalTransaction,
  AnomalyReport,
  WaitingListEntry,
  ReallocationRecord,
  OperatorOption,
} from '../types';
import { getQueueForAsset, buildReallocationReason } from '../utils/anomalyEngine';
import * as api from '../api';
import {
  AlertTriangle,
  Zap,
  RefreshCw,
  Users,
  ShieldCheck,
  CheckCircle2,
  ArrowRightLeft,
  Clock,
  ChevronDown,
  ChevronUp,
  Activity,
  Info,
} from 'lucide-react';
import { soundFx } from '../utils/audio';

interface AnomalyMonitorProps {
  assets: Asset[];
  transactions: RentalTransaction[];
  anomalies: AnomalyReport[];
  waitingList: WaitingListEntry[];
  reallocations: ReallocationRecord[];
  currentOperator: OperatorOption;
  operators: OperatorOption[];
  /** Real backend scan/live-check already ran — just resync local state. */
  onScanComplete: () => void;
  /** Real backend reallocation already ran — just resync local state. */
  onReallocated: () => void;
}

const SEVERITY_CONFIG = {
  HIGH: {
    bg: 'bg-red-950/70',
    border: 'border-red-700',
    text: 'text-red-300',
    badge: 'bg-red-900 border-red-700 text-red-300',
    dot: 'bg-red-400',
    label: 'HIGH',
  },
  MEDIUM: {
    bg: 'bg-amber-950/60',
    border: 'border-amber-700',
    text: 'text-amber-300',
    badge: 'bg-amber-900 border-amber-700 text-[#FFCD00]',
    dot: 'bg-[#FFCD00]',
    label: 'MEDIUM',
  },
  LOW: {
    bg: 'bg-zinc-900/60',
    border: 'border-zinc-700',
    text: 'text-zinc-300',
    badge: 'bg-zinc-800 border-zinc-700 text-zinc-300',
    dot: 'bg-zinc-400',
    label: 'LOW',
  },
};

const ANOMALY_LABELS: Record<string, string> = {
  ZERO_PRODUCTIVE_HOURS: 'Zero Productive Engine Hours',
  HIGH_IDLE_RATIO: 'Excessive Idle Time Ratio',
  OVERDUE: 'Overdue — Past Return Date',
  FUEL_ANOMALY: 'Abnormal Fuel Consumption',
  EXTENDED_NO_UPDATE: 'Extended No Status Update',
};

// Manual anomaly demo input form
interface DemoScanInputProps {
  asset: Asset;
  transaction: RentalTransaction;
  onScan: (engineHrs: number, idleHrs: number, fuelLevel: number) => void;
}
const DemoScanInput: React.FC<DemoScanInputProps> = ({ asset, transaction, onScan }) => {
  const [engineHrs, setEngineHrs] = useState(0);
  const [idleHrs, setIdleHrs] = useState(11);
  const [fuelLevel, setFuelLevel] = useState(asset.fuel_level);
  return (
    <div className="mt-3 bg-[#111111] p-3 rounded-xl border border-zinc-800 space-y-3">
      <p className="text-[11px] uppercase font-bold tracking-wider text-[#FFCD00]">
        Enter live meter readings to trigger anomaly scan:
      </p>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Engine Hrs Used</label>
          <input
            type="number" step="0.5" value={engineHrs}
            onChange={e => setEngineHrs(parseFloat(e.target.value) || 0)}
            className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code text-xs rounded-lg focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Idle Hrs</label>
          <input
            type="number" step="0.5" value={idleHrs}
            onChange={e => setIdleHrs(parseFloat(e.target.value) || 0)}
            className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code text-xs rounded-lg focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Fuel % Now</label>
          <input
            type="number" min="0" max="100" value={fuelLevel}
            onChange={e => setFuelLevel(parseInt(e.target.value) || 0)}
            className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code text-xs rounded-lg focus:outline-none"
          />
        </div>
      </div>
      <button
        onClick={() => onScan(engineHrs, idleHrs, fuelLevel)}
        className="w-full py-2 bg-red-900/80 hover:bg-red-800 border border-red-700 text-red-200 font-bold text-xs uppercase rounded-lg transition-colors flex items-center justify-center gap-1.5"
      >
        <Zap className="w-3.5 h-3.5" /> Run Anomaly Scan with These Values
      </button>
    </div>
  );
};

export const AnomalyMonitor: React.FC<AnomalyMonitorProps> = ({
  assets,
  transactions,
  anomalies,
  waitingList,
  reallocations,
  currentOperator,
  operators,
  onScanComplete,
  onReallocated,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [reallocationConfirm, setReallocationConfirm] = useState<{
    asset: Asset;
    anomaly: AnomalyReport;
    nextEntry: WaitingListEntry;
  } | null>(null);
  const [reallocationNote, setReallocationNote] = useState('');
  const [justReallocated, setJustReallocated] = useState<string | null>(null);
  const [reallocationError, setReallocationError] = useState<string | null>(null);
  const [reallocating, setReallocating] = useState(false);

  const rentedAssets = assets.filter(a => a.status === 'RENTED');
  const activeAnomalies = anomalies.filter(a => !a.resolved);
  const unresolvedHighCount = activeAnomalies.filter(a => a.severity === 'HIGH').length;

  const handleRunFullScan = async () => {
    setIsScanning(true);
    try {
      await api.runFullScan();
      onScanComplete();
    } finally {
      setIsScanning(false);
    }
  };

  const handleDemoScan = async (asset: Asset, engineHrs: number, idleHrs: number) => {
    const txn = transactions.find(t => t.equipment_id === asset.id && t.status === 'ACTIVE');
    if (!txn) return;
    const newCount = await api.liveCheck({ equipmentId: asset.id, engineHours: engineHrs, idleHours: idleHrs });
    if (newCount > 0) soundFx.playWarningSound();
    onScanComplete();
  };

  const handleConfirmReallocation = async () => {
    if (!reallocationConfirm) return;
    const { asset, anomaly, nextEntry } = reallocationConfirm;

    const reason =
      reallocationNote.trim() ||
      buildReallocationReason(
        anomaly.anomaly_type,
        asset.operator ?? '',
        nextEntry.operator_id,
        anomaly.metric_details
      );

    const alertId = parseInt(anomaly.id.replace('ALT-', ''), 10);
    setReallocationError(null);
    setReallocating(true);
    try {
      await api.reallocate({ alertId, note: reason });
      soundFx.playSuccessSound();
      onReallocated();
      setReallocationConfirm(null);
      setReallocationNote('');
      setJustReallocated(asset.id);
      setTimeout(() => setJustReallocated(null), 4000);
    } catch (err) {
      setReallocationError(err instanceof Error ? err.message : 'Reallocation failed.');
    } finally {
      setReallocating(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-fadeIn py-2">

      {/* Reallocation Success Toast */}
      {justReallocated && (
        <div className="fixed top-20 right-6 z-50 bg-emerald-900 border-2 border-emerald-500 text-emerald-200 px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-sm font-bold animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          Asset {justReallocated} successfully reallocated!
        </div>
      )}

      {/* Header Panel */}
      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-900/80 border border-red-700 rounded-xl text-red-400">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-white">
                  Anomaly Monitor & Smart Reallocation
                </h2>
                <p className="text-xs text-zinc-400">
                  Real-time usage analysis · Waiting queue management · Intelligent reallocation
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Alert counts */}
            <div className="flex items-center gap-2">
              {unresolvedHighCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-950 border border-red-700 text-red-400 text-xs font-bold rounded-full animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-red-400"></span>
                  {unresolvedHighCount} HIGH SEVERITY
                </span>
              )}
              <span className="text-xs text-zinc-400 font-mono-code">
                {activeAnomalies.length} active · {anomalies.filter(a => a.resolved).length} resolved
              </span>
            </div>

            <button
              onClick={handleRunFullScan}
              disabled={isScanning}
              className="flex items-center gap-2 px-4 py-2 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading font-extrabold text-sm uppercase rounded-xl transition-all disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning...' : 'Run Full Fleet Scan'}
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="mt-4 pt-4 border-t border-zinc-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-zinc-900/60 p-3 rounded-xl border border-zinc-800 text-center">
            <div className="text-2xl font-black font-heading text-white">{rentedAssets.length}</div>
            <div className="text-[10px] uppercase text-zinc-400 font-bold mt-0.5">Rented Assets</div>
          </div>
          <div className="bg-red-950/40 p-3 rounded-xl border border-red-900/60 text-center">
            <div className="text-2xl font-black font-heading text-red-300">{activeAnomalies.length}</div>
            <div className="text-[10px] uppercase text-zinc-400 font-bold mt-0.5">Active Anomalies</div>
          </div>
          <div className="bg-amber-950/40 p-3 rounded-xl border border-amber-900/60 text-center">
            <div className="text-2xl font-black font-heading text-[#FFCD00]">{waitingList.length}</div>
            <div className="text-[10px] uppercase text-zinc-400 font-bold mt-0.5">In Waiting Queue</div>
          </div>
          <div className="bg-emerald-950/40 p-3 rounded-xl border border-emerald-900/60 text-center">
            <div className="text-2xl font-black font-heading text-emerald-400">{reallocations.length}</div>
            <div className="text-[10px] uppercase text-zinc-400 font-bold mt-0.5">Reallocations Done</div>
          </div>
        </div>
      </div>

      {/* Active Anomalies + Reallocation Actions */}
      <div className="space-y-4">
        <h3 className="font-heading text-xl uppercase tracking-wider font-bold text-zinc-300 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-red-400" /> Active Anomalies
        </h3>

        {activeAnomalies.length === 0 && (
          <div className="bg-[#1E1E1E] border border-zinc-800 rounded-2xl p-8 text-center text-zinc-500">
            <ShieldCheck className="w-10 h-10 text-emerald-500/60 mx-auto mb-3" />
            <div className="font-bold text-zinc-300 mb-1">No anomalies detected</div>
            <div className="text-xs">Run a fleet scan or enter live meter readings below to check for usage irregularities.</div>
          </div>
        )}

        {activeAnomalies.map(anomaly => {
          const cfg = SEVERITY_CONFIG[anomaly.severity];
          const assetObj = assets.find(a => a.id === anomaly.equipment_id);
          const queue = getQueueForAsset(waitingList, anomaly.equipment_id);
          const nextInQueue = queue[0];
          const nextOpObj = nextInQueue ? operators.find(o => o.id === nextInQueue.operator_id) : null;
          const assignedOp = operators.find(o => o.id === anomaly.operator_id);

          return (
            <div
              key={anomaly.id}
              className={`rounded-2xl border-2 ${cfg.border} ${cfg.bg} p-5 space-y-4 shadow-xl`}
            >
              {/* Anomaly Header */}
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${cfg.dot} animate-pulse shrink-0 mt-1`} />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-code font-black text-xl text-white">{anomaly.equipment_id}</span>
                      <span className="font-heading text-lg text-[#FFCD00] uppercase">{anomaly.equipment_name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cfg.badge}`}>
                        {cfg.label}
                      </span>
                    </div>
                    <div className={`font-bold text-sm ${cfg.text} mt-0.5`}>
                      {ANOMALY_LABELS[anomaly.anomaly_type] || anomaly.anomaly_type}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-zinc-400 text-right shrink-0">
                  <div className="font-mono-code">{anomaly.id}</div>
                  <div>{new Date(anomaly.detected_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
                </div>
              </div>

              {/* Description */}
              <p className="text-xs text-zinc-300 leading-relaxed border-l-2 border-zinc-700 pl-3">
                {anomaly.description}
              </p>

              {/* Metric Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(anomaly.metric_details).map(([key, val]) => (
                  <div key={key} className="bg-black/30 px-3 py-2 rounded-lg border border-zinc-800/60 text-center">
                    <div className="text-[10px] text-zinc-500 uppercase font-bold">{key.replace(/_/g, ' ')}</div>
                    <div className="font-mono-code font-bold text-xs text-zinc-200 mt-0.5">{String(val)}</div>
                  </div>
                ))}
              </div>

              {/* Current Operator + Waiting Queue */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-black/30 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">Current Assigned Operator</div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-amber-950 border border-amber-800 rounded-lg flex items-center justify-center">
                      <span className="text-[#FFCD00] text-xs font-black">
                        {(assignedOp?.id || anomaly.operator_id).slice(2)}
                      </span>
                    </div>
                    <div>
                      <div className="font-mono-code font-bold text-xs text-[#FFCD00]">{anomaly.operator_id}</div>
                      <div className="text-xs text-zinc-400">
                        {assignedOp?.name.replace(`${assignedOp.id} - `, '') || '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-black/30 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1 flex items-center gap-1">
                    <Users className="w-3 h-3" /> Waiting Queue ({queue.length})
                  </div>
                  {queue.length === 0 ? (
                    <div className="text-xs text-zinc-500 italic">No one waiting for this asset</div>
                  ) : (
                    <div className="space-y-1">
                      {queue.slice(0, 2).map((e, i) => (
                        <div key={e.id} className="flex items-center gap-2 text-xs">
                          <span className={`w-5 h-5 rounded flex items-center justify-center font-bold text-[10px] ${i === 0 ? 'bg-[#FFCD00] text-black' : 'bg-zinc-800 text-zinc-300'}`}>
                            #{i + 1}
                          </span>
                          <span className="font-mono-code font-bold text-white">{e.operator_id}</span>
                          <span className="text-zinc-400 truncate max-w-[100px]">{e.reason}</span>
                        </div>
                      ))}
                      {queue.length > 2 && (
                        <div className="text-[10px] text-zinc-500">+{queue.length - 2} more in queue</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Reallocation Action */}
              {nextInQueue && assetObj && (
                <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-emerald-300">Reallocation available:</span>
                      <span className="text-zinc-300">
                        Reassign from <span className="font-mono-code text-[#FFCD00]">{anomaly.operator_id}</span>
                        {' → '}
                        <span className="font-mono-code text-emerald-300">{nextInQueue.operator_id}</span>
                        <span className="text-zinc-400"> ({nextOpObj?.name.replace(`${nextInQueue.operator_id} - `, '') || nextInQueue.operator_name})</span>
                      </span>
                    </div>
                    <button
                      onClick={() => setReallocationConfirm({ asset: assetObj, anomaly, nextEntry: nextInQueue })}
                      className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition-colors uppercase"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Reallocate Now
                    </button>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Reason preview: {buildReallocationReason(anomaly.anomaly_type, anomaly.operator_id, nextInQueue.operator_id, anomaly.metric_details).slice(0, 120)}…
                  </div>
                </div>
              )}

              {!nextInQueue && assetObj && (
                <div className="text-xs text-zinc-500 bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 flex items-center gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                  No operators in waiting list for this asset — reallocation unavailable. Operators must scan this asset to join the queue.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Per-Asset Demo Scan Section */}
      <div className="space-y-4">
        <h3 className="font-heading text-xl uppercase tracking-wider font-bold text-zinc-300 flex items-center gap-2">
          <Zap className="w-5 h-5 text-[#FFCD00]" /> Live Meter Input — Trigger Anomaly Detection
        </h3>
        <p className="text-xs text-zinc-400">
          Enter real-time meter readings for any active rental to instantly run the anomaly engine.
          Try: <span className="text-[#FFCD00] font-mono-code">Engine hrs = 0, Idle hrs = 11</span> to trigger a HIGH severity anomaly.
        </p>

        {rentedAssets.length === 0 && (
          <div className="bg-[#1E1E1E] border border-zinc-800 rounded-2xl p-6 text-center text-zinc-500 text-sm">
            No assets currently rented. Check out an asset to start anomaly monitoring.
          </div>
        )}

        <div className="space-y-3">
          {rentedAssets.map(asset => {
            const txn = transactions.find(t => t.equipment_id === asset.id && t.status === 'ACTIVE');
            if (!txn) return null;
            const isExpanded = expandedAssetId === asset.id;
            const assetAnomalies = activeAnomalies.filter(a => a.equipment_id === asset.id);
            const queue = getQueueForAsset(waitingList, asset.id);

            return (
              <div key={asset.id} className="bg-[#1E1E1E] border border-zinc-800 rounded-xl overflow-hidden">
                <button
                  onClick={() => setExpandedAssetId(isExpanded ? null : asset.id)}
                  className="w-full flex items-center justify-between p-4 hover:bg-zinc-800/40 transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-code font-black text-lg text-[#FFCD00]">{asset.id}</span>
                    <span className="font-bold text-zinc-200 text-sm uppercase">{asset.name}</span>
                    <span className="text-xs text-zinc-400">→ {asset.operator}</span>
                    {assetAnomalies.length > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-red-950 border border-red-800 text-red-400 rounded-full">
                        {assetAnomalies.length} anomal{assetAnomalies.length === 1 ? 'y' : 'ies'}
                      </span>
                    )}
                    {queue.length > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-950 border border-amber-800 text-[#FFCD00] rounded-full">
                        {queue.length} waiting
                      </span>
                    )}
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 border-t border-zinc-800">
                    <DemoScanInput
                      asset={asset}
                      transaction={txn}
                      onScan={(e, i) => handleDemoScan(asset, e, i)}
                    />
                    {queue.length > 0 && (
                      <div className="mt-3 text-xs text-zinc-400">
                        <span className="font-bold text-zinc-300">Queue:</span>{' '}
                        {queue.map(e => e.operator_id).join(' → ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Reallocation History */}
      {reallocations.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-heading text-xl uppercase tracking-wider font-bold text-zinc-300 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" /> Reallocation Audit Log
          </h3>
          <div className="bg-[#1E1E1E] border border-zinc-800 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#111111] text-zinc-400 border-b border-zinc-800 text-[11px] uppercase font-bold">
                  <th className="py-3 px-4">Record ID</th>
                  <th className="py-3 px-4">Asset</th>
                  <th className="py-3 px-4">From</th>
                  <th className="py-3 px-4">To</th>
                  <th className="py-3 px-4">When</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Reason (preview)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-xs">
                {reallocations.map(r => (
                  <tr key={r.id} className="hover:bg-zinc-900/40">
                    <td className="py-3 px-4 font-mono-code text-zinc-400">{r.id}</td>
                    <td className="py-3 px-4 font-mono-code font-bold text-[#FFCD00]">{r.equipment_id}</td>
                    <td className="py-3 px-4 text-red-400 font-bold">{r.from_operator_id}</td>
                    <td className="py-3 px-4 text-emerald-400 font-bold">{r.to_operator_id}</td>
                    <td className="py-3 px-4 text-zinc-300">
                      {new Date(r.reallocated_at).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="py-3 px-4 text-zinc-400 max-w-xs hidden sm:table-cell">
                      <span className="line-clamp-2">{r.reason.slice(0, 90)}…</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reallocation Confirmation Modal */}
      {reallocationConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-[#111111] px-5 py-4 border-b border-zinc-800 flex items-center gap-3">
              <ArrowRightLeft className="w-5 h-5 text-[#FFCD00]" />
              <h3 className="font-heading text-xl uppercase font-bold text-white">Confirm Reallocation</h3>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 items-center gap-3 text-center">
                <div className="bg-red-950/50 border border-red-800 p-3 rounded-xl">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">From</div>
                  <div className="font-mono-code font-black text-lg text-red-300 mt-1">
                    {reallocationConfirm.asset.operator}
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <ArrowRightLeft className="w-6 h-6 text-[#FFCD00]" />
                  <span className="text-[10px] text-zinc-400 font-mono-code">{reallocationConfirm.asset.id}</span>
                </div>
                <div className="bg-emerald-950/50 border border-emerald-800 p-3 rounded-xl">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">To</div>
                  <div className="font-mono-code font-black text-lg text-emerald-300 mt-1">
                    {reallocationConfirm.nextEntry.operator_id}
                  </div>
                </div>
              </div>

              <div className="bg-[#111111] border border-zinc-800 p-3 rounded-xl text-xs text-zinc-300 leading-relaxed">
                <div className="text-[10px] uppercase font-bold text-[#FFCD00] mb-1.5">Anomaly Trigger:</div>
                {ANOMALY_LABELS[reallocationConfirm.anomaly.anomaly_type]}
                {' — '}
                {reallocationConfirm.anomaly.description.slice(0, 100)}…
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                  Reallocation Note (optional — auto-generated if blank)
                </label>
                <textarea
                  rows={3}
                  value={reallocationNote}
                  onChange={e => setReallocationNote(e.target.value)}
                  placeholder={buildReallocationReason(
                    reallocationConfirm.anomaly.anomaly_type,
                    reallocationConfirm.asset.operator ?? '',
                    reallocationConfirm.nextEntry.operator_id,
                    reallocationConfirm.anomaly.metric_details
                  ).slice(0, 120) + '...'}
                  className="w-full px-3 py-2.5 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white text-xs rounded-xl focus:outline-none resize-none"
                />
              </div>

              {reallocationError && (
                <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs font-semibold rounded-xl">
                  {reallocationError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => { setReallocationConfirm(null); setReallocationNote(''); setReallocationError(null); }}
                  disabled={reallocating}
                  className="flex-1 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmReallocation}
                  disabled={reallocating}
                  className="flex-1 py-2.5 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading font-extrabold text-sm uppercase rounded-xl transition-all disabled:opacity-50"
                >
                  {reallocating ? 'Reallocating…' : 'Confirm Reallocation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
