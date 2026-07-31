// ── Duration Formatting ───────────────────────────────────────────────────────
// The only piece of this file still in use — all state now comes from the
// real backend (see ../api.ts) rather than localStorage/mock data.
export const calculateDurationStr = (startIso: string, endIso: string): string => {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const diffMs = Math.max(0, end - start);
  const diffHoursTotal = diffMs / (1000 * 60 * 60);
  if (diffHoursTotal < 1) {
    const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
    return `${mins} mins`;
  }
  const days = Math.floor(diffHoursTotal / 24);
  const hours = Math.round(diffHoursTotal % 24);
  if (days === 0) return `${hours} hrs`;
  return `${days} ${days === 1 ? 'day' : 'days'}${hours > 0 ? `, ${hours} hrs` : ''}`;
};
