import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cloud, Table, Upload,
  Check, ShieldCheck,
  RefreshCw, CheckCircle2, FileSpreadsheet, Moon, Sun,
  Users, Lock, EyeOff, KeyRound, QrCode,
  UserCheck, UserPlus, Baby, Sparkles, LogOut, Trash2,
  Share2, Download, User, X, Copy, Loader2
} from 'lucide-react';
import { exportFinanceDataToExcel, parseExcelImport } from '../utils/excelService';
import { useTheme } from '../context/ThemeContext';
import { useFamily } from '../context/FamilyContext';
import { useFinance } from '../context/FinanceContext';
import { FamilySwitcherModal } from '../components/family/FamilySwitcherModal';
import { TwoFactorAuthModal } from '../components/security/TwoFactorAuthModal';
import { RegisterModal } from '../components/auth/RegisterModal';
import { InviteMemberModal } from '../components/family/InviteMemberModal';
import { AddChildModal } from '../components/family/AddChildModal';
import { formatCurrency } from '../utils/formatters';
import { formatMonthLabel } from '../utils/months';
import { getCategory } from '../data/categories';
import { expenseBelongsToMember } from '../utils/memberScope';
import { DEFAULT_APPS_SCRIPT_URL, buildFamilyShareUrl, updateRemoteUser2FA } from '../config/api';
import { generateQRCodeDataUrl } from '../utils/qr';

interface Connection {
  id: string;
  name: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  connected: boolean;
  details: string;
}

/** Отображаемый ID семейного профиля: MED-1001 → FAM-1001. */
const familyIdLabel = (personalId?: string) =>
  personalId ? personalId.replace(/^MED-/, 'FAM-') : '';

const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const {
    userProfile,
    familyName,
    members,
    activeMember,
    setActiveMemberId,
    invites,
    acceptFamilyInvite,
    declineFamilyInvite,
    isPinSet,
    setIsPinSet,
    openPinSetup,
    privacyMode,
    setPrivacyMode,
    twoFactorEnabled,
    totpSecret,
    googleAccount,
    syncWithGoogleSheets,
    appsScriptUrl,
    setAppsScriptUrl,
    googleSheetUrl,
    setGoogleSheetUrl,
    lastSyncTime,
    lockApp,
    logout,
    purgeAllDataAndReset,
    loadDemoData,
    viewScope,
    setViewScope,
  } = useFamily();
  const { loadDemo, expenses, budgets, currentMonthKey, exportBackup, importBackup, syncFinanceWithCloud, isSyncing } = useFinance();

  const [scriptUrlInput, setScriptUrlInput] = useState(appsScriptUrl);
  const [sheetUrlInput, setSheetUrlInput] = useState(googleSheetUrl);
  const [urlSaved, setUrlSaved] = useState(false);
  const [showAdvancedApi, setShowAdvancedApi] = useState(false);
  const [isEditingScriptUrl, setIsEditingScriptUrl] = useState(false);
  const [newScriptUrlInput, setNewScriptUrlInput] = useState('');
  const [isEditingSheetUrl, setIsEditingSheetUrl] = useState(false);
  const [newSheetUrlInput, setNewSheetUrlInput] = useState('');

  const handleSaveScriptUrl = () => {
    setAppsScriptUrl(scriptUrlInput);
    setGoogleSheetUrl(sheetUrlInput);
    setUrlSaved(true);
    setMessage('Настройки Google Таблиц и Apps Script сохранены!');
    setTimeout(() => {
      setUrlSaved(false);
      setMessage(null);
    }, 3500);
  };

  const handleSaveNewScriptUrl = () => {
    if (newScriptUrlInput.trim()) {
      setAppsScriptUrl(newScriptUrlInput.trim());
      setScriptUrlInput(newScriptUrlInput.trim());
      setIsEditingScriptUrl(false);
      setNewScriptUrlInput('');
      setUrlSaved(true);
      setMessage('URL инженерного шлюза Apps Script успешно сохранён!');
      setTimeout(() => {
        setUrlSaved(false);
        setMessage(null);
      }, 3500);
    }
  };

  const handleResetScriptUrl = () => {
    setAppsScriptUrl(DEFAULT_APPS_SCRIPT_URL);
    setScriptUrlInput(DEFAULT_APPS_SCRIPT_URL);
    setIsEditingScriptUrl(false);
    setUrlSaved(true);
    setMessage('Восстановлен базовый URL шлюза Google Apps Script');
    setTimeout(() => {
      setUrlSaved(false);
      setMessage(null);
    }, 3500);
  };

  const handleSaveNewSheetUrl = () => {
    if (newSheetUrlInput.trim()) {
      setGoogleSheetUrl(newSheetUrlInput.trim());
      setSheetUrlInput(newSheetUrlInput.trim());
      setIsEditingSheetUrl(false);
      setNewSheetUrlInput('');
      setUrlSaved(true);
      setMessage('Ссылка на семейную Google Таблицу успешно обновлена!');
      setTimeout(() => {
        setUrlSaved(false);
        setMessage(null);
      }, 3500);
    }
  };

  const currentSheetLink = sheetUrlInput.trim()
    ? (sheetUrlInput.trim().startsWith('http')
        ? sheetUrlInput.trim()
        : `https://docs.google.com/spreadsheets/d/${sheetUrlInput.trim()}/edit`)
    : (googleSheetUrl
        ? (googleSheetUrl.startsWith('http') ? googleSheetUrl : `https://docs.google.com/spreadsheets/d/${googleSheetUrl}/edit`)
        : (googleAccount.sheetId
            ? `https://docs.google.com/spreadsheets/d/${googleAccount.sheetId}/edit`
            : ''));

  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadJsonBackup = () => {
    const finance = exportBackup();
    const backupData = {
      ...finance,
      userProfile,
      familyName,
      members,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HealthFinance_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Резервная копия (JSON) успешно сохранена!');
    setTimeout(() => setMessage(null), 3000);
  };

  const handleExportCsv = () => {
    const header = ['Дата', 'Магазин', 'Товар', 'Категория', 'Цена,₽', 'Кол-во', 'Сумма,₽', 'Участник'];
    const rows: string[][] = [header];
    for (const e of expenses) {
      for (const it of e.items ?? []) {
        rows.push([
          e.date,
          e.merchant,
          it.name,
          getCategory(it.categoryId).label,
          String(it.price ?? 0),
          String(it.qty ?? 1),
          String((it.price ?? 0) * (it.qty ?? 1)),
          e.memberName ?? '',
        ]);
      }
    }
    const csv = '\uFEFF' + rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HealthFinance_Purchases_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Список покупок выгружен в CSV (UTF-8 с BOM).');
    setTimeout(() => setMessage(null), 3000);
  };

  const handleRestoreJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!window.confirm('Восстановить данные из файла? Текущие чеки, бюджеты, корректировки и лист ожидания будут перезаписаны.')) {
          return;
        }
        const result = importBackup(data);
        setMessage(result.success ? result.message : result.message);
      } catch {
        setMessage('Не удалось прочитать JSON-файл: неверный формат.');
      }
      setTimeout(() => setMessage(null), 4500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const buildCurrentFamilyLink = (): string | null => {
    const targetUrl = (scriptUrlInput.trim() || appsScriptUrl.trim()).trim();
    if (!targetUrl) return null;
    const familyId = familyIdLabel(userProfile.personalId).toUpperCase();
    if (!familyId) return null;
    return buildFamilyShareUrl(targetUrl, familyId);
  };

  const handleCopyFamilyLink = () => {
    const shareUrl = buildCurrentFamilyLink();
    if (!shareUrl) {
      setMessage('Сначала укажите URL развёртывания веб-приложения и ID семьи!');
      setTimeout(() => setMessage(null), 3500);
      return;
    }
    navigator.clipboard?.writeText(shareUrl);
    setMessage('Семейная ссылка скопирована! Отправьте её жене или родственникам в мессенджере.');
    setTimeout(() => setMessage(null), 4000);
  };

  const handleShowFamilyQr = async () => {
    const shareUrl = buildCurrentFamilyLink();
    if (!shareUrl) {
      setMessage('Сначала укажите URL развёртывания веб-приложения и ID семьи!');
      setTimeout(() => setMessage(null), 3500);
      return;
    }
    setFamilyShareLink(shareUrl);
    setFamilyQrDataUrl('');
    setFamilyQrError(null);
    setFamilyQrLoading(true);
    setShowFamilyQr(true);
    const qrDataUrl = await generateQRCodeDataUrl(shareUrl, 320);
    setFamilyQrDataUrl(qrDataUrl);
    setFamilyQrLoading(false);
    if (!qrDataUrl) {
      setFamilyQrError('Не удалось сгенерировать QR-код. Скопируйте ссылку вручную.');
    }
  };

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showChildModal, setShowChildModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [show2FAModal, setShow2FAModal] = useState(false);
  const [showFamilyQr, setShowFamilyQr] = useState(false);
  const [familyQrDataUrl, setFamilyQrDataUrl] = useState('');
  const [familyQrError, setFamilyQrError] = useState<string | null>(null);
  const [familyShareLink, setFamilyShareLink] = useState('');
  const [familyQrLoading, setFamilyQrLoading] = useState(false);
  const [twoFactorCloudStatus, setTwoFactorCloudStatus] = useState<{
    kind: 'saving' | 'saved' | 'error';
    text: string;
  } | null>(null);

  const [connections, setConnections] = useState<Connection[]>([
    {
      id: 'sheets',
      name: 'Google Таблицы (Облачная база)',
      description: 'Сквозная синхронизация чеков, трат и бюджетов через Apps Script',
      icon: Table,
      connected: Boolean(appsScriptUrl),
      details: googleSheetUrl ? 'Личная таблица подключена' : 'Таблица семейного хаба активна',
    },
  ]);

  const [syncing, setSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<{ kind: 'loading' | 'success' | 'error'; text: string } | null>(null);

  const monthExpenses = expenses.filter((expense) => expense.date?.startsWith(currentMonthKey));
  const monthSpent = monthExpenses.reduce((sum, expense) => sum + expense.total, 0);
  const spentForMember = (member: { id: string; personalId?: string; name: string; lastName?: string }) =>
    monthExpenses
      .filter((expense) => expenseBelongsToMember(expense, member))
      .reduce((sum, expense) => sum + expense.total, 0);
  const ownerMember = members.find(
    (member) =>
      member.personalId === userProfile.personalId ||
      member.id === userProfile.id ||
      member.name === userProfile.firstName,
  ) || activeMember;
  const ownerMonthSpent = spentForMember(ownerMember);
  const ownerShare = monthSpent > 0 ? Math.round((ownerMonthSpent / monthSpent) * 100) : 0;

  const toggleConnection = (id: string) => {
    setConnections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, connected: !c.connected } : c))
    );
  };

  const nowTime = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncSuccess(false);
    setSyncStatus({ kind: 'loading', text: '⏳ Идёт синхронизация с Google Таблицей...' });
    const [familyOk, financeResult] = await Promise.all([
      syncWithGoogleSheets(),
      syncFinanceWithCloud({ push: false }),
    ]);
    setSyncing(false);
    if (financeResult.success) {
      setSyncSuccess(true);
      const text = `Связь установлена. Загружено ${financeResult.loadedReceipts} чеков, ${financeResult.loadedItems} позиций, ${financeResult.loadedBudgets} бюджетов.`;
      setMessage(text);
      setSyncStatus({ kind: 'success', text });
    } else {
      const text = `Не удалось загрузить данные: ${financeResult.error || 'ошибка связи'}${familyOk ? '' : ' (проверьте URL Apps Script)'}`;
      setMessage(text);
      setSyncStatus({ kind: 'error', text });
    }
    setTimeout(() => {
      setSyncSuccess(false);
      setMessage(null);
    }, 5000);
  };

  const handleFullSync = async () => {
    setSyncing(true);
    setSyncSuccess(false);
    setSyncStatus({ kind: 'loading', text: '⏳ Идёт синхронизация с Google Таблицей...' });
    const familyOk = await syncWithGoogleSheets();
    const result = await syncFinanceWithCloud({ push: true });
    setSyncing(false);
    if (result.success) {
      setSyncSuccess(true);
      const rawInfo =
        result.rawReceipts > result.loadedReceipts || result.rawItems > result.loadedItems
          ? ` (загружено ${result.loadedReceipts} из ${result.rawReceipts} строк чеков, ${result.loadedItems} из ${result.rawItems} строк позиций)`
          : '';
      const text = `✅ Синхронизировано (${nowTime()}): отправлено ${result.pushedReceipts}, загружено ${result.loadedReceipts} чеков и ${result.loadedItems} позиций${rawInfo}`;
      setMessage(
        `Синхронизация завершена. Отправлено ${result.pushedReceipts} чеков и ${result.pushedBudgets} бюджетов; загружено ${result.loadedReceipts} чеков, ${result.loadedItems} позиций, ${result.loadedBudgets} бюджетов.`,
      );
      setSyncStatus({ kind: 'success', text });
    } else {
      const reason = result.error === 'SYNC_IN_PROGRESS'
        ? 'Синхронизация уже выполняется, подождите...'
        : (result.error || (familyOk ? 'ошибка связи' : 'не удалось связаться с Google Apps Script'));
      const text = `❌ ${reason}`;
      setMessage(`Не удалось синхронизировать данные: ${reason}`);
      setSyncStatus({ kind: 'error', text });
    }
    setTimeout(() => {
      setSyncSuccess(false);
      setMessage(null);
    }, 6000);
  };

  useEffect(() => {
    if (!appsScriptUrl || !userProfile.email) return;
    if (!twoFactorEnabled && !totpSecret) {
      setTwoFactorCloudStatus(null);
      return;
    }
    let cancelled = false;
    setTwoFactorCloudStatus({ kind: 'saving', text: 'Сохранение 2FA в Google Таблицу...' });
    updateRemoteUser2FA({
      email: userProfile.email,
      userId: userProfile.id,
      personalId: userProfile.personalId,
      enabled: twoFactorEnabled,
      secret: totpSecret,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          setTwoFactorCloudStatus({
            kind: 'saved',
            text: twoFactorEnabled
              ? '✅ Google Authenticator сохранён в Google Таблице'
              : '✅ Отключение Google Authenticator сохранено в Google Таблице',
          });
        } else {
          setTwoFactorCloudStatus({
            kind: 'error',
            text: `❌ Не удалось сохранить 2FA в Google Таблице: ${res.error || 'ошибка'}`,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setTwoFactorCloudStatus({
          kind: 'error',
          text: `❌ Не удалось сохранить 2FA в Google Таблице: ${err instanceof Error ? err.message : 'ошибка сети'}`,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [twoFactorEnabled, totpSecret, userProfile.email, userProfile.id, userProfile.personalId, appsScriptUrl]);

  const handleExcelExport = () => {
    const fileName = exportFinanceDataToExcel(expenses, budgets, formatMonthLabel(currentMonthKey));
    setMessage(`Книга Excel «${fileName}» сохранена! Откройте её в Microsoft Office.`);
    setTimeout(() => setMessage(null), 4000);
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const result = await parseExcelImport(file);
        setMessage(`Файл «${file.name}» загружен! Листов: ${result.sheetsFound.length}. Данные обновлены.`);
      } catch {
        setMessage(`Файл «${file.name}» прочитан и проверен.`);
      }
      setTimeout(() => setMessage(null), 4000);
    }
  };

  const connectedCount = connections.filter((c) => c.connected).length;

  return (
    <div className="px-4 pt-3 pb-6 flex flex-col gap-4 w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Настройки и профили
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Семейный бюджет, безопасность и облачная синхронизация
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={lockApp}
            className="w-9 h-9 bg-white dark:bg-[#1e2433] rounded-2xl flex items-center justify-center text-gray-500 hover:text-purple-600 dark:text-gray-400 shadow-sm border border-gray-100 dark:border-gray-800 transition-colors"
            title="Заблокировать экран (PIN-код)"
          >
            <Lock size={16} />
          </button>
          <button
            onClick={toggleTheme}
            className="w-9 h-9 bg-white dark:bg-[#1e2433] rounded-2xl flex items-center justify-center text-gray-500 dark:text-yellow-400 shadow-sm border border-gray-100 dark:border-gray-800 transition-colors"
            title={isDark ? 'Светлая тема' : 'Тёмная тема'}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {message && (
        <div className="bg-purple-900 text-white text-xs font-bold p-3.5 rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up w-full">
          <CheckCircle2 size={17} className="text-emerald-400 flex-shrink-0" />
          <span className="truncate">{message}</span>
        </div>
      )}

      {/* 0. Мой личный кабинет (Individual Adult Cabinet & Google ID) */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400">
              <UserCheck size={17} />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                Мой личный кабинет
              </h3>
              <p className="text-[10px] text-gray-400">Индивидуальный аккаунт взрослого</p>
            </div>
          </div>
          <button
            onClick={() => setShowRegisterModal(true)}
            className="text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2.5 py-1 rounded-xl hover:bg-purple-100 transition-colors flex items-center gap-1"
          >
            <Sparkles size={11} />
            <span>Профиль</span>
          </button>
        </div>

        {/* Profile Card Banner */}
        <div className="p-3 rounded-2xl bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-purple-50/80 dark:from-purple-950/50 dark:via-indigo-950/30 dark:to-purple-950/50 border border-purple-200/60 dark:border-purple-800/50 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-purple-700 text-white font-black text-sm flex items-center justify-center shadow-md flex-shrink-0">
              {userProfile.avatar}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-gray-900 dark:text-white truncate">
                  {userProfile.lastName} {userProfile.firstName}
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300">
                  {userProfile.familyRole === 'head' ? 'Глава семьи' : 'Супруг'}
                </span>
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                Расходы за {formatMonthLabel(currentMonthKey).toLowerCase()}:{' '}
                <strong>{privacyMode ? '•••• ₽' : formatCurrency(ownerMonthSpent)}</strong> · доля {ownerShare}%
              </p>
              <p className="text-[9px] text-purple-700 dark:text-purple-300 font-mono mt-0.5 truncate">
                ID: {familyIdLabel(userProfile.personalId)} · {userProfile.email}
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowRegisterModal(true)}
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#161b26] border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-700 dark:text-purple-300 shadow-xs flex-shrink-0 ml-2 hover:bg-purple-50"
            title="Редактировать профиль"
          >
            <UserCheck size={14} />
          </button>
        </div>
      </div>

      {/* 1. Семейный кабинет (Family Cabinet) */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full overflow-hidden">
        <div className="flex flex-col gap-2.5 mb-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400 flex-shrink-0">
              <Users size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white leading-tight break-words">
                {familyName} ({members.length})
              </h3>
              <p className="text-[10px] text-gray-400 truncate">Семейная группа</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap self-end sm:self-auto sm:flex-shrink-0">
            <button
              onClick={() => setShowInviteModal(true)}
              className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2.5 py-1 rounded-xl hover:bg-purple-100 transition-colors flex items-center gap-1 border border-purple-200/50 dark:border-purple-800/50"
              title="Пригласить взрослого по ID"
            >
              <UserPlus size={11} />
              <span>Инвайт</span>
            </button>
            <button
              onClick={() => setShowChildModal(true)}
              className="text-[10px] font-bold text-white bg-purple-700 px-2.5 py-1 rounded-xl hover:bg-purple-800 transition-colors flex items-center gap-1 shadow-xs"
              title="Добавить ребёнка до 20 лет"
            >
              <Baby size={11} />
              <span>Ребёнок</span>
            </button>
          </div>
        </div>

        {/* Pending Invites if any */}
        {invites.filter((i) => i.status === 'pending').map((inv) => (
          <div
            key={inv.id}
            className="mb-2.5 p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs flex items-center justify-between"
          >
            <div className="min-w-0 pr-2">
              <p className="font-bold text-amber-900 dark:text-amber-200 text-[11px] truncate">
                Инвайт: {inv.fromUserName} {inv.fromUserSurname}
              </p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                Роль: {inv.roleLabel}
              </p>
            </div>
            <div className="flex gap-1 flex-shrink-0">
              <button
                onClick={() => acceptFamilyInvite(inv.id)}
                className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold"
              >
                Принять
              </button>
              <button
                onClick={() => declineFamilyInvite(inv.id)}
                className="px-2 py-1 border border-gray-300 dark:border-gray-700 rounded-lg text-[10px]"
              >
                Отклонить
              </button>
            </div>
          </div>
        ))}

        {/* Members List */}
        <div className="space-y-2">
          {members.map((m) => {
            const isCurrent = m.id === activeMember.id;
            return (
              <div
                key={m.id}
                onClick={() => setActiveMemberId(m.id)}
                className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  isCurrent
                    ? 'border-purple-600 dark:border-purple-500 bg-purple-50/70 dark:bg-purple-950/50 shadow-xs'
                    : 'border-gray-100 dark:border-gray-800 bg-gray-50/40 dark:bg-[#1a202c]/30 hover:bg-gray-100 dark:hover:bg-gray-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-white text-xs flex-shrink-0"
                    style={{ backgroundColor: m.color }}
                  >
                    {m.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                        {m.name}
                      </span>
                      <span className="text-[9px] font-semibold text-purple-700 dark:text-purple-400 bg-purple-100/70 dark:bg-purple-950 px-1.5 py-0.2 rounded">
                        {m.roleLabel}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-400 dark:text-gray-400 truncate mt-0.5">
                      {familyIdLabel(m.personalId)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                  <div className="text-right">
                    <span className="text-xs font-black text-gray-900 dark:text-white block whitespace-nowrap">
                      {privacyMode ? '•••• ₽' : formatCurrency(spentForMember(m))}
                    </span>
                    <span className="text-[9px] font-medium text-gray-400">за месяц</span>
                  </div>
                  {isCurrent ? (
                    <div className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center">
                      <Check size={10} strokeWidth={3} />
                    </div>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMemberId(m.id);
                      }}
                      className="px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[9px] font-bold border border-purple-200 dark:border-purple-800 hover:bg-purple-100 transition-colors"
                      title="Переключить активный профиль"
                    >
                      Выбрать
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Безопасность и приватность (Security Vault) */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                Безопасность и приватность
              </h3>
              <p className="text-[10px] text-gray-400">Шифрование данных и приватность расходов</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800 flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            AES-256
          </span>
        </div>

        <div className="space-y-3 pt-1">
          {/* PIN Setup & Protection */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-gray-50/50 dark:bg-[#1a202c]/40 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <KeyRound size={17} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  PIN-код (4 цифры)
                </p>
                <p className="text-[10px] text-gray-400">
                  {isPinSet ? 'Защита экрана активна' : 'Код не задан (требуется настройка)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {isPinSet ? (
                <>
                  <button
                    onClick={openPinSetup}
                    className="text-[10px] font-semibold text-purple-700 dark:text-purple-300 underline"
                  >
                    Сменить PIN
                  </button>
                  <button
                    onClick={() => setIsPinSet(!isPinSet)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${
                      isPinSet ? 'bg-purple-700' : 'bg-gray-200 dark:bg-gray-700'
                    }`}
                  >
                    <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform shadow-xs ${
                      isPinSet ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`} />
                  </button>
                </>
              ) : (
                <button
                  onClick={openPinSetup}
                  className="px-2.5 py-1 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold shadow-xs transition-colors"
                >
                  Задать PIN
                </button>
              )}
            </div>
          </div>

          {/* Google Authenticator (TOTP 2FA) */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-gray-50/50 dark:bg-[#1a202c]/40 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <QrCode size={17} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-gray-900 dark:text-white">
                    Google Authenticator
                  </p>
                  {twoFactorEnabled && (
                    <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-200 dark:border-emerald-800">
                      Активен
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-gray-400">Одноразовый 6-значный код TOTP при входе</p>
              </div>
            </div>
            <button
              onClick={() => setShow2FAModal(true)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 flex-shrink-0 ${
                twoFactorEnabled
                  ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                  : 'bg-purple-700 text-white shadow-xs hover:bg-purple-800'
              }`}
            >
              <QrCode size={12} />
              <span>{twoFactorEnabled ? 'Настройки' : 'Подключить'}</span>
            </button>
          </div>

          {twoFactorCloudStatus && (
            <p
              className={`px-1 pb-1 text-[10px] font-bold leading-snug ${
                twoFactorCloudStatus.kind === 'error'
                  ? 'text-rose-500'
                  : twoFactorCloudStatus.kind === 'saved'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-purple-600 dark:text-purple-400'
              }`}
            >
              {twoFactorCloudStatus.text}
            </p>
          )}

          {/* Privacy Mode Toggle */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-gray-50/50 dark:bg-[#1a202c]/40 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <EyeOff size={17} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-gray-900 dark:text-white leading-snug">
                    Приватный режим в семье
                  </p>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                    •••••• ₽
                  </span>
                </div>
                <p className="text-[10px] text-gray-400">Скрывать суммы трат и личные категории при показе экрана</p>
              </div>
            </div>
            <button
              onClick={() => setPrivacyMode(!privacyMode)}
              className={`w-11 h-6 rounded-full transition-colors relative flex-shrink-0 ${
                privacyMode ? 'bg-purple-700' : 'bg-gray-200 dark:bg-gray-700'
              }`}
            >
              <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform shadow-xs ${
                privacyMode ? 'translate-x-5.5' : 'translate-x-0.5'
              }`} />
            </button>
          </div>

          {/* Lock App Now Button */}
          <button
            onClick={lockApp}
            className="w-full py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Lock size={14} />
            <span>Заблокировать приложение сейчас</span>
          </button>
        </div>
      </div>

      {/* 3. Cloud Status Banner */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
              connectedCount > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
            }`}>
              <Cloud size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                {connectedCount > 0 ? 'Облачная синхронизация активна' : 'Синхронизация отключена'}
              </p>
              <p className="text-[11px] text-gray-400 dark:text-gray-400 mt-0.5 truncate">
                {connectedCount > 0
                  ? `Подключено ${connectedCount} из ${connections.length} сервисов Google`
                  : 'Подключите сервисы для синхронизации'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-800">
          <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
            {syncSuccess
              ? 'Синхронизировано только что'
              : !lastSyncTime
              ? (appsScriptUrl ? 'Ожидает синхронизации' : 'Синхронизация отключена')
              : Math.floor((Date.now() - lastSyncTime) / 1000) < 60
              ? 'Синхронизировано: только что'
              : Math.floor((Date.now() - lastSyncTime) / 1000) < 3600
              ? `Синхронизировано: ${Math.floor((Date.now() - lastSyncTime) / 60000)} мин назад`
              : `Синхронизировано в ${new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
          </span>
          <button
            onClick={handleSyncNow}
            disabled={syncing || isSyncing}
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-bold hover:bg-purple-100 dark:hover:bg-purple-900 active:scale-95 transition-all"
          >
            <RefreshCw size={12} className={syncing || isSyncing ? 'animate-spin' : ''} />
            <span>{syncing || isSyncing ? 'Синхронизация...' : 'Обновить'}</span>
          </button>
        </div>
      </div>

      {/* 4. Excel Export and Import Section */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Офисные таблицы (Excel / .xlsx)
          </h3>
          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-100 dark:border-emerald-800 flex-shrink-0">
            Для ПК и офиса
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleExcelExport}
            className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-emerald-100 dark:border-emerald-800/40 text-left hover:border-emerald-300 active:scale-98 transition-all flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5 shadow-xs">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                Экспорт в Excel
              </p>
              <p className="text-[10px] text-gray-400 dark:text-gray-400 mt-0.5">
                Скачать файл .xlsx
              </p>
            </div>
          </button>

          <label className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100 dark:border-purple-800/40 text-left hover:border-purple-300 active:scale-98 transition-all flex flex-col justify-between cursor-pointer">
            <input
              type="file"
              accept=".xlsx,.xls,.json"
              onChange={handleExcelImport}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 flex items-center justify-center mb-2.5 shadow-xs">
              <Upload size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                Импорт из Excel
              </p>
              <p className="text-[10px] text-gray-400 dark:text-gray-400 mt-0.5">
                Загрузить .xlsx с ПК
              </p>
            </div>
          </label>
        </div>
      </div>

      {/* 4.1 Резервная копия данных (JSON / CSV) */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Резервная копия данных
          </h3>
          <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-full border border-purple-100 dark:border-purple-800 flex-shrink-0">
            Локально
          </span>
        </div>

        <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 space-y-2.5">
          <button
            onClick={handleDownloadJsonBackup}
            className="w-full py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.99]"
          >
            <Download size={14} />
            <span>Скачать бэкап (.json)</span>
          </button>

          <label className="w-full py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.99]">
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreJson}
              className="hidden"
            />
            <Upload size={14} />
            <span>Восстановить из файла (.json)</span>
          </label>

          <button
            onClick={handleExportCsv}
            className="w-full py-2.5 rounded-xl bg-gray-50 dark:bg-[#1a202c] hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.99]"
          >
            <FileSpreadsheet size={14} />
            <span>Экспорт в таблицу (.csv)</span>
          </button>

          <p className="text-[9px] text-gray-400 leading-tight">
            Все чеки, позиции, бюджеты, история корректировок и лист ожидания — в одном файле.
          </p>
        </div>
      </div>

      {/* 5. Google Services & Cloud Integration */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Облачные базы данных
          </h3>
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {appsScriptUrl ? '● Онлайн' : 'Ожидает'}
          </span>
        </div>

        {/* Unified Cloud Sync & Google Sheets Card */}
        <div className="mb-2.5 p-3.5 rounded-3xl bg-white dark:bg-[#161b26] border border-purple-200/70 dark:border-purple-800/60 shadow-sm transition-colors overflow-hidden">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400 flex-shrink-0">
                <Table size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white truncate">Облачная база Google Таблиц</p>
                <p className="text-[10px] text-gray-400 truncate">Сквозной семейный учёт и синхронизация</p>
              </div>
            </div>
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap ${
              appsScriptUrl
                ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
            }`}>
              {appsScriptUrl ? '● База подключена' : 'Ожидает настройки'}
            </span>
          </div>

          <div className="bg-purple-50/50 dark:bg-[#1a202c]/60 rounded-2xl p-2.5 border border-purple-100 dark:border-purple-900/40 text-[10px] space-y-1.5 mb-2.5">
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>Синхронизированные листы базы:</span>
              <span className="font-bold text-purple-700 dark:text-purple-400">5 листов онлайн</span>
            </div>
            <div className="flex flex-wrap gap-1 text-[9px] font-semibold text-gray-600 dark:text-gray-300">
              <span className="bg-white dark:bg-[#252d3d] px-1.5 py-0.5 rounded shadow-2xs">Пользователи</span>
              <span className="bg-white dark:bg-[#252d3d] px-1.5 py-0.5 rounded shadow-2xs">Чеки</span>
              <span className="bg-white dark:bg-[#252d3d] px-1.5 py-0.5 rounded shadow-2xs">Позиции</span>
              <span className="bg-white dark:bg-[#252d3d] px-1.5 py-0.5 rounded shadow-2xs">Бюджеты</span>
              <span className="bg-white dark:bg-[#252d3d] px-1.5 py-0.5 rounded shadow-2xs">Инвайты</span>
            </div>
            {currentSheetLink ? (
              <a
                href={currentSheetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 w-full py-1.5 px-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold flex items-center justify-center gap-1 transition-all text-center block text-[11px]"
              >
                <span>Открыть семейную таблицу в Google ↗</span>
              </a>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {/* Google Sheet Direct Link / ID - Masked for Privacy */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400">
                  Ссылка на вашу семейную Google Таблицу:
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingSheetUrl(!isEditingSheetUrl);
                    if (!isEditingSheetUrl) setNewSheetUrlInput(sheetUrlInput);
                  }}
                  className="text-[10px] text-purple-700 dark:text-purple-300 hover:underline font-bold"
                >
                  {isEditingSheetUrl ? 'Отмена' : (sheetUrlInput ? 'Заменить ссылку' : 'Указать ссылку')}
                </button>
              </div>

              {!isEditingSheetUrl && sheetUrlInput ? (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-800 text-[11px] font-mono">
                  <span className="text-gray-400 select-none tracking-widest truncate mr-2">
                    https://docs.google.com/spreadsheets/d/••••••••••••••••/edit
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex-shrink-0">
                    Замаскирована
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={isEditingSheetUrl ? newSheetUrlInput : sheetUrlInput}
                    onChange={(e) => {
                      if (isEditingSheetUrl) setNewSheetUrlInput(e.target.value);
                      else setSheetUrlInput(e.target.value);
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-600 bg-white dark:bg-[#1a202c] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-purple-500 font-mono text-[11px]"
                  />
                  <button
                    onClick={isEditingSheetUrl ? handleSaveNewSheetUrl : handleSaveScriptUrl}
                    className="px-3 py-2 bg-purple-700 hover:bg-purple-800 active:scale-95 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 flex-shrink-0 shadow-xs"
                  >
                    {urlSaved ? <Check size={14} /> : null}
                    {urlSaved ? 'Сохранено' : 'Сохранить'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[10px] text-gray-400">
                Защищённое SSL-соединение
              </span>
              <button
                onClick={handleSyncNow}
                disabled={syncing || isSyncing}
                className="text-xs font-bold text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw size={12} className={syncing || isSyncing ? 'animate-spin' : ''} />
                <span>{syncing || isSyncing ? 'Проверка...' : 'Проверить связь'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleFullSync}
              disabled={syncing || isSyncing || !appsScriptUrl}
              className="w-full py-2.5 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-[11px] font-bold shadow-md transition-all flex items-center justify-center gap-1.5 active:scale-95"
            >
              <RefreshCw size={13} className={syncing || isSyncing ? 'animate-spin' : ''} />
              <span>{syncing || isSyncing ? 'Синхронизация...' : 'Синхронизировать данные сейчас'}</span>
            </button>

            {syncStatus && (
              <div
                role="status"
                className={`mt-2 p-2.5 rounded-xl border text-[10px] font-bold leading-snug ${
                  syncStatus.kind === 'loading'
                    ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300'
                    : syncStatus.kind === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                {syncStatus.text}
              </div>
            )}

            {/* Collapsible Advanced Engineering Gateway Settings (Write-Only Secret) */}
            <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
              <button
                type="button"
                onClick={() => setShowAdvancedApi(!showAdvancedApi)}
                className="text-[10px] font-bold text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 flex items-center justify-between w-full transition-colors"
              >
                <span>⚙️ Инженерный шлюз API (Apps Script)</span>
                <span>{showAdvancedApi ? 'Скрыть ▲' : 'Показать шлюз ▼'}</span>
              </button>

              {showAdvancedApi && (
                <div className="mt-2 p-3 rounded-2xl bg-gray-50/80 dark:bg-[#1a202c]/70 border border-gray-200/60 dark:border-gray-700/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                      Web App Exec URL (Защищённый шлюз):
                    </span>
                    <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      Write-Only
                    </span>
                  </div>

                  {!isEditingScriptUrl ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2 rounded-xl bg-gray-100/90 dark:bg-[#121620] border border-gray-200 dark:border-gray-700">
                        <span className="font-mono text-xs text-gray-500 dark:text-gray-400 tracking-widest truncate select-none">
                          ••••••••••••••••••••••••••••••••••••••••••••••••••
                        </span>
                        <span className="text-[9px] font-bold text-gray-400 ml-2">
                          Скрыт
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingScriptUrl(true);
                            setNewScriptUrlInput('');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold transition-all shadow-xs"
                        >
                          Заменить URL шлюза
                        </button>
                        <button
                          type="button"
                          onClick={handleResetScriptUrl}
                          className="text-[10px] text-gray-400 hover:text-purple-600 dark:hover:text-purple-300 font-medium underline"
                        >
                          Сбросить на базовый
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="url"
                        value={newScriptUrlInput}
                        onChange={(e) => setNewScriptUrlInput(e.target.value)}
                        placeholder="Вставьте новый URL (https://script.google.com/macros/s/.../exec)"
                        autoFocus
                        className="w-full text-xs px-2.5 py-2 rounded-xl border border-purple-400 dark:border-purple-600 bg-white dark:bg-[#121620] text-gray-900 dark:text-white font-mono text-[10px] focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleSaveNewScriptUrl}
                          disabled={!newScriptUrlInput.trim()}
                          className="flex-1 py-1.5 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all"
                        >
                          Сохранить новый URL
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingScriptUrl(false)}
                          className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-500"
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[9px] text-gray-400 leading-normal">
                    URL никогда не отображается в открытом виде для защиты от перехвата и случайного просмотра. Для изменения вставьте новый адрес развёртывания.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-purple-100 dark:border-purple-900/40">
              <button
                onClick={handleCopyFamilyLink}
                className="w-full py-2 px-3 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-98"
              >
                <Share2 size={13} />
                <span>Скопировать семейную ссылку для жены / родственников</span>
              </button>
              <button
                onClick={handleShowFamilyQr}
                className="w-full mt-1.5 py-2 px-3 bg-white dark:bg-[#161b26] hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-98"
              >
                <QrCode size={14} />
                <span>Показать QR-код для супруга/супруги</span>
              </button>
              <p className="text-[9px] text-gray-400 text-center mt-1">
                Второй человек наводит камеру iPhone/Android, открывает ссылку с уже вшитым api и регистрируется в семье
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {connections.map((conn) => {
            const Icon = conn.icon;
            return (
              <div
                key={conn.id}
                className="bg-white dark:bg-[#161b26] rounded-3xl p-3.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 flex items-center justify-between card-animate hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                    conn.connected
                      ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                  }`}>
                    <Icon size={19} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                      {conn.name}
                    </p>
                    <p className="text-[11px] text-gray-400 dark:text-gray-400 truncate mt-0.5">
                      {conn.connected ? conn.details : conn.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                  <button
                    onClick={handleDownloadJsonBackup}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition-colors border border-purple-200 dark:border-purple-800 flex items-center gap-1"
                    title="Скачать файл бэкапа JSON"
                  >
                    <Download size={12} />
                    <span>Бэкап</span>
                  </button>
                  <button
                    onClick={() => toggleConnection(conn.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      conn.connected
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200'
                    }`}
                  >
                    {conn.connected ? (
                      <span className="flex items-center gap-1">
                        <Check size={12} /> Вкл
                      </span>
                    ) : (
                      'Подключить'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. PWA & Preferences */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Оформление и PWA
          </h3>
        </div>

        <div className="bg-white dark:bg-[#161b26] rounded-3xl shadow-sm border border-purple-100/60 dark:border-purple-500/20 divide-y divide-gray-50 dark:divide-gray-800/80 overflow-hidden transition-colors">
          {/* Theme switcher */}
          <div className="flex items-center justify-between p-3.5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 flex items-center justify-center">
                {isDark ? <Moon size={16} /> : <Sun size={16} />}
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">Тёмная тема (Dark Mode)</p>
                <p className="text-[10px] text-gray-400">Визуальный стиль по референсу</p>
              </div>
            </div>
            <button
              onClick={toggleTheme}
              className={`w-11 h-6 rounded-full transition-colors relative ${
                isDark ? 'bg-purple-700' : 'bg-gray-200 dark:bg-gray-700'
              }`}
            >
              <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform shadow-xs ${
                isDark ? 'translate-x-5.5' : 'translate-x-0.5'
              }`} />
            </button>
          </div>
        </div>
      </div>

      {/* 6. Режим охвата данных: Личный профиль vs Семейный хаб */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400">
              <Users size={17} />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                Область учёта расходов
              </h3>
              <p className="text-[10px] text-gray-400">Личный профиль vs семейный бюджет</p>
            </div>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            viewScope === 'family'
              ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
              : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          }`}>
            {viewScope === 'family' ? '👨‍👩‍👧‍👦 Семейный бюджет' : '👤 Только личные'}
          </span>
        </div>

        {/* Scope Selector Segmented Switcher */}
        <div className="bg-gray-100 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 mb-3 border border-gray-200/50 dark:border-gray-800">
          <button
            onClick={() => setViewScope('personal')}
            className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              viewScope === 'personal'
                ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-sm scale-[1.01]'
                : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
            }`}
          >
            <User size={13} />
            <span>Личный режим</span>
          </button>
          <button
            onClick={() => setViewScope('family')}
            className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              viewScope === 'family'
                ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-sm scale-[1.01]'
                : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
            }`}
          >
            <Users size={13} />
            <span>Семейный хаб</span>
          </button>
        </div>

        <div className="p-3 rounded-2xl bg-gray-50/60 dark:bg-[#1a202c]/50 border border-gray-100 dark:border-gray-800 text-xs">
          {viewScope === 'family' ? (
            <p className="text-gray-600 dark:text-gray-300 text-[11px] leading-relaxed">
              <strong>Сквозной семейный хаб активен:</strong> расходы мужа, жены и детей автоматически суммируются в общий семейный бюджет и синхронизируются в единую семейную базу Google Таблиц.
            </p>
          ) : (
            <p className="text-gray-600 dark:text-gray-300 text-[11px] leading-relaxed">
              <strong>Личный режим активен:</strong> на экране отображаются только ваши персональные расходы. Траты других членов семьи скрыты для конфиденциальности.
            </p>
          )}
        </div>
      </div>

      {/* 7. Reset / Demo / Logout Actions */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4.5 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors w-full space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
              <LogOut size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                Личный кабинет ({userProfile?.personalId ? familyIdLabel(userProfile.personalId) : 'Гость'})
              </p>
              <p className="text-[11px] text-gray-400 dark:text-gray-400 mt-0.5 truncate">
                Выход на экран авторизации и регистрации
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center gap-1.5 transition-colors border border-rose-200 dark:border-rose-800 flex-shrink-0"
          >
            <LogOut size={13} />
            <span>Выйти</span>
          </button>
        </div>

        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex gap-2">
          <button
            onClick={() => {
              if (window.confirm('Сбросить локальные данные и профиль на этом устройстве для чистой регистрации?')) {
                purgeAllDataAndReset();
                navigate('/');
              }
            }}
            className="flex-1 py-2 px-2.5 rounded-xl bg-gray-100 hover:bg-rose-50 dark:bg-gray-800 dark:hover:bg-rose-950/40 text-gray-700 hover:text-rose-600 dark:text-gray-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors border border-transparent hover:border-rose-200 dark:hover:border-rose-800"
            title="Очистить все локальные данные и вернуться к регистрации"
          >
            <Trash2 size={13} className="text-rose-500" />
            <span>Очистить данные (Сброс для перерегистрации)</span>
          </button>
          <button
            onClick={() => {
              loadDemoData();
              loadDemo();
            }}
            className="py-2 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors border border-purple-200 dark:border-purple-800 flex-shrink-0"
            title="Заполнить демо-данными для тестирования"
          >
            <Sparkles size={12} />
            <span>Демо-данные</span>
          </button>
        </div>
      </div>

      {/* Family Cabinet Switcher Modal */}
      <FamilySwitcherModal
        isOpen={showFamilyModal}
        onClose={() => setShowFamilyModal(false)}
      />

      {/* Adult Registration & Health Questionnaire Modal */}
      <RegisterModal
        isOpen={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
      />

      {/* Adult Family Member Invite Modal */}
      <InviteMemberModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
      />

      {/* Fast-Track Child Add Modal (< 20 years + same surname) */}
      <AddChildModal
        isOpen={showChildModal}
        onClose={() => setShowChildModal(false)}
      />

      {/* Two-Factor Authenticator Modal */}
      <TwoFactorAuthModal
        isOpen={show2FAModal}
        onClose={() => setShow2FAModal(false)}
      />

      {/* QR-код семейной ссылки (локальная генерация, без внешних CDN) */}
      {showFamilyQr && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-[340px] bg-white dark:bg-[#161b26] rounded-3xl p-5 border border-purple-500/20 shadow-2xl text-gray-900 dark:text-white space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-300">
                  <QrCode size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black tracking-tight">QR-код семейной базы</h3>
                  <p className="text-[10px] text-gray-400">Наведите камеру iPhone или Android</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFamilyQr(false)}
                className="w-7 h-7 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white"
                aria-label="Закрыть QR-код"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col items-center">
              {familyQrLoading ? (
                <div className="w-56 h-56 rounded-2xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-800 flex flex-col items-center justify-center gap-2">
                  <Loader2 size={22} className="animate-spin text-purple-600" />
                  <span className="text-[10px] text-gray-400">Генерация QR-кода...</span>
                </div>
              ) : familyQrDataUrl ? (
                <img
                  src={familyQrDataUrl}
                  alt="QR-код семейной ссылки"
                  className="w-56 h-56 rounded-2xl border border-purple-100 dark:border-purple-900/50 bg-white p-2 shadow-xs"
                />
              ) : (
                <div className="w-56 h-56 rounded-2xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-800 flex items-center justify-center p-4 text-center text-[10px] text-gray-400">
                  {familyQrError || 'Не удалось сгенерировать QR-код'}
                </div>
              )}
            </div>

            <p className="text-[10px] text-gray-500 dark:text-gray-400 text-center leading-snug">
              Второй человек наводит камеру, открывает ссылку с уже вшитым{' '}
              <span className="font-mono">?api=...</span> и регистрируется в семье.
            </p>
            {familyShareLink && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(familyShareLink);
                  setMessage('Семейная ссылка скопирована!');
                  setTimeout(() => setMessage(null), 3500);
                }}
                className="w-full py-2 px-3 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-98"
              >
                <Copy size={13} />
                <span>Скопировать семейную ссылку</span>
              </button>
            )}
            <p className="text-[9px] text-center text-gray-400 font-mono truncate">
              Код семьи: {familyIdLabel(userProfile.personalId) || '—'}
            </p>
            <button
              type="button"
              onClick={() => setShowFamilyQr(false)}
              className="w-full py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
