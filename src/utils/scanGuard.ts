/** Защита от автоблокировки PIN на время работы сканера чеков и системного выбора файла. */
const SCAN_GUARD_KEY = 'app-scan-guard-until';
const SCAN_GUARD_OPEN_MS = 5 * 60 * 1000;
const SCAN_GRACE_AFTER_CLOSE_MS = 5_000;

function setGuardUntil(ms: number): void {
  try {
    sessionStorage.setItem(SCAN_GUARD_KEY, String(Date.now() + ms));
  } catch {
    // sessionStorage может быть недоступен в приватном режиме
  }
}

export function startScannerGuard(): void {
  document.body?.setAttribute('data-scanning', 'true');
  setGuardUntil(SCAN_GUARD_OPEN_MS);
}

export function refreshScannerGuard(): void {
  if (document.body?.getAttribute('data-scanning') === 'true') {
    setGuardUntil(SCAN_GUARD_OPEN_MS);
  }
}

export function stopScannerGuard(): void {
  document.body?.removeAttribute('data-scanning');
  setGuardUntil(SCAN_GRACE_AFTER_CLOSE_MS);
}

export function isScannerGuardActive(): boolean {
  if (document.body?.getAttribute('data-scanning') === 'true') return true;
  try {
    const until = Number(sessionStorage.getItem(SCAN_GUARD_KEY) || 0);
    return until > Date.now();
  } catch {
    return false;
  }
}
