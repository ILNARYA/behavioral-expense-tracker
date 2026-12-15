import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import BottomNav from './components/layout/BottomNav';
import DashboardPage from './pages/DashboardPage';
import CalibrationPage from './pages/CalibrationPage';
import FinancesPage from './pages/FinancesPage';
import ChartPage from './pages/ChartPage';
import SettingsPage from './pages/SettingsPage';
import { ThemeProvider } from './context/ThemeContext';
import { FamilyProvider, useFamily } from './context/FamilyContext';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { PinLockModal } from './components/security/PinLockModal';
import { PinSetupModal } from './components/security/PinSetupModal';
import { AuthPage } from './pages/AuthPage';
import { isScannerGuardActive } from './utils/scanGuard';

/** Пересоздаёт финансовое хранилище при смене пользователя / демо-режима. */
const FinanceScope: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userProfile, isDemoMode } = useFamily();
  return (
    <FinanceProvider key={`${userProfile?.id ?? 'guest'}-${isDemoMode ? 'demo' : 'real'}`}>
      {children}
    </FinanceProvider>
  );
};

const AUTO_LOCK_HIDDEN_MS = 45_000;

const AppContent: React.FC = () => {
  const { isAuthenticated, showPinSetupModal, closePinSetup, isLocked, isPinSet, pinCode, lockApp } = useFamily();
  const { cloudSyncNotice, clearCloudSyncNotice } = useFinance();

  React.useEffect(() => {
    if (!isAuthenticated || !isPinSet || !pinCode || isLocked) return;
    let hiddenAt = 0;
    let blurAt = 0;
    const lockIfLongEnough = (since: number) => {
      if (!since) return;
      if (Date.now() - since >= AUTO_LOCK_HIDDEN_MS && !isScannerGuardActive()) {
        lockApp();
      }
    };
    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAt = isScannerGuardActive() ? 0 : Date.now();
        blurAt = 0;
      } else {
        lockIfLongEnough(hiddenAt);
        hiddenAt = 0;
      }
    };
    const handleBlur = () => {
      if (document.hidden || isScannerGuardActive()) return;
      blurAt = Date.now();
    };
    const handleFocus = () => {
      lockIfLongEnough(blurAt);
      blurAt = 0;
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isAuthenticated, isPinSet, pinCode, isLocked, lockApp]);

  React.useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let refreshing = false;
    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
  }, []);

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#f8fafc] dark:bg-[#0b0f19] text-gray-900 dark:text-white relative shadow-2xl mx-auto w-full max-w-[412px] overflow-x-hidden border-x border-purple-100/30 dark:border-purple-900/20 transition-colors">
      {/* Scrollable Content Area */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden pb-24 w-full">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/finances" element={<FinancesPage />} />
          <Route path="/chart" element={<ChartPage />} />
          <Route path="/calibration" element={<CalibrationPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {/* Старые ссылки на медицинский раздел ведут в калибровку бюджета */}
          <Route path="/analyses" element={<Navigate to="/calibration" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Native Mobile Bottom Navigation */}
      <BottomNav />

      {/* Secure PIN Lock Screen Modal (Triggered when locked) */}
      <PinLockModal />

      {/* PIN Code Setup Modal */}
      <PinSetupModal isOpen={showPinSetupModal} onClose={closePinSetup} />

      {/* Cloud sync status toast */}
      {cloudSyncNotice && (
        <div
          role="status"
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[160] w-[min(92vw,380px)] rounded-2xl px-3.5 py-3 text-[11px] font-bold shadow-2xl border flex items-start gap-2 ${
            cloudSyncNotice.kind === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : cloudSyncNotice.kind === 'warning'
                ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800'
                : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          <span className="flex-1 leading-snug">{cloudSyncNotice.message}</span>
          <button
            type="button"
            onClick={clearCloudSyncNotice}
            className="flex-shrink-0 opacity-80 hover:opacity-100"
            aria-label="Закрыть уведомление"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <FamilyProvider>
        <FinanceScope>
          <HashRouter>
            <AppContent />
          </HashRouter>
        </FinanceScope>
      </FamilyProvider>
    </ThemeProvider>
  );
};

export default App;
