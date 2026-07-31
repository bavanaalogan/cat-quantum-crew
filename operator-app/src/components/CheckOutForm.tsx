import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Asset, RentalTransaction, OperatorOption, SiteOption } from '../types';
import * as api from '../api';
import { CheckCircle2, ArrowLeft, Calendar, User, MapPin, Gauge, Fuel, ShieldCheck, Camera, AlertTriangle, HardHat } from 'lucide-react';
import { soundFx } from '../utils/audio';

interface CheckOutFormProps {
  asset: Asset;
  currentOperator: OperatorOption;
  sites: SiteOption[];
  onConfirmCheckOut: () => void;
  onCancel: () => void;
}

export const CheckOutForm: React.FC<CheckOutFormProps> = ({
  asset,
  currentOperator,
  sites,
  onConfirmCheckOut,
  onCancel
}) => {
  const [selectedSite, setSelectedSite] = useState<string>(sites[0]?.id ?? '');
  const [expectedReturnDate, setExpectedReturnDate] = useState<string>(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [engineHours, setEngineHours] = useState<number>(asset.engine_hours || 1250.5);
  const [fuelLevel, setFuelLevel] = useState<number>(asset.fuel_level || 82);
  
  const [conditions, setConditions] = useState<{ [key: string]: boolean }>({
    engineOk: true,
    hydraulicOk: true,
    tiresTracksOk: true,
    noDamage: true,
    equipmentClean: true
  });

  const [photoFileName, setPhotoFileName] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ asset: Asset; txn: RentalTransaction } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConditionToggle = (key: string) => {
    setConditions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFileName(file.name);
      setPhotoPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedSite) { setErrorMsg('Please select a job site.'); return; }
    if (!expectedReturnDate) { setErrorMsg('Please select an expected return date.'); return; }
    if (engineHours <= 0 || isNaN(engineHours)) { setErrorMsg('Please enter valid starting engine hours.'); return; }

    const nowIso = new Date().toISOString();
    const activeConditionsList = Object.entries(conditions)
      .filter(([, checked]) => checked)
      .map(([key]) => {
        const labels: Record<string, string> = {
          engineOk: 'Engine OK',
          hydraulicOk: 'Hydraulic System OK',
          tiresTracksOk: 'Tires / Tracks OK',
          noDamage: 'No visible damage',
          equipmentClean: 'Equipment Clean'
        };
        return labels[key] || key;
      });

    setSubmitting(true);
    try {
      await api.checkout({ equipmentId: asset.id, siteId: selectedSite, expectedReturnDate });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Check-out failed.');
      setSubmitting(false);
      return;
    }
    setSubmitting(false);

    const newTxn: RentalTransaction = {
      id: `TXN-${Math.floor(1000 + Math.random() * 9000)}`,
      equipment_id: asset.id,
      equipment_name: asset.name,
      site_id: selectedSite,
      operator_id: currentOperator.id,
      check_out_time: nowIso,
      expected_return_date: expectedReturnDate,
      starting_engine_hours: Number(engineHours),
      starting_fuel: Number(fuelLevel),
      starting_condition: activeConditionsList,
      checkout_photo_url: photoPreviewUrl || undefined,
      status: 'ACTIVE'
    };

    const updatedAsset: Asset = {
      ...asset,
      status: 'RENTED',
      site: selectedSite,
      operator: currentOperator.id,
      check_out_time: nowIso,
      expected_return: expectedReturnDate,
      engine_hours: Number(engineHours),
      fuel_level: Number(fuelLevel),
      last_updated: nowIso
    };

    soundFx.playSuccessSound();
    try { confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } }); } catch {}
    setSuccessData({ asset: updatedAsset, txn: newTxn });
  };

  const handleFinishSuccess = () => {
    if (successData) onConfirmCheckOut();
  };

  // SUCCESS SCREEN
  if (successData) {
    const siteObj = sites.find(s => s.id === successData.asset.site);
    return (
      <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
        <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          <div className="inline-flex p-4 bg-emerald-950/80 border-2 border-emerald-500 rounded-full text-emerald-400 my-2 animate-bounce">
            <CheckCircle2 className="w-12 h-12" />
          </div>
          <div className="space-y-2">
            <h2 className="font-heading text-3xl sm:text-4xl uppercase tracking-wider font-black text-white">
              ✓ CHECK-OUT SUCCESSFUL
            </h2>
            <p className="text-lg font-bold text-[#FFCD00]">
              {asset.id} is now rented to Site {siteObj?.name || successData.asset.site}.
            </p>
          </div>
          <div className="bg-[#111111] p-5 rounded-xl border border-zinc-800 text-left space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-xs text-zinc-400 font-bold uppercase">Updated Status</span>
              <span className="px-3 py-1 bg-amber-950 border border-[#FFCD00] text-[#FFCD00] text-xs font-bold rounded-md">RENTED</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-zinc-500">Equipment:</span><div className="font-bold text-white">{asset.id} — {asset.name}</div></div>
              <div><span className="text-zinc-500">Site:</span><div className="font-bold text-white">{siteObj?.name || successData.asset.site}</div></div>
              <div><span className="text-zinc-500">Checked Out By:</span><div className="font-bold text-[#FFCD00]">{currentOperator.name}</div></div>
              <div><span className="text-zinc-500">Expected Return:</span><div className="font-bold text-white">{successData.asset.expected_return}</div></div>
              <div><span className="text-zinc-500">Starting Hours:</span><div className="font-bold text-white">{successData.asset.engine_hours} hrs</div></div>
              <div><span className="text-zinc-500">Starting Fuel:</span><div className="font-bold text-white">{successData.asset.fuel_level}%</div></div>
            </div>
          </div>
          <button onClick={handleFinishSuccess} className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-xl uppercase tracking-wider font-extrabold rounded-xl shadow-lg transition-all">
            RETURN TO DASHBOARD
          </button>
        </div>
      </div>
    );
  }

  // CHECK-OUT FORM
  return (
    <div className="w-full max-w-2xl mx-auto space-y-6 animate-fadeIn py-2">
      <button onClick={onCancel} className="inline-flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition-colors">
        <ArrowLeft className="w-4 h-4" /> Cancel Check-Out
      </button>

      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-[#FFCD00]">CHECK-OUT EQUIPMENT</h2>
            <p className="text-xs text-zinc-400">Complete pre-departure inspection and custody transfer</p>
          </div>
          <span className="px-3 py-1 bg-emerald-950 text-emerald-400 border border-emerald-700 text-xs font-bold rounded-md">AVAILABLE</span>
        </div>

        {/* Equipment Summary */}
        <div className="bg-[#111111] p-4 rounded-xl border border-zinc-800 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase font-bold text-zinc-400">Equipment</div>
            <div className="font-mono-code font-black text-xl text-white">{asset.id}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-zinc-400">Type</div>
            <div className="font-heading text-lg font-bold text-[#FFCD00] uppercase">{asset.name}</div>
          </div>
        </div>

        {/* Auto-detected Operator Display */}
        <div className="bg-[#FFCD00]/10 border-2 border-[#FFCD00]/60 rounded-xl p-4 flex items-center gap-4">
          <div className="p-3 bg-[#FFCD00] text-black rounded-xl shadow">
            <HardHat className="w-7 h-7" />
          </div>
          <div className="flex-1">
            <div className="text-[10px] uppercase font-extrabold tracking-widest text-[#FFCD00]">
              Auto-Detected Operator (You)
            </div>
            <div className="font-mono-code font-black text-xl text-white mt-0.5">{currentOperator.id}</div>
            <div className="text-sm text-zinc-300 font-semibold">
              {currentOperator.name.replace(`${currentOperator.id} - `, '')}
            </div>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 bg-emerald-950/80 border border-emerald-700 text-emerald-400 rounded-full">
              <ShieldCheck className="w-3 h-3" /> Verified
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Site Select */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#FFCD00]" /> Destination Site
            </label>
            <select
              value={selectedSite}
              onChange={(e) => setSelectedSite(e.target.value)}
              className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-bold text-sm rounded-xl focus:outline-none transition-colors"
            >
              {sites.map(site => (
                <option key={site.id} value={site.id}>{site.name}</option>
              ))}
            </select>
          </div>

          {/* Expected Return Date */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#FFCD00]" /> Expected Return Date
            </label>
            <input
              type="date"
              value={expectedReturnDate}
              onChange={(e) => setExpectedReturnDate(e.target.value)}
              className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-bold text-sm rounded-xl focus:outline-none transition-colors"
            />
          </div>

          {/* Meter & Fuel Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[#FFCD00]" /> Starting Engine Hours
              </label>
              <input
                type="number" step="0.1" value={engineHours}
                onChange={(e) => setEngineHours(parseFloat(e.target.value) || 0)}
                className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-sm rounded-xl focus:outline-none transition-colors"
                placeholder="e.g. 1250.5"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                  <Fuel className="w-4 h-4 text-[#FFCD00]" /> Fuel Level
                </label>
                <span className="font-mono-code font-bold text-sm text-[#FFCD00]">{fuelLevel}%</span>
              </div>
              <input
                type="range" min="0" max="100" value={fuelLevel}
                onChange={(e) => setFuelLevel(parseInt(e.target.value))}
                className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-[#FFCD00] mt-3"
              />
            </div>
          </div>

          {/* Condition Checkboxes */}
          <div className="bg-[#141414] p-4 rounded-xl border border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFCD00]">
              <ShieldCheck className="w-4 h-4" /> Pre-Departure Condition Inspection
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                { key: 'engineOk', label: 'Engine OK' },
                { key: 'hydraulicOk', label: 'Hydraulic System OK' },
                { key: 'tiresTracksOk', label: 'Tires / Tracks OK' },
                { key: 'noDamage', label: 'No visible damage' },
                { key: 'equipmentClean', label: 'Equipment Clean' },
              ].map(({ key, label }) => (
                <label key={key} className={`flex items-center gap-2.5 p-2 bg-zinc-900/60 rounded-lg cursor-pointer hover:bg-zinc-900 border border-zinc-800 ${key === 'equipmentClean' ? 'sm:col-span-2' : ''}`}>
                  <input type="checkbox" checked={conditions[key]} onChange={() => handleConditionToggle(key)} className="w-4 h-4 accent-[#FFCD00] rounded" />
                  <span className="text-zinc-200 font-medium">{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Optional Photo */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-zinc-400" /> Optional: Upload Condition Photo
            </label>
            <div className="flex items-center gap-3">
              <label className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white rounded-lg cursor-pointer transition-colors border border-zinc-700">
                Choose File
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <span className="text-xs text-zinc-400 truncate max-w-xs">{photoFileName || 'No photo attached'}</span>
            </div>
            {photoPreviewUrl && (
              <div className="mt-2 relative w-32 h-24 rounded-lg overflow-hidden border border-zinc-700">
                <img src={photoPreviewUrl} alt="Condition preview" className="w-full h-full object-cover" />
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs font-semibold rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" /><span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-[#FFCD00] hover:bg-[#E5B800] text-black font-heading text-2xl uppercase tracking-widest font-black rounded-xl shadow-lg transition-all active:scale-[0.99] disabled:opacity-50"
          >
            {submitting ? '[ SUBMITTING… ]' : '[ CONFIRM CHECK-OUT ]'}
          </button>
        </form>
      </div>
    </div>
  );
};
