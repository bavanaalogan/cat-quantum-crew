import React, { useState, useEffect, useCallback } from 'react';
import {
  Asset,
  RentalTransaction,
  OperatorOption,
  WaitingListEntry,
  AnomalyReport,
  ReallocationRecord,
  SiteOption,
} from './types';
import * as api from './api';

import { Header } from './components/Header';
import { MainScreen } from './components/MainScreen';
import { QRCameraScannerModal } from './components/QRCameraScannerModal';
import { DemoQRCodesModal } from './components/DemoQRCodesModal';
import { EquipmentFoundCard } from './components/EquipmentFoundCard';
import { CheckOutForm } from './components/CheckOutForm';
import { CheckInForm } from './components/CheckInForm';
import { TransactionLog } from './components/TransactionLog';
import { FleetRoster } from './components/FleetRoster';
import { OperatorLogin } from './components/OperatorLogin';
import { WaitingListModal } from './components/WaitingListModal';
import { AnomalyMonitor } from './components/AnomalyMonitor';
import { soundFx } from './utils/audio';

const OPERATOR_SESSION_KEY = 'cat_operator_session_v1';
// Bidirectional-sync poll — picks up changes made from the manager
// dashboard (or another field device) without needing a websocket.
const POLL_INTERVAL_MS = 15_000;

type WorkflowStep =
  | 'IDLE'
  | 'EQUIPMENT_FOUND'
  | 'CHECK_OUT_FORM'
  | 'CHECK_IN_FORM'
  | 'WAITING_LIST';

type ActiveTab = 'scan' | 'history' | 'assets' | 'monitor';

export function App() {
  // ── Operator identity ─────────────────────────────────────────────────────
  const [currentOperator, setCurrentOperator] = useState<OperatorOption | null>(() => {
    try {
      const saved = sessionStorage.getItem(OPERATOR_SESSION_KEY);
      return saved && api.getToken() ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // ── Real backend-backed state ─────────────────────────────────────────────
  const [assets, setAssets] = useState<Asset[]>([]);
  const [transactions, setTransactions] = useState<RentalTransaction[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyReport[]>([]);
  const [reallocations, setReallocations] = useState<ReallocationRecord[]>([]);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [operators, setOperators] = useState<OperatorOption[]>([]);
  const [loading, setLoading] = useState(false);

  // ── Navigation & workflow state ───────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');
  const [workflowStep, setWorkflowStep] = useState<WorkflowStep>('IDLE');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  // ── Modal state ───────────────────────────────────────────────────────────
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isQrDirectoryOpen, setIsQrDirectoryOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // ── Data refresh — the single source of truth, re-pulled after every
  // mutation and on an interval so this app and the manager dashboard
  // (same backend, same Postgres) stay in sync in both directions. ────────
  const refreshAll = useCallback(async () => {
    const rosterData = await api.fetchRoster();
    setAssets(rosterData);
    const assetsById = new Map(rosterData.map((a) => [a.id, a]));

    const [txns, alerts, realloc, siteList, operatorList, waitlists] = await Promise.all([
      api.fetchTransactions(),
      api.fetchAlerts(assetsById),
      api.fetchReallocations(new Map(rosterData.map((a) => [a.id, a.name]))),
      api.fetchSites(),
      api.fetchOperatorDirectory(),
      api.fetchAllWaitlists(rosterData),
    ]);
    setTransactions(txns);
    setAnomalies(alerts);
    setReallocations(realloc);
    setSites(siteList);
    setOperators(operatorList);
    setWaitingList(waitlists);
  }, []);

  useEffect(() => {
    if (!currentOperator) return;
    setLoading(true);
    refreshAll().finally(() => setLoading(false));
    const interval = setInterval(() => {
      refreshAll().catch(() => {});
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [currentOperator, refreshAll]);

  // ── Operator auth ─────────────────────────────────────────────────────────
  const handleLogin = (operator: OperatorOption) => {
    setCurrentOperator(operator);
    try {
      sessionStorage.setItem(OPERATOR_SESSION_KEY, JSON.stringify(operator));
    } catch {}
  };

  const handleLogout = () => {
    api.clearToken();
    setCurrentOperator(null);
    try {
      sessionStorage.removeItem(OPERATOR_SESSION_KEY);
    } catch {}
    setAssets([]);
    setTransactions([]);
    setWaitingList([]);
    setAnomalies([]);
    setReallocations([]);
    setWorkflowStep('IDLE');
    setSelectedAssetId(null);
    setSearchError(null);
  };

  // ── Tab navigation helper ─────────────────────────────────────────────────
  const handleSetActiveTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setWorkflowStep('IDLE');
    setSelectedAssetId(null);
    setSearchError(null);
  };

  // ── Equipment identification ──────────────────────────────────────────────
  const handleIdentifyEquipment = (scannedText: string) => {
    setSearchError(null);

    let targetId = scannedText.trim().toUpperCase();
    const match = targetId.match(/EQ\d{3,4}/i);
    if (match) targetId = match[0].toUpperCase();
    targetId = targetId.replace(/^QR-/, '');

    const foundAsset = assets.find((a) => a.id === targetId);
    if (!foundAsset) {
      soundFx.playWarningSound();
      setSearchError(`Equipment "${targetId}" not found in the fleet registry.`);
      return;
    }

    soundFx.playScanBeep();
    setSelectedAssetId(foundAsset.id);
    setWorkflowStep('EQUIPMENT_FOUND');
  };

  // ── EquipmentFoundCard → next step ────────────────────────────────────────
  const handleProceedFromFoundCard = () => {
    if (!selectedAssetId) return;
    const asset = assets.find((a) => a.id === selectedAssetId);
    if (!asset) return;

    if (asset.status === 'AVAILABLE') setWorkflowStep('CHECK_OUT_FORM');
    else if (asset.status === 'RENTED') setWorkflowStep('CHECK_IN_FORM');
  };

  // ── EquipmentFoundCard → join waiting list ────────────────────────────────
  const handleGoToWaitingList = () => {
    setWorkflowStep('WAITING_LIST');
  };

  // ── WaitingListModal → operator joins queue (real API call happens in
  // the modal itself; this just refetches so the queue view updates) ───────
  const handleWaitlistJoined = () => {
    refreshAll();
  };

  // ── Check-out / check-in confirmed — the real API call already happened
  // inside CheckOutForm/CheckInForm before the success screen showed; here
  // we just resync from the backend and reset the workflow. ────────────────
  const handleConfirmCheckOut = () => {
    refreshAll();
    setWorkflowStep('IDLE');
    setSelectedAssetId(null);
  };

  const handleConfirmCheckIn = () => {
    refreshAll();
    setWorkflowStep('IDLE');
    setSelectedAssetId(null);
  };

  // ── AnomalyMonitor: full fleet scan / live-check both call the real API
  // themselves and then use this to resync. ─────────────────────────────────
  const handleScanComplete = () => {
    refreshAll();
  };

  // ── AnomalyMonitor: reallocation confirmed (real API call happens in the
  // component; this just refetches). ────────────────────────────────────────
  const handleReallocated = () => {
    refreshAll();
  };

  // ── Full data reset — resyncs from the backend rather than clearing it,
  // since this app no longer owns the data. ─────────────────────────────────
  const handleResetData = () => {
    refreshAll();
  };

  // ── Derived values ────────────────────────────────────────────────────────
  const selectedAsset = assets.find((a) => a.id === selectedAssetId);
  const activeTxnForSelectedAsset = selectedAsset
    ? transactions.find((t) => t.equipment_id === selectedAsset.id && t.status === 'ACTIVE')
    : null;
  const waitingListForSelectedAsset = selectedAsset
    ? waitingList.filter((e) => e.equipment_id === selectedAsset.id)
    : [];
  const unresolvedAnomalyCount = anomalies.filter((a) => !a.resolved).length;

  // ── Login gate ────────────────────────────────────────────────────────────
  if (!currentOperator) {
    return <OperatorLogin onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-[#121212] text-zinc-100 flex flex-col font-sans selection:bg-[#FFCD00] selection:text-black">

      <Header
        activeTab={activeTab}
        setActiveTab={handleSetActiveTab}
        onOpenQrDirectory={() => setIsQrDirectoryOpen(true)}
        onResetData={handleResetData}
        assets={assets}
        currentOperator={currentOperator}
        onLogout={handleLogout}
        unresolvedAnomalyCount={unresolvedAnomalyCount}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">

        {loading && assets.length === 0 && (
          <div className="text-center text-zinc-500 py-12">Loading fleet data…</div>
        )}

        {/* ── TAB: SCAN & CUSTODY ─────────────────────────────────────── */}
        {activeTab === 'scan' && (
          <>
            {workflowStep === 'IDLE' && (
              <MainScreen
                onOpenScanner={() => setIsScannerOpen(true)}
                onSearchId={handleIdentifyEquipment}
                onOpenQrDirectory={() => setIsQrDirectoryOpen(true)}
                searchError={searchError}
              />
            )}

            {workflowStep === 'EQUIPMENT_FOUND' && selectedAsset && (
              <EquipmentFoundCard
                asset={selectedAsset}
                currentOperator={currentOperator}
                onProceedToWorkflow={handleProceedFromFoundCard}
                onJoinWaitingList={handleGoToWaitingList}
                onBackToScan={() => { setWorkflowStep('IDLE'); setSelectedAssetId(null); }}
              />
            )}

            {workflowStep === 'WAITING_LIST' && selectedAsset && (
              <WaitingListModal
                asset={selectedAsset}
                currentOperator={currentOperator}
                existingQueue={waitingListForSelectedAsset}
                onJoined={handleWaitlistJoined}
                onBack={() => setWorkflowStep('EQUIPMENT_FOUND')}
              />
            )}

            {workflowStep === 'CHECK_OUT_FORM' && selectedAsset && (
              <CheckOutForm
                asset={selectedAsset}
                currentOperator={currentOperator}
                sites={sites}
                onConfirmCheckOut={handleConfirmCheckOut}
                onCancel={() => setWorkflowStep('EQUIPMENT_FOUND')}
              />
            )}

            {workflowStep === 'CHECK_IN_FORM' && selectedAsset && (
              <CheckInForm
                asset={selectedAsset}
                activeTxn={activeTxnForSelectedAsset}
                sites={sites}
                operators={operators}
                onConfirmCheckIn={handleConfirmCheckIn}
                onCancel={() => setWorkflowStep('EQUIPMENT_FOUND')}
              />
            )}
          </>
        )}

        {/* ── TAB: RENTAL HISTORY ─────────────────────────────────────── */}
        {activeTab === 'history' && <TransactionLog transactions={transactions} sites={sites} operators={operators} />}

        {/* ── TAB: FLEET ROSTER ───────────────────────────────────────── */}
        {activeTab === 'assets' && (
          <FleetRoster
            assets={assets}
            onSelectAsset={(id) => {
              setActiveTab('scan');
              handleIdentifyEquipment(id);
            }}
            onOpenQrDirectory={() => setIsQrDirectoryOpen(true)}
          />
        )}

        {/* ── TAB: ANOMALY MONITOR ─────────────────────────────────────── */}
        {activeTab === 'monitor' && (
          <AnomalyMonitor
            assets={assets}
            transactions={transactions}
            anomalies={anomalies}
            waitingList={waitingList}
            reallocations={reallocations}
            currentOperator={currentOperator}
            operators={operators}
            onScanComplete={handleScanComplete}
            onReallocated={handleReallocated}
          />
        )}

      </main>

      <footer className="bg-[#0D0D0D] border-t border-zinc-800 text-zinc-500 py-5 text-xs text-center mt-auto">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-heading font-black text-[#FFCD00] text-lg">CAT</span>
            <span className="text-zinc-400 font-medium">Heavy Equipment Custody & Rental Management Module</span>
          </div>
          <div>Connected to the Smart Rental Tracker backend • Html5-QRCode + React + TypeScript</div>
        </div>
      </footer>

      {/* Live QR Camera Scanner Modal */}
      <QRCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={(text) => {
          setIsScannerOpen(false);
          handleIdentifyEquipment(text);
        }}
      />

      {/* Demo QR Directory Modal */}
      <DemoQRCodesModal
        isOpen={isQrDirectoryOpen}
        onClose={() => setIsQrDirectoryOpen(false)}
        assets={assets}
        onSimulateScan={(id) => {
          setIsQrDirectoryOpen(false);
          setActiveTab('scan');
          handleIdentifyEquipment(id);
        }}
      />
    </div>
  );
}

export default App;
