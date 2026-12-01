/**
 * TopsCore LMS — English Area API Re-Export (Legacy Entrypoint Bridge)
 * Google Apps Script Web App storage for English Area has been retired;
 * all operations now route directly through Supabase (`english-area-api.js`).
 */

export {
  FINE_RATE_PER_WORD,
  invalidateEnglishAreaCache,
  computeRowTotals,
  fetchEnglishAreaLedger,
  upsertEnglishAreaRow,
  getStudentEnglishAreaDebtMap
} from './english-area-store.js?v=20261202_v7';

export function isSheetsConfigured() {
  return true;
}

export async function syncSheetsConfigFromSettings() {
  return { configured: true };
}
