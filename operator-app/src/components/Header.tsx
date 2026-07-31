import React from 'react';
import { QrCode, History, RotateCcw, Truck, Grid, HardHat, LogOut, Activity } from 'lucide-react';
import { Asset, OperatorOption } from '../types';

interface HeaderProps {
  activeTab: 'scan' | 'history' | 'assets' | 'monitor';
  setActiveTab: (tab: 'scan' | 'history' | 'assets' | 'monitor') => void;
  onOpenQrDirectory: () => void;
  onResetData: () => void;
  assets: Asset[];
  currentOperator: OperatorOption;
  onLogout: () => void;
  unresolvedAnomalyCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenQrDirectory,
  onResetData,
  assets,
  currentOperator,
  onLogout,
  unresolvedAnomalyCount = 0
}) => {
  const availableCount = assets.filter(a => a.status === 'AVAILABLE').length;
  const rentedCount = assets.filter(a => a.status === 'RENTED').length;
  const maintenanceCount = assets.filter(a => a.status === 'MAINTENANCE').length;

  return (
    <header className="bg-[#111111] border-b-2 border-[#FFCD00] text-zinc-100 sticky top-0 z-30 shadow-xl">
      <div className="h-2 hazard-stripe w-full"></div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">

          {/* Brand */}
          <div className="flex items-center gap-4">
            <div
              className="relative group cursor-pointer"
              onClick={() => setActiveTab('scan')}
            >
              <div className="bg-[#FFCD00] text-black p-3 rounded-xl font-heading font-black text-2xl tracking-tighter flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                CAT
              </div>
              <div className="absolute -bottom-1 -right-1 bg-zinc-900 border border-[#FFCD00] text-[#FFCD00] text-[9px] font-bold px-1 rounded">OPS</div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white">
                  Asset Check-In / Check-Out
                </h1>
                <span className="bg-amber-500/20 border border-[#FFCD00]/40 text-[#FFCD00] text-[10px] uppercase font-bold px-2 py-0.5 rounded-full">
                  v2.4 Live
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 font-medium">
                Scan equipment to manage custody and rental status
              </p>
            </div>
          </div>

          {/* Right Panel: Fleet Metrics + Operator Badge */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Fleet Metrics */}
            <div className="flex items-center gap-2 bg-[#1A1A1A] p-1.5 rounded-xl border border-zinc-800 text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-800/80 text-emerald-400 font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>{availableCount} Available</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-amber-950/60 border border-amber-700/80 text-[#FFCD00] font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#FFCD00]"></span>
                <span>{rentedCount} Rented</span>
              </div>
              {maintenanceCount > 0 && (
                <div className="px-3 py-1.5 rounded-lg bg-red-950/60 border border-red-800/80 text-red-400 font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400"></span>
                  <span>{maintenanceCount} Maint</span>
                </div>
              )}
            </div>

            {/* Logged-in Operator Badge */}
            <div className="flex items-center gap-2 bg-[#FFCD00]/10 border border-[#FFCD00]/40 px-3 py-2 rounded-xl">
              <HardHat className="w-4 h-4 text-[#FFCD00]" />
              <div className="text-xs">
                <div className="font-mono-code font-bold text-[#FFCD00]">{currentOperator.id}</div>
                <div className="text-zinc-400 text-[10px]">{currentOperator.name.replace(`${currentOperator.id} - `, '')}</div>
              </div>
              <button
                onClick={onLogout}
                className="ml-1 p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/50 rounded-lg transition-colors"
                title="Switch operator"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-4 pt-3 border-t border-zinc-800/80 flex items-center justify-between flex-wrap gap-2">
          <nav className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab('scan')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-heading text-sm uppercase tracking-wider font-bold transition-all ${
                activeTab === 'scan' ? 'bg-[#FFCD00] text-black shadow-md' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/80'
              }`}
            >
              <QrCode className="w-4 h-4" /> Scan & Custody
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-heading text-sm uppercase tracking-wider font-bold transition-all ${
                activeTab === 'history' ? 'bg-[#FFCD00] text-black shadow-md' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/80'
              }`}
            >
              <History className="w-4 h-4" /> Rental History
            </button>
            <button
              onClick={() => setActiveTab('assets')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-heading text-sm uppercase tracking-wider font-bold transition-all ${
                activeTab === 'assets' ? 'bg-[#FFCD00] text-black shadow-md' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/80'
              }`}
            >
              <Truck className="w-4 h-4" /> Fleet Roster
            </button>

            <button
              onClick={() => setActiveTab('monitor')}
              className={`relative flex items-center gap-2 px-4 py-2 rounded-lg font-heading text-sm uppercase tracking-wider font-bold transition-all ${
                activeTab === 'monitor' ? 'bg-red-700 text-white shadow-md' : 'text-zinc-400 hover:text-red-300 hover:bg-zinc-800/80'
              }`}
            >
              <Activity className="w-4 h-4" /> Anomaly Monitor
              {unresolvedAnomalyCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center animate-pulse">
                  {unresolvedAnomalyCount}
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenQrDirectory}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-xs font-bold transition-colors border border-zinc-700"
            >
              <Grid className="w-3.5 h-3.5 text-[#FFCD00]" /> Demo QR Directory
            </button>
            <button
              onClick={onResetData}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-red-950/50 text-zinc-400 hover:text-red-300 rounded-lg text-xs font-semibold transition-colors border border-zinc-800 hover:border-red-800/50"
              title="Reset data to initial demo state"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Demo
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
