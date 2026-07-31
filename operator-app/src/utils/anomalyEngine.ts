import {
  AnomalyReport,
  AnomalyType,
  AnomalySeverity,
  Asset,
  RentalTransaction,
  WaitingListEntry,
} from '../types';

// ──────────────────────────────────────────────────────────────────────────────
// ANOMALY DETECTION ENGINE
// ──────────────────────────────────────────────────────────────────────────────

interface AnomalyInput {
  asset: Asset;
  transaction: RentalTransaction;
  /** Live meter reading as entered during check-in or from periodic update */
  currentEngineHours?: number;
  currentFuelLevel?: number;
  /** Idle hours reported for this rental so far */
  currentIdleHours?: number;
}

function makeId() {
  return `ANO-${Math.floor(1000 + Math.random() * 9000)}`;
}

function buildAnomaly(
  asset: Asset,
  txn: RentalTransaction,
  type: AnomalyType,
  severity: AnomalySeverity,
  description: string,
  metrics: Record<string, string | number>
): AnomalyReport {
  return {
    id: makeId(),
    equipment_id: asset.id,
    equipment_name: asset.name,
    transaction_id: txn.id,
    operator_id: txn.operator_id,
    detected_at: new Date().toISOString(),
    anomaly_type: type,
    severity,
    description,
    metric_details: metrics,
    resolved: false,
  };
}

/**
 * Run all anomaly detection rules against an active rental.
 * Accepts live meter readings (from check-in form or manual scan).
 * Returns list of detected AnomalyReports (empty = clean).
 */
export function detectAnomalies(input: AnomalyInput): AnomalyReport[] {
  const { asset, transaction: txn } = input;
  const anomalies: AnomalyReport[] = [];

  const checkoutTime = new Date(txn.check_out_time).getTime();
  const now = Date.now();
  const rentalHours = Math.max(0, (now - checkoutTime) / (1000 * 60 * 60));
  const rentalDays = rentalHours / 24;

  const engineHours = input.currentEngineHours ?? 0;
  const idleHours = input.currentIdleHours ?? 0;
  const totalReportedHours = engineHours + idleHours;

  // ── Rule 1: ZERO_PRODUCTIVE_HOURS ─────────────────────────────────────────
  // Machine has been out for >24h but engine hours = 0 while idling
  if (rentalHours > 24 && engineHours === 0 && idleHours > 3) {
    anomalies.push(
      buildAnomaly(
        asset,
        txn,
        'ZERO_PRODUCTIVE_HOURS',
        'HIGH',
        `${asset.id} has recorded ZERO productive engine hours (${engineHours} hrs) but ${idleHours} idle hours over ${Math.round(rentalHours)} rental hours. ` +
          `The equipment appears to be running but not performing any work — possible misallocation or operator mismatch.`,
        {
          engine_hours_used: engineHours,
          idle_hours: idleHours,
          rental_hours_elapsed: Math.round(rentalHours),
          productive_ratio: '0%',
        }
      )
    );
  }

  // ── Rule 2: HIGH_IDLE_RATIO ───────────────────────────────────────────────
  // Idle hours > 75% of total reported hours (and total > 5h to avoid false positives)
  if (totalReportedHours > 5 && idleHours / totalReportedHours > 0.75) {
    const idleRatioPct = Math.round((idleHours / totalReportedHours) * 100);
    if (!anomalies.some(a => a.anomaly_type === 'ZERO_PRODUCTIVE_HOURS')) {
      // Don't double-report if zero-productive already triggered
      anomalies.push(
        buildAnomaly(
          asset,
          txn,
          'HIGH_IDLE_RATIO',
          'HIGH',
          `${asset.id} is spending ${idleRatioPct}% of its runtime idling (${idleHours} idle hrs vs ${engineHours} engine hrs). ` +
            `High idle rates waste fuel, increase engine wear, and indicate the operator may not need this asset class.`,
          {
            idle_hours: idleHours,
            engine_hours_used: engineHours,
            idle_ratio_pct: idleRatioPct,
            threshold_pct: 75,
          }
        )
      );
    }
  }

  // ── Rule 3: OVERDUE ───────────────────────────────────────────────────────
  if (txn.expected_return_date) {
    const expectedReturnTime = new Date(txn.expected_return_date).getTime();
    const overdueDays = Math.floor((now - expectedReturnTime) / (1000 * 60 * 60 * 24));
    if (overdueDays > 2) {
      anomalies.push(
        buildAnomaly(
          asset,
          txn,
          'OVERDUE',
          'MEDIUM',
          `${asset.id} is ${overdueDays} days overdue for return. Expected return was ${txn.expected_return_date}. ` +
            `Delayed returns block other queued operators and distort fleet availability metrics.`,
          {
            expected_return: txn.expected_return_date,
            overdue_days: overdueDays,
          }
        )
      );
    }
  }

  // ── Rule 4: FUEL_ANOMALY ─────────────────────────────────────────────────
  // Fuel consumed is unusually high compared to engine hours
  // >15% fuel per engine hour is a red flag (normal is ~5-8%)
  if (engineHours > 0 && input.currentFuelLevel !== undefined) {
    const startingFuel = txn.starting_fuel;
    const fuelConsumed = Math.max(0, startingFuel - input.currentFuelLevel);
    const fuelPerEngineHour = fuelConsumed / engineHours;
    if (fuelPerEngineHour > 15) {
      anomalies.push(
        buildAnomaly(
          asset,
          txn,
          'FUEL_ANOMALY',
          'MEDIUM',
          `${asset.id} is consuming ${fuelPerEngineHour.toFixed(1)}% fuel per engine hour — significantly above the normal rate of 5–8%. ` +
            `This suggests extended idling, a mechanical issue, or incorrect equipment choice for the task.`,
          {
            fuel_consumed_pct: fuelConsumed,
            engine_hours_used: engineHours,
            fuel_per_engine_hour: fuelPerEngineHour.toFixed(2),
            normal_threshold: '8%/hr',
          }
        )
      );
    }
  }

  // ── Rule 5: EXTENDED_NO_UPDATE ────────────────────────────────────────────
  // Asset has been rented for >7 days but last_updated is very old (no check-in data)
  if (rentalDays > 7) {
    const lastUpdateAge =
      (now - new Date(asset.last_updated).getTime()) / (1000 * 60 * 60 * 24);
    if (lastUpdateAge > 5) {
      anomalies.push(
        buildAnomaly(
          asset,
          txn,
          'EXTENDED_NO_UPDATE',
          'LOW',
          `${asset.id} has had no status update for ${Math.round(lastUpdateAge)} days. ` +
            `Rental has been active for ${Math.round(rentalDays)} days with no meter readings or inspection data. ` +
            `Regular check-ins are required for fleet health compliance.`,
          {
            rental_days: Math.round(rentalDays),
            last_update_days_ago: Math.round(lastUpdateAge),
          }
        )
      );
    }
  }

  return anomalies;
}

// ──────────────────────────────────────────────────────────────────────────────
// WAITING LIST UTILITIES
// ──────────────────────────────────────────────────────────────────────────────

/** Find next operator in waiting list for a given asset (lowest priority number first) */
export function getNextInQueue(
  waitingList: WaitingListEntry[],
  equipmentId: string
): WaitingListEntry | null {
  const queue = waitingList
    .filter(e => e.equipment_id === equipmentId)
    .sort((a, b) => a.priority - b.priority);
  return queue[0] ?? null;
}

/** Returns the waiting list queue for a given asset, sorted by priority */
export function getQueueForAsset(
  waitingList: WaitingListEntry[],
  equipmentId: string
): WaitingListEntry[] {
  return waitingList
    .filter(e => e.equipment_id === equipmentId)
    .sort((a, b) => a.priority - b.priority);
}

/** Auto-generate a descriptive reallocation reason based on anomaly */
export function buildReallocationReason(
  anomalyType: AnomalyType,
  fromOperatorId: string,
  toOperatorId: string,
  metrics: Record<string, string | number>
): string {
  switch (anomalyType) {
    case 'ZERO_PRODUCTIVE_HOURS':
      return (
        `Reallocated from ${fromOperatorId} to ${toOperatorId}: Equipment recorded ` +
        `${metrics.engine_hours_used} productive hours vs ${metrics.idle_hours} idle hours — ` +
        `indicating zero-work utilization. Asset reassigned to queued operator with active site demand.`
      );
    case 'HIGH_IDLE_RATIO':
      return (
        `Reallocated from ${fromOperatorId} to ${toOperatorId}: Idle ratio of ${metrics.idle_ratio_pct}% ` +
        `exceeded the 75% threshold. Asset reassigned to reduce fleet waste and serve waiting demand.`
      );
    case 'OVERDUE':
      return (
        `Reallocated from ${fromOperatorId} to ${toOperatorId}: Asset was ${metrics.overdue_days} days ` +
        `overdue for return (expected ${metrics.expected_return}). Custody transferred to next queued operator.`
      );
    case 'FUEL_ANOMALY':
      return (
        `Reallocated from ${fromOperatorId} to ${toOperatorId}: Abnormal fuel consumption of ` +
        `${metrics.fuel_per_engine_hour}% per engine hour detected. Asset reviewed and reassigned.`
      );
    case 'EXTENDED_NO_UPDATE':
      return (
        `Reallocated from ${fromOperatorId} to ${toOperatorId}: No status update for ` +
        `${metrics.last_update_days_ago} days. Asset custody transferred to queued operator.`
      );
    default:
      return `Reallocated from ${fromOperatorId} to ${toOperatorId} due to detected usage anomaly.`;
  }
}
