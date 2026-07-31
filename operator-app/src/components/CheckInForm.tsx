import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Asset, RentalTransaction, ReturnCondition, SiteOption, OperatorOption } from '../types';
import * as api from '../api';
import { calculateDurationStr } from '../utils/storage';
import { CheckCircle2, AlertTriangle, ArrowLeft, Calendar, User, MapPin, Gauge, Fuel, Wrench, ShieldCheck, Camera, Clock, CheckSquare } from 'lucide-react';
import { soundFx } from '../utils/audio';

interface CheckInFormProps {
  asset: Asset;
  activeTxn?: RentalTransaction | null;
  sites: SiteOption[];
  operators: OperatorOption[];
  onConfirmCheckIn: () => void;
  onCancel: () => void;
}

export const CheckInForm: React.FC<CheckInFormProps> = ({
  asset,
  activeTxn,
  sites,
  operators,
  onConfirmCheckIn,
  onCancel
}) => {
  const startingHours = activeTxn?.starting_engine_hours ?? asset.engine_hours ?? 1250.5;
  const startingFuel = activeTxn?.starting_fuel ?? asset.fuel_level ?? 82;

  // Form State
  const [finalEngineHours, setFinalEngineHours] = useState<number>(startingHours + 28.0); // Default per demo spec
  const [currentFuel, setCurrentFuel] = useState<number>(54); // Default per demo spec (82% -> 54%)
  const [idleHours, setIdleHours] = useState<number>(18.5); // Default per demo spec
  const [condition, setCondition] = useState<ReturnCondition>('GOOD');
  const [damageDescription, setDamageDescription] = useState<string>('');
  
  const [returnPhotoName, setReturnPhotoName] = useState<string | null>(null);
  const [returnPhotoPreview, setReturnPhotoPreview] = useState<string | null>(null);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<{
    asset: Asset;
    txn: RentalTransaction;
    engineHoursUsed: number;
    fuelConsumed: number;
    durationStr: string;
  } | null>(null);

  const checkoutTimeFormatted = activeTxn?.check_out_time || asset.check_out_time
    ? new Date(activeTxn?.check_out_time || asset.check_out_time!).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : '30 Jul 2026, 10:32 AM';

  const siteObj = sites.find(s => s.id === (asset.site || activeTxn?.site_id));
  const operatorObj = operators.find(o => o.id === (asset.operator || activeTxn?.operator_id));

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setReturnPhotoName(file.name);
      setReturnPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isNaN(finalEngineHours) || finalEngineHours < startingHours) {
      setErrorMsg(`Final Engine Hours must be equal to or greater than starting hours (${startingHours} hrs).`);
      return;
    }

    if (condition !== 'GOOD' && !damageDescription.trim()) {
      setErrorMsg('Please describe the damage or issue before submitting check-in.');
      return;
    }

    setSubmitting(true);
    try {
      await api.checkin({ equipmentId: asset.id, sendToMaintenance: condition !== 'GOOD' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Check-in failed.');
      setSubmitting(false);
      return;
    }
    setSubmitting(false);

    const checkInTimeIso = new Date().toISOString();
    const checkoutTimeIso = activeTxn?.check_out_time || asset.check_out_time || new Date(Date.now() - 16 * 86400000).toISOString();
    
    // Calculations
    const engineHoursUsed = Math.max(0, parseFloat((finalEngineHours - startingHours).toFixed(1)));
    const fuelConsumed = Math.max(0, startingFuel - currentFuel);
    const durationStr = calculateDurationStr(checkoutTimeIso, checkInTimeIso);

    // Determine updated asset status
    const newAssetStatus = (condition === 'GOOD') ? 'AVAILABLE' : 'MAINTENANCE';

    // Completed Rental Transaction
    const completedTxn: RentalTransaction = {
      id: activeTxn?.id || `TXN-${Math.floor(1000 + Math.random() * 9000)}`,
      equipment_id: asset.id,
      equipment_name: asset.name,
      site_id: asset.site || activeTxn?.site_id || 'S003',
      operator_id: asset.operator || activeTxn?.operator_id || 'OP101',
      check_out_time: checkoutTimeIso,
      expected_return_date: asset.expected_return || activeTxn?.expected_return_date || '2026-08-15',
      starting_engine_hours: startingHours,
      starting_fuel: startingFuel,
      starting_condition: activeTxn?.starting_condition || ['Engine OK', 'Hydraulic System OK'],
      
      // Check-in details
      check_in_time: checkInTimeIso,
      final_engine_hours: finalEngineHours,
      final_fuel: currentFuel,
      idle_hours: idleHours,
      engine_hours_used: engineHoursUsed,
      fuel_consumed: fuelConsumed,
      duration_str: durationStr,
      return_condition: condition,
      damage_description: damageDescription || undefined,
      checkin_photo_url: returnPhotoPreview || undefined,
      status: condition === 'GOOD' ? 'COMPLETED' : 'MAINTENANCE_REPORTED'
    };

    // Updated Asset State
    const updatedAsset: Asset = {
      ...asset,
      status: newAssetStatus,
      site: null, // Clear site
      operator: null, // Clear operator
      expected_return: null, // Clear expected return
      check_out_time: null,
      engine_hours: finalEngineHours,
      fuel_level: currentFuel,
      last_updated: checkInTimeIso
    };

    if (condition === 'GOOD') {
      soundFx.playSuccessSound();
      try {
        confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
      } catch {}
    } else {
      soundFx.playWarningSound();
    }

    setSuccessData({
      asset: updatedAsset,
      txn: completedTxn,
      engineHoursUsed,
      fuelConsumed,
      durationStr
    });
  };

  const handleFinishSuccess = () => {
    if (successData) {
      onConfirmCheckIn();
    }
  };

  // SUCCESS CONFIRMATION & CALCULATIONS SCREEN
  if (successData) {
    const isGood = successData.asset.status === 'AVAILABLE';

    return (
      <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
        <div className={`bg-[#1E1E1E] border-2 ${isGood ? 'border-[#FFCD00]' : 'border-red-500'} rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 text-center`}>
          
          <div className={`inline-flex p-4 rounded-full my-2 ${isGood ? 'bg-emerald-950/80 border-2 border-emerald-500 text-emerald-400 animate-bounce' : 'bg-red-950/80 border-2 border-red-500 text-red-400'}`}>
            {isGood ? <CheckCircle2 className="w-12 h-12" /> : <Wrench className="w-12 h-12" />}
          </div>

          <div className="space-y-2">
            <h2 className="font-heading text-3xl sm:text-4xl uppercase tracking-wider font-black text-white">
              {isGood ? '✓ CHECK-IN SUCCESSFUL' : '⚠️ CHECK-IN COMPLETE - MAINTENANCE LOGGED'}
            </h2>
            <p className={`text-lg font-bold ${isGood ? 'text-emerald-400' : 'text-red-400'}`}>
              {isGood
                ? `${asset.id} is now AVAILABLE.`
                : `⚠️ ${asset.id} sent to MAINTENANCE due to reported damage.`}
            </p>
          </div>

          {/* Calculations Summary Card */}
          <div className="bg-[#111111] p-5 rounded-xl border border-zinc-800 text-left space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FFCD00]">
                Rental Usage Summary
              </span>
              <span className={`px-3 py-1 text-xs font-bold rounded-md ${
                isGood
                  ? 'bg-emerald-950 border border-emerald-700 text-emerald-400'
                  : 'bg-red-950 border border-red-700 text-red-400'
              }`}>
                {successData.asset.status}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-zinc-900 p-2.5 rounded-lg border border-zinc-800">
                <div className="text-[10px] text-zinc-400 uppercase font-bold">Duration</div>
                <div className="font-bold text-sm text-white mt-0.5">{successData.durationStr}</div>
              </div>

              <div className="bg-zinc-900 p-2.5 rounded-lg border border-zinc-800">
                <div className="text-[10px] text-zinc-400 uppercase font-bold">Engine Hrs Used</div>
                <div className="font-mono-code font-bold text-sm text-[#FFCD00] mt-0.5">
                  {successData.engineHoursUsed} hrs
                </div>
              </div>

              <div className="bg-zinc-900 p-2.5 rounded-lg border border-zinc-800">
                <div className="text-[10px] text-zinc-400 uppercase font-bold">Fuel Consumed</div>
                <div className="font-mono-code font-bold text-sm text-[#FFCD00] mt-0.5">
                  {successData.fuelConsumed}%
                </div>
              </div>

              <div className="bg-zinc-900 p-2.5 rounded-lg border border-zinc-800">
                <div className="text-[10px] text-zinc-400 uppercase font-bold">Idle Hours</div>
                <div className="font-mono-code font-bold text-sm text-zinc-300 mt-0.5">
                  {successData.txn.idle_hours} hrs
                </div>
              </div>
            </div>

            <div className="text-xs text-zinc-400 space-y-1 pt-2 border-t border-zinc-800">
              <div className="flex justify-between">
                <span>Starting Hours: <strong>{startingHours} hrs</strong></span>
                <span>Final Hours: <strong>{finalEngineHours} hrs</strong></span>
              </div>
              <div className="flex justify-between">
                <span>Starting Fuel: <strong>{startingFuel}%</strong></span>
                <span>Final Fuel: <strong>{currentFuel}%</strong></span>
              </div>
            </div>
          </div>

          <button
            onClick={handleFinishSuccess}
            className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-xl uppercase tracking-wider font-extrabold rounded-xl shadow-lg transition-all"
          >
            RETURN TO DASHBOARD
          </button>

        </div>
      </div>
    );
  }

  // CHECK-IN FORM VIEW
  return (
    <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
      
      {/* Back Button */}
      <button
        onClick={onCancel}
        className="inline-flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Cancel Check-In
      </button>

      {/* Main Container */}
      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-[#FFCD00]">
              CHECK-IN EQUIPMENT
            </h2>
            <p className="text-xs text-zinc-400">Record final meter readings, fuel levels, and condition status</p>
          </div>
          <span className="px-3 py-1 bg-amber-950 text-[#FFCD00] border border-amber-700 text-xs font-bold rounded-md">
            Status: RENTED
          </span>
        </div>

        {/* Current Rental Summary Display */}
        <div className="bg-[#111111] p-5 rounded-xl border border-zinc-800 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#FFCD00] border-b border-zinc-800 pb-2 flex items-center justify-between">
            <span>Current Rental Details</span>
            <span className="font-mono-code text-white">{asset.id} ({asset.name})</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-zinc-500 block">Current Site</span>
              <span className="font-bold text-white">{siteObj?.name || asset.site || 'S003'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Current Operator</span>
              <span className="font-bold text-white">{operatorObj?.name || asset.operator || 'OP101'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Checked Out</span>
              <span className="font-bold text-white">{checkoutTimeFormatted}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Expected Return</span>
              <span className="font-bold text-[#FFCD00]">{asset.expected_return || activeTxn?.expected_return_date || '15 Aug 2026'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Starting Engine Hours</span>
              <span className="font-mono-code font-bold text-white">{startingHours} hrs</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Starting Fuel</span>
              <span className="font-mono-code font-bold text-white">{startingFuel}%</span>
            </div>
          </div>
        </div>

        {/* Check-In Inputs Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            {/* Final Engine Hours */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-[#FFCD00]" /> Final Engine Hours
              </label>
              <input
                type="number"
                step="0.1"
                value={finalEngineHours}
                onChange={(e) => setFinalEngineHours(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2.5 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-sm rounded-xl focus:outline-none transition-colors"
                placeholder="e.g. 1278.5"
              />
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Started: {startingHours} hrs
              </span>
            </div>

            {/* Current Fuel Level */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1">
                <Fuel className="w-3.5 h-3.5 text-[#FFCD00]" /> Current Fuel %
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={currentFuel}
                onChange={(e) => setCurrentFuel(parseInt(e.target.value) || 0)}
                className="w-full px-3 py-2.5 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-sm rounded-xl focus:outline-none transition-colors"
                placeholder="e.g. 54"
              />
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Started: {startingFuel}%
              </span>
            </div>

            {/* Idle Hours */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#FFCD00]" /> Idle Hours
              </label>
              <input
                type="number"
                step="0.1"
                value={idleHours}
                onChange={(e) => setIdleHours(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2.5 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-sm rounded-xl focus:outline-none transition-colors"
                placeholder="e.g. 18.5"
              />
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Engine non-working time
              </span>
            </div>

          </div>

          {/* Return Condition Radio Buttons */}
          <div className="bg-[#141414] p-4 rounded-xl border border-zinc-800 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#FFCD00] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Return Condition
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                condition === 'GOOD'
                  ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}>
                <input
                  type="radio"
                  name="returnCondition"
                  value="GOOD"
                  checked={condition === 'GOOD'}
                  onChange={() => setCondition('GOOD')}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span className="font-bold text-sm">Good Condition</span>
              </label>

              <label className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                condition === 'MINOR_DAMAGE'
                  ? 'bg-amber-950/80 border-[#FFCD00] text-[#FFCD00]'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}>
                <input
                  type="radio"
                  name="returnCondition"
                  value="MINOR_DAMAGE"
                  checked={condition === 'MINOR_DAMAGE'}
                  onChange={() => setCondition('MINOR_DAMAGE')}
                  className="w-4 h-4 accent-[#FFCD00]"
                />
                <span className="font-bold text-sm">Minor Damage</span>
              </label>

              <label className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                condition === 'MAJOR_DAMAGE'
                  ? 'bg-red-950/80 border-red-500 text-red-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}>
                <input
                  type="radio"
                  name="returnCondition"
                  value="MAJOR_DAMAGE"
                  checked={condition === 'MAJOR_DAMAGE'}
                  onChange={() => setCondition('MAJOR_DAMAGE')}
                  className="w-4 h-4 accent-red-500"
                />
                <span className="font-bold text-sm">Major Damage</span>
              </label>
            </div>
          </div>

          {/* Damage Description Textarea */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
              Damage / Return Inspection Notes {condition !== 'GOOD' && <span className="text-red-400">*</span>}
            </label>
            <textarea
              rows={3}
              value={damageDescription}
              onChange={(e) => setDamageDescription(e.target.value)}
              placeholder={condition === 'GOOD' ? 'Optional comments (e.g. Regular site return)' : 'Describe specific damage, hydraulic leak, or wear noted during return inspection...'}
              className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white text-sm rounded-xl focus:outline-none transition-colors"
            />
          </div>

          {/* Return Photos Upload */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-zinc-400" /> Upload Return Photos
            </label>
            <div className="flex items-center gap-3">
              <label className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white rounded-lg cursor-pointer transition-colors border border-zinc-700">
                [ Upload Photos ]
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <span className="text-xs text-zinc-400 truncate max-w-xs">
                {returnPhotoName || 'No photo attached'}
              </span>
            </div>
            {returnPhotoPreview && (
              <div className="mt-2 relative w-32 h-24 rounded-lg overflow-hidden border border-zinc-700">
                <img src={returnPhotoPreview} alt="Return photo preview" className="w-full h-full object-cover" />
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs font-semibold rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-2xl uppercase tracking-widest font-black rounded-xl shadow-lg transition-all active:scale-98 disabled:opacity-50"
          >
            {submitting ? '[ SUBMITTING… ]' : '[ CONFIRM CHECK-IN ]'}
          </button>

        </form>

      </div>
    </div>
  );
};
