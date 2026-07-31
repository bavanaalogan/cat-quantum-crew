import React, { useState } from 'react';
import { Asset, WaitingListEntry, OperatorOption } from '../types';
import * as api from '../api';
import { Clock, Users, ArrowLeft, AlertOctagon, CheckCircle2, Timer, HardHat } from 'lucide-react';

interface WaitingListModalProps {
  /** The asset that is currently RENTED */
  asset: Asset;
  /** The operator currently logged in who scanned this asset */
  currentOperator: OperatorOption;
  /** The existing wait queue for this asset */
  existingQueue: WaitingListEntry[];
  /** Called after the operator successfully joins the real queue */
  onJoined: () => void;
  /** Called to go back */
  onBack: () => void;
}

export const WaitingListModal: React.FC<WaitingListModalProps> = ({
  asset,
  currentOperator,
  existingQueue,
  onJoined,
  onBack,
}) => {
  const [reason, setReason] = useState('');
  const [joined, setJoined] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const alreadyInQueue = existingQueue.some(e => e.operator_id === currentOperator.id);
  const myPosition = existingQueue.findIndex(e => e.operator_id === currentOperator.id);

  const checkoutDate = asset.check_out_time
    ? new Date(asset.check_out_time).toLocaleDateString('en-US', { day: '2-digit', month: 'short' })
    : '—';

  const expectedReturn = asset.expected_return || '—';

  const handleJoin = async () => {
    if (!reason.trim()) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.joinWaitlist({ equipmentId: asset.id, reason: reason.trim() });
      onJoined();
      setJoined(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join the waiting list.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Success State ──────────────────────────────────────────────────────────
  if (joined) {
    const newPosition = existingQueue.length + 1;
    return (
      <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
        <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-8 shadow-2xl text-center space-y-6">
          <div className="inline-flex p-4 bg-amber-950/80 border-2 border-[#FFCD00] rounded-full text-[#FFCD00]">
            <CheckCircle2 className="w-12 h-12" />
          </div>
          <div>
            <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-white">
              Added to Waiting List
            </h2>
            <p className="text-zinc-400 text-sm mt-2">
              You will be notified when <span className="text-[#FFCD00] font-bold">{asset.id}</span> becomes available or is reallocated.
            </p>
          </div>
          <div className="bg-[#111111] rounded-xl border border-zinc-800 p-5 text-left space-y-3">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-zinc-500">Your Position</div>
                <div className="font-heading text-3xl font-black text-[#FFCD00]">#{newPosition}</div>
              </div>
              <div>
                <div className="text-zinc-500">Equipment</div>
                <div className="font-mono-code font-black text-xl text-white">{asset.id}</div>
              </div>
              <div>
                <div className="text-zinc-500">Current Operator</div>
                <div className="font-bold text-zinc-200">{asset.operator}</div>
              </div>
              <div>
                <div className="text-zinc-500">Expected Return</div>
                <div className="font-bold text-[#FFCD00]">{expectedReturn}</div>
              </div>
            </div>
          </div>
          <div className="text-xs text-zinc-400 bg-zinc-900/60 border border-zinc-800 p-3 rounded-xl">
            💡 If the system detects a usage anomaly (high idle time, overdue, zero productive hours),
            it will flag this asset for priority reallocation to your position.
          </div>
          <button
            onClick={onBack}
            className="w-full py-3 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading text-xl uppercase font-black rounded-xl transition-all"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ── Join Queue Form ────────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-2xl mx-auto space-y-5 animate-fadeIn py-2">
      <button onClick={onBack} className="inline-flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Asset Status Banner */}
      <div className="bg-amber-950/40 border-2 border-[#FFCD00] rounded-2xl p-5 flex items-center gap-4">
        <div className="p-3 bg-[#FFCD00] text-black rounded-xl shrink-0">
          <AlertOctagon className="w-7 h-7" />
        </div>
        <div>
          <div className="font-mono-code font-black text-2xl text-white">{asset.id}</div>
          <div className="font-heading text-xl text-[#FFCD00] uppercase">{asset.name} — Currently Rented</div>
          <div className="text-xs text-zinc-300 mt-1">
            Assigned to <span className="font-bold text-white">{asset.operator}</span> since {checkoutDate}
            {asset.expected_return && ` · Expected return: ${asset.expected_return}`}
          </div>
        </div>
      </div>

      {/* Current Queue */}
      <div className="bg-[#1E1E1E] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xl uppercase font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#FFCD00]" /> Current Waiting Queue
          </h3>
          <span className="text-xs font-bold text-zinc-400 font-mono-code">
            {existingQueue.length} {existingQueue.length === 1 ? 'person' : 'people'} waiting
          </span>
        </div>

        {existingQueue.length === 0 ? (
          <div className="py-4 text-center text-zinc-500 text-sm">
            No one is currently waiting. You'd be first in line!
          </div>
        ) : (
          <div className="space-y-2">
            {existingQueue.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center gap-3 p-3 rounded-xl border text-xs ${
                  entry.operator_id === currentOperator.id
                    ? 'bg-[#FFCD00]/10 border-[#FFCD00]/50'
                    : 'bg-zinc-900/60 border-zinc-800'
                }`}
              >
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                  idx === 0 ? 'bg-[#FFCD00] text-black' : 'bg-zinc-800 text-zinc-300'
                }`}>
                  #{idx + 1}
                </div>
                <div className="flex-1">
                  <div className="font-mono-code font-bold text-white">{entry.operator_id}</div>
                  <div className="text-zinc-400 mt-0.5 line-clamp-1">{entry.reason}</div>
                </div>
                <div className="text-zinc-500 text-right whitespace-nowrap">
                  {new Date(entry.requested_at).toLocaleDateString('en-US', { day: '2-digit', month: 'short' })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Join Queue / Already In Queue */}
      {alreadyInQueue ? (
        <div className="bg-[#1E1E1E] border border-zinc-700 rounded-2xl p-5 text-center space-y-3">
          <div className="inline-flex p-2 bg-[#FFCD00]/10 border border-[#FFCD00]/40 rounded-full text-[#FFCD00]">
            <Timer className="w-6 h-6" />
          </div>
          <div>
            <div className="font-heading text-xl font-bold text-white uppercase">You're Already in Queue</div>
            <div className="text-sm text-zinc-400 mt-1">
              Your position: <span className="text-[#FFCD00] font-bold">#{myPosition + 1}</span>
            </div>
          </div>
          <button onClick={onBack} className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-xl text-sm transition-colors">
            Return to Dashboard
          </button>
        </div>
      ) : (
        <div className="bg-[#1E1E1E] border-2 border-zinc-700 hover:border-[#FFCD00]/50 rounded-2xl p-5 space-y-4 transition-all">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#FFCD00] text-black rounded-xl">
              <HardHat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading text-xl uppercase font-bold text-white">Join the Waiting List</h3>
              <p className="text-xs text-zinc-400">You'll be queued for this asset. The system will auto-flag anomalies and may reallocate to you.</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
              Your Requesting Operator
            </label>
            <div className="flex items-center gap-2 px-4 py-3 bg-[#111111] border border-zinc-700 rounded-xl text-sm">
              <HardHat className="w-4 h-4 text-[#FFCD00]" />
              <span className="font-mono-code font-bold text-[#FFCD00]">{currentOperator.id}</span>
              <span className="text-zinc-300">— {currentOperator.name.replace(`${currentOperator.id} - `, '')}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
              Reason for Request <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="e.g. Urgent excavation required at Site S003 — compressor trench prep. No alternative equipment available on site."
              className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white text-sm rounded-xl focus:outline-none transition-colors resize-none"
            />
          </div>

          <div className="text-xs text-zinc-500 bg-zinc-900/60 border border-zinc-800 p-3 rounded-xl flex items-start gap-2">
            <Clock className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
            <span>
              Your position will be <strong className="text-zinc-300">#{existingQueue.length + 1}</strong> in queue.
              The Anomaly Monitor will continuously scan this asset's usage and trigger reallocation if misuse is detected.
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs font-semibold rounded-xl">
              {errorMsg}
            </div>
          )}

          <button
            onClick={handleJoin}
            disabled={!reason.trim() || submitting}
            className="w-full py-4 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading text-xl uppercase tracking-wider font-black rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? 'JOINING…' : 'JOIN WAITING LIST'}
          </button>
        </div>
      )}
    </div>
  );
};
