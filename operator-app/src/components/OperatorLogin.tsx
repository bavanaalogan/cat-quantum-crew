import React, { useState } from 'react';
import { OperatorOption } from '../types';
import { login } from '../api';
import { ShieldCheck, Fingerprint, KeyRound, HardHat, ArrowRight } from 'lucide-react';

interface OperatorLoginProps {
  onLogin: (operator: OperatorOption) => void;
}

export const OperatorLogin: React.FC<OperatorLoginProps> = ({ onLogin }) => {
  const [operatorId, setOperatorId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await login(operatorId.trim(), password);
      onLogin(result.operator);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] text-zinc-100 flex flex-col font-sans selection:bg-[#FFCD00] selection:text-black">

      {/* Top Hazard Stripe */}
      <div className="h-2 hazard-stripe w-full"></div>

      {/* Header */}
      <div className="bg-[#111111] border-b-2 border-[#FFCD00] px-6 py-4 flex items-center justify-between shadow-xl">
        <div className="flex items-center gap-4">
          <div className="bg-[#FFCD00] text-black px-3 py-2 rounded-xl font-heading font-black text-2xl tracking-tighter shadow">
            CAT
          </div>
          <div>
            <h1 className="font-heading text-2xl uppercase font-extrabold tracking-wide text-white">
              Asset Check-In / Check-Out
            </h1>
            <p className="text-xs text-zinc-400">Heavy Equipment Custody Management</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[#FFCD00] text-xs font-bold bg-amber-950/30 border border-[#FFCD00]/30 px-3 py-2 rounded-xl">
          <ShieldCheck className="w-4 h-4" /> Secure Authentication Required
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg space-y-6">

          {/* Login Card */}
          <div className="bg-[#1E1E1E] border-2 border-[#FFCD00] rounded-2xl shadow-2xl overflow-hidden">

            {/* Card Header */}
            <div className="bg-[#111111] px-6 py-5 border-b border-zinc-800 text-center space-y-2">
              <div className="inline-flex p-3 bg-[#FFCD00]/10 border border-[#FFCD00]/30 rounded-full text-[#FFCD00] mx-auto">
                <Fingerprint className="w-8 h-8" />
              </div>
              <h2 className="font-heading text-3xl uppercase tracking-wider font-black text-white">
                Identify Yourself
              </h2>
              <p className="text-sm text-zinc-400 max-w-sm mx-auto">
                Sign in with your operator ID and password. Your identity will be automatically assigned to all
                equipment custody transactions.
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1.5">
                  <HardHat className="w-3.5 h-3.5 text-[#FFCD00]" /> Operator ID
                </label>
                <input
                  value={operatorId}
                  onChange={(e) => setOperatorId(e.target.value.toUpperCase())}
                  placeholder="e.g. OP101"
                  autoFocus
                  className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-mono-code font-bold text-sm rounded-xl focus:outline-none transition-colors uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#FFCD00]" /> Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 bg-[#111111] border border-zinc-700 focus:border-[#FFCD00] text-white font-bold text-sm rounded-xl focus:outline-none transition-colors"
                />
              </div>

              {error && (
                <div className="p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs font-semibold rounded-xl">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !operatorId.trim() || !password}
                className="w-full py-4 bg-[#FFCD00] hover:bg-[#D4A800] text-black font-heading text-xl uppercase tracking-wider font-black rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {busy ? 'Signing in…' : 'Sign In'}
                {!busy && <ArrowRight className="w-5 h-5" />}
              </button>
            </form>

            {/* Bottom tip */}
            <div className="bg-zinc-900/60 border-t border-zinc-800 px-5 py-3 flex items-center gap-2 text-xs text-zinc-400">
              <ShieldCheck className="w-4 h-4 text-[#FFCD00] shrink-0" />
              <span>Demo credentials: any operator ID (OP101–OP140) with password <code className="text-zinc-300">operator123</code>.</span>
            </div>
          </div>

        </div>
      </div>

      {/* Bottom Bar */}
      <div className="h-1.5 hazard-stripe w-full"></div>
    </div>
  );
};
