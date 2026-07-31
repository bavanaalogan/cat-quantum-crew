import React, { useState } from 'react';
import { RentalTransaction, SiteOption, OperatorOption } from '../types';
import { History, Search, Filter, CheckCircle2, AlertOctagon, Wrench, Calendar, MapPin, User, Clock, FileText } from 'lucide-react';

interface TransactionLogProps {
  transactions: RentalTransaction[];
  sites: SiteOption[];
  operators: OperatorOption[];
}

export const TransactionLog: React.FC<TransactionLogProps> = ({ transactions, sites, operators }) => {
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredTxns = transactions.filter((txn) => {
    const matchesStatus = filterStatus === 'ALL' || txn.status === filterStatus;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      txn.equipment_id.toLowerCase().includes(q) ||
      txn.equipment_name.toLowerCase().includes(q) ||
      txn.site_id.toLowerCase().includes(q) ||
      txn.operator_id.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return '--';
    const date = new Date(isoStr);
    return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-fadeIn py-2">
      
      {/* Top Banner Header */}
      <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#FFCD00] text-black rounded-lg">
              <History className="w-6 h-6" />
            </div>
            <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-white">
              Rental Transaction Audit History
            </h2>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Complete immutable ledger of all equipment check-outs, returns, and maintenance events.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3">
          
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search EQ ID, Site, Operator..."
              className="pl-9 pr-4 py-2 bg-[#111111] border border-zinc-700 text-xs font-bold text-white rounded-xl focus:border-[#FFCD00] focus:outline-none w-48 sm:w-64"
            />
          </div>

          <div className="flex items-center bg-[#111111] border border-zinc-700 rounded-xl p-1 text-xs">
            <button
              onClick={() => setFilterStatus('ALL')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                filterStatus === 'ALL' ? 'bg-[#FFCD00] text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              All ({transactions.length})
            </button>
            <button
              onClick={() => setFilterStatus('ACTIVE')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                filterStatus === 'ACTIVE' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setFilterStatus('COMPLETED')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                filterStatus === 'COMPLETED' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Completed
            </button>
          </div>

        </div>
      </div>

      {/* Transaction Table */}
      <div className="bg-[#1E1E1E] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#111111] text-zinc-400 border-b border-zinc-800 text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3.5 px-4">Equipment</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4">Site</th>
                <th className="py-3.5 px-4">Operator</th>
                <th className="py-3.5 px-4">Check-Out</th>
                <th className="py-3.5 px-4">Check-In / Expected</th>
                <th className="py-3.5 px-4">Duration / Usage</th>
                <th className="py-3.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-xs">
              {filteredTxns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-zinc-500">
                    No rental transactions recorded.
                  </td>
                </tr>
              ) : (
                filteredTxns.map((txn) => {
                  const siteObj = sites.find(s => s.id === txn.site_id);
                  const opObj = operators.find(o => o.id === txn.operator_id);

                  return (
                    <tr key={txn.id} className="hover:bg-zinc-900/60 transition-colors">
                      
                      {/* Equipment ID */}
                      <td className="py-4 px-4 font-mono-code font-bold text-sm text-[#FFCD00]">
                        {txn.equipment_id}
                      </td>

                      {/* Equipment Type */}
                      <td className="py-4 px-4 font-bold text-white uppercase">
                        {txn.equipment_name}
                      </td>

                      {/* Site */}
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1 font-bold text-zinc-200 bg-zinc-900 px-2.5 py-1 rounded border border-zinc-800">
                          <MapPin className="w-3 h-3 text-[#FFCD00]" /> {txn.site_id}
                        </span>
                      </td>

                      {/* Operator */}
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1 font-semibold text-zinc-300">
                          <User className="w-3 h-3 text-zinc-400" /> {txn.operator_id}
                        </span>
                      </td>

                      {/* Check-Out Date */}
                      <td className="py-4 px-4 text-zinc-300 font-medium">
                        {formatDate(txn.check_out_time)}
                      </td>

                      {/* Check-In Date */}
                      <td className="py-4 px-4 text-zinc-300 font-medium">
                        {txn.check_in_time
                          ? formatDate(txn.check_in_time)
                          : <span className="text-amber-400 font-bold">Due: {txn.expected_return_date}</span>}
                      </td>

                      {/* Duration & Usage */}
                      <td className="py-4 px-4">
                        {txn.duration_str ? (
                          <div className="space-y-0.5">
                            <span className="font-bold text-zinc-100">{txn.duration_str}</span>
                            {txn.engine_hours_used != null && (
                              <div className="text-[10px] text-zinc-400 font-mono-code">
                                {txn.engine_hours_used} hrs / {txn.fuel_consumed}% fuel
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-500 italic">In progress</span>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="py-4 px-4 text-right">
                        {txn.status === 'ACTIVE' && (
                          <span className="inline-flex items-center gap-1 font-bold text-xs px-2.5 py-1 bg-amber-950/80 border border-amber-600 text-[#FFCD00] rounded-full">
                            <AlertOctagon className="w-3 h-3" /> ACTIVE
                          </span>
                        )}

                        {txn.status === 'COMPLETED' && (
                          <span className="inline-flex items-center gap-1 font-bold text-xs px-2.5 py-1 bg-emerald-950/80 border border-emerald-700 text-emerald-400 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> COMPLETED
                          </span>
                        )}

                        {txn.status === 'MAINTENANCE_REPORTED' && (
                          <span className="inline-flex items-center gap-1 font-bold text-xs px-2.5 py-1 bg-red-950/80 border border-red-700 text-red-400 rounded-full">
                            <Wrench className="w-3 h-3" /> MAINT LOGGED
                          </span>
                        )}
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
