/**
 * Centralized API configuration & Google Apps Script backend integration
 */

export const DEFAULT_APPS_SCRIPT_URL = import.meta.env.VITE_APPS_SCRIPT_URL || '';

/**
 * Ссылка на эталонную Google Таблицу-шаблон для BYOD-копирования.
 * Автору нужно заменить placeholder на ссылку вида
 * https://docs.google.com/spreadsheets/d/<ID_ЭТАЛОННОЙ_ТАБЛИЦЫ>/copy
 */
export const TEMPLATE_SHEET_COPY_URL =
  'https://docs.google.com/spreadsheets/d/1ZWAewTo6E_DXM-bw6a2p0f39ZgtyivUv1i7Wt9jDuYA/copy';

export const isValidAppsScriptUrl = (url: string): boolean =>
  /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?.*)?$/i.test(url.trim());

/** Собирает ссылку-приглашение вида <ORIGIN><BASE_PATH>?api=...&family=... */
export const buildFamilyShareUrl = (gatewayUrl: string, familyId: string): string => {
  const basePath = import.meta.env.BASE_URL || '/';
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${window.location.origin}${normalizedBase}?api=${encodeURIComponent(gatewayUrl.trim())}&family=${encodeURIComponent(familyId.trim())}`;
};

/** Читает api / family из query string или hash-роута (оба варианта поддерживаются). */
export const readIncomingCloudParams = (): { apiUrl: string; familyCode: string } => {
  let apiUrl = '';
  let familyCode = '';
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashQuery = window.location.hash.includes('?')
      ? window.location.hash.slice(window.location.hash.indexOf('?') + 1)
      : '';
    const hashParams = new URLSearchParams(hashQuery);
    const urlKeys = ['api', 'syncUrl', 'scriptUrl', 'appsScriptUrl'];
    for (const params of [searchParams, hashParams]) {
      if (!apiUrl) {
        for (const key of urlKeys) {
          const incomingUrl = params.get(key);
          if (incomingUrl && /^https?:\/\//i.test(incomingUrl.trim())) {
            apiUrl = incomingUrl.trim();
            break;
          }
        }
      }
      if (!familyCode) {
        familyCode = (params.get('family') || params.get('familyId') || '').trim().toUpperCase();
      }
    }
  } catch {
    // ignore malformed URLs
  }
  return { apiUrl, familyCode };
};

export const getAppsScriptUrl = (): string => {
  try {
    const saved = localStorage.getItem('app-google-script-url');
    if (saved && saved.trim().startsWith('http')) {
      return saved.trim();
    }
  } catch (e) {
    console.warn('Could not read from localStorage:', e);
  }
  return DEFAULT_APPS_SCRIPT_URL;
};

const DEMO_ACCOUNT_EMAILS = new Set([
  'alex.ivanov@example.com',
  'elena.ivanova@example.com',
  'dmitriy.smirnov@example.com',
  'demo.family@gmail.com',
]);

const isDemoRecord = (user: any): boolean => {
  if (user?.isDemo === false) return false;
  return (
    user?.isDemo === true ||
    String(user?.id || '').startsWith('demo') ||
    DEMO_ACCOUNT_EMAILS.has(String(user?.email || '').trim().toLowerCase())
  );
};

const REQUEST_TIMEOUT_MS = 8000;

const fetchWithTimeout = async (url: string, init?: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const saveAppsScriptUrl = (url: string): void => {
  try {
    const clean = url.trim();
    if (clean) {
      localStorage.setItem('app-google-script-url', clean);
    } else {
      localStorage.setItem('app-google-script-url', DEFAULT_APPS_SCRIPT_URL);
    }
  } catch (e) {
    console.warn('Could not write to localStorage:', e);
  }
};

export async function testAppsScriptConnection(url?: string): Promise<{ ok: boolean; message: string }> {
  const target = (url ?? getAppsScriptUrl()).trim();
  if (!target) return { ok: false, message: 'URL не указан' };
  try {
    const separator = target.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(`${target}${separator}action=ping`, { method: 'GET' });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
    const data = await res.json();
    if (data && data.success) return { ok: true, message: 'Соединение установлено' };
    return { ok: false, message: data?.message || data?.error || 'Сервер ответил ошибкой' };
  } catch (err: any) {
    console.warn('testAppsScriptConnection error:', err);
    return {
      ok: false,
      message: err?.name === 'AbortError' ? 'Превышен таймаут проверки' : err?.message || 'Ошибка сети',
    };
  }
}

/** Проверяет связь и создаёт/дополняет все 7 листов через ?action=init. */
export async function initializeRemoteDatabase(
  url?: string,
): Promise<{ ok: boolean; message: string; sheets?: string[] }> {
  const target = (url ?? getAppsScriptUrl()).trim();
  if (!target) return { ok: false, message: 'URL не указан' };
  try {
    const separator = target.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(`${target}${separator}action=init`, { method: 'GET' });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
    const data = await res.json();
    if (data && data.success) {
      return {
        ok: true,
        message: data.message || 'База инициализирована',
        sheets: Array.isArray(data.sheets) ? data.sheets : undefined,
      };
    }
    return { ok: false, message: String(data?.message || data?.error || 'Сервер ответил ошибкой') };
  } catch (err: any) {
    console.warn('initializeRemoteDatabase error:', err);
    return {
      ok: false,
      message: err?.name === 'AbortError' ? 'Превышен таймаут инициализации' : err?.message || 'Ошибка сети',
    };
  }
}

export interface RemoteUserRecord {
  ID_Пользователя?: string;
  Персональный_ID?: string;
  Фамилия?: string;
  Имя?: string;
  Отчество?: string;
  Роль_в_семье?: string;
  Email?: string;
  Пароль_хэш?: string;
  Дата_регистрации?: string;
  [key: string]: any;
}

export interface RemoteUsersFetchResult {
  ok: boolean;
  users: RemoteUserRecord[];
  error?: string;
}

export interface PullAllRawData {
  users: any[];
  receipts: any[];
  receipt_items: any[];
  budgets: any[];
  invites: any[];
}

export interface PullAllResult {
  data: PullAllRawData | null;
  error?: unknown;
  message?: string;
}

let pullAllInFlight: Promise<PullAllResult> | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? error.message : String(error);
  return error instanceof TypeError || /network|failed to fetch|load failed/i.test(message);
}

async function fetchPullAllOnce(url: string): Promise<PullAllResult> {
  try {
    const res = await fetchWithTimeout(`${url}?action=pullAll`, { method: 'GET' });
    if (!res.ok) return { data: null, message: `HTTP ${res.status}` };
    const json = await res.json();
    const remoteData = json?.data;
    if (
      json?.success &&
      remoteData &&
      typeof remoteData === 'object' &&
      !Array.isArray(remoteData) &&
      Array.isArray(remoteData.users)
    ) {
      return {
        data: {
          users: remoteData.users,
          receipts: Array.isArray(remoteData.receipts) ? remoteData.receipts : [],
          receipt_items: Array.isArray(remoteData.receipt_items)
            ? remoteData.receipt_items
            : Array.isArray(remoteData.items)
              ? remoteData.items
              : [],
          budgets: Array.isArray(remoteData.budgets) ? remoteData.budgets : [],
          invites: Array.isArray(remoteData.invites) ? remoteData.invites : [],
        },
      };
    }
    return { data: null, message: String(json?.message || json?.error || '') };
  } catch (err: any) {
    return {
      data: null,
      error: err,
      message: err?.name === 'AbortError' ? 'Превышен таймаут запроса' : err?.message || 'Ошибка сети',
    };
  }
}

/**
 * Единый lock/deduplication для pullAll.
 * Если запрос уже выполняется — возвращается тот же Promise.
 * При NetworkError делается 1 повтор через 800 мс.
 */
export async function fetchPullAllData(): Promise<PullAllResult> {
  if (pullAllInFlight) return pullAllInFlight;

  const url = getAppsScriptUrl();
  if (!url) {
    return { data: null, message: 'URL Google Apps Script не настроен' };
  }

  const promise = (async (): Promise<PullAllResult> => {
    let attempt = await fetchPullAllOnce(url);
    if (!attempt.data && isNetworkError(attempt.error)) {
      await sleep(800);
      attempt = await fetchPullAllOnce(url);
    }
    return attempt;
  })();

  pullAllInFlight = promise.finally(() => {
    pullAllInFlight = null;
  });
  return pullAllInFlight;
}

/**
 * Строгая загрузка пользователей: ?action=pullAll с fallback на ?table=users.
 * Возвращает реальную ошибку соединения, чтобы экран входа не путал её с «пользователь не найден».
 */
export async function fetchRemoteUsersStrict(): Promise<RemoteUsersFetchResult> {
  const url = getAppsScriptUrl();
  if (!url) {
    return { ok: false, users: [], error: 'URL Google Apps Script не настроен' };
  }

  let pullError = '';
  try {
    const pullResult = await fetchPullAllData();
    if (pullResult.data) {
      return { ok: true, users: pullResult.data.users as RemoteUserRecord[] };
    }
    pullError = pullResult.message || (pullResult.error instanceof Error ? pullResult.error.message : '');
  } catch (err: any) {
    pullError = err?.name === 'AbortError' ? 'Превышен таймаут запроса' : err?.message || 'Ошибка сети';
  }

  try {
    const res = await fetchWithTimeout(`${url}?table=users`, { method: 'GET' });
    if (!res.ok) {
      return { ok: false, users: [], error: pullError || `HTTP ${res.status}` };
    }
    const data = await res.json();
    if (data && data.success && Array.isArray(data.data)) {
      return { ok: true, users: data.data };
    }
    return {
      ok: false,
      users: [],
      error: String(data?.message || data?.error || pullError || 'Некорректный ответ Google Apps Script'),
    };
  } catch (err: any) {
    const reason = err?.name === 'AbortError' ? 'Превышен таймаут запроса' : err?.message || 'Ошибка сети';
    return { ok: false, users: [], error: `Не удалось связаться с Google Apps Script: ${reason}` };
  }
}

/**
 * Fetch all registered users from the Google Sheets backend table
 */
export async function fetchRemoteUsers(): Promise<RemoteUserRecord[]> {
  const result = await fetchRemoteUsersStrict();
  return result.ok ? result.users : [];
}

/**
 * Check if a user with the given email exists in remote Google Sheet or local registry
 */
export async function findUserByEmail(email: string): Promise<RemoteUserRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;

  // 1. Check local registry first
  try {
    const localRegistry = JSON.parse(localStorage.getItem('app-users-registry-db') || '[]');
    const localMatch = localRegistry.find(
      (u: any) =>
        !isDemoRecord(u) &&
        (u.email?.toLowerCase() === cleanEmail || u.personalId?.toLowerCase() === cleanEmail)
    );
    if (localMatch) return localMatch;
  } catch {
    // ignore
  }

  // 2. Check remote Google Sheet only when a backend is configured
  if (!getAppsScriptUrl()) return null;
  const remoteUsers = await fetchRemoteUsers();
  const remoteMatch = remoteUsers.find((u) => {
    const uEmail = (u.Email || u.email || '').toString().toLowerCase().trim();
    return !isDemoRecord(u) && uEmail === cleanEmail;
  });

  return remoteMatch || null;
}

/**
 * Append new user record to Google Sheets table 'users'
 */
export async function appendUserToRemoteSheet(user: {
  id: string;
  personalId: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  email: string;
  familyRole?: string;
  familyName?: string;
  password?: string;
}): Promise<boolean> {
  const url = getAppsScriptUrl();
  if (!url) return false;
  try {
    const roleLabels: Record<string, string> = {
      head: 'Глава семьи',
      spouse: 'Супруг(а)',
      parent: 'Родственник / Родитель',
      child: 'Ребёнок',
    };
    const userData: Record<string, string> = {
      'ID_Пользователя': user.id,
      'Персональный_ID': user.personalId,
      'Фамилия': user.lastName,
      'Имя': user.firstName,
      'Отчество': user.middleName || '',
      'Роль_в_семье': roleLabels[user.familyRole || ''] || user.familyRole || 'Глава семьи',
      'Email': user.email.toLowerCase().trim(),
      'Дата_регистрации': new Date().toISOString(),
    };
    // Пароль передаём только при регистрации/смене, чтобы не затереть его при синхронизации профиля.
    if (user.password) userData['Пароль_хэш'] = user.password;
    const payload = {
      action: 'verifyAndRegister',
      email: user.email.toLowerCase().trim(),
      code: 'VERIFIED_OTP',
      table: 'users',
      data: userData,
      profile: {
        id: user.id,
        personalId: user.personalId,
        firstName: user.firstName,
        lastName: user.lastName,
        middleName: user.middleName || '',
        email: user.email.toLowerCase().trim(),
        password: user.password || '******',
      },
    };

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return false;

    const data = await res.json();
    return Boolean(data && data.success);
  } catch (err) {
    console.warn('appendUserToRemoteSheet error:', err);
    return false;
  }
}

/** Сохраняет статус и секрет TOTP (2FA) в лист users по Email / ID_Пользователя / Персональный_ID. */
export async function updateRemoteUser2FA(input: {
  email?: string;
  userId?: string;
  personalId?: string;
  enabled: boolean;
  secret: string;
}): Promise<{ success: boolean; error?: string }> {
  const url = getAppsScriptUrl();
  if (!url) return { success: false, error: 'BACKEND_NOT_CONFIGURED' };
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'updateUser2FA',
        email: input.email || '',
        userId: input.userId || '',
        personalId: input.personalId || '',
        totpEnabled: Boolean(input.enabled),
        totpSecret: input.secret || '',
      }),
    });
    if (!res.ok) return { success: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    if (data && data.success) return { success: true };
    return { success: false, error: data?.error || 'TOTP_SAVE_FAILED' };
  } catch (err: any) {
    console.warn('updateRemoteUser2FA error:', err);
    return { success: false, error: err?.message || 'NETWORK_ERROR' };
  }
}

/**
 * Delete a user from remote Google Sheet by email
 */
export async function deleteRemoteUser(email: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return false;
  const url = getAppsScriptUrl();
  if (!url) return false;
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'deleteUser', email: cleanEmail }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.success);
  } catch (err) {
    console.warn('deleteRemoteUser error:', err);
    return false;
  }
}

/**
 * Send 6-digit OTP code to email specifically for password recovery
 */
export async function sendPasswordResetOtp(email: string, code: string): Promise<{ success: boolean; error?: string; message?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { success: false, error: 'INVALID_EMAIL' };
  const url = getAppsScriptUrl();
  if (!url) return { success: false, error: 'BACKEND_NOT_CONFIGURED' };
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendPasswordResetCode',
        email: cleanEmail,
        code,
        purpose: 'reset_password',
      }),
    });
    if (!res.ok) return { success: false, error: `HTTP_${res.status}` };
    const data = await res.json();
    if (!data.success && data.error === 'USER_NOT_FOUND') {
      // Fallback: send as standard verification code so older GAS deployments still dispatch
      const fallbackRes = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sendVerificationCode',
          email: cleanEmail,
          code,
          purpose: 'pin_reset',
        }),
      });
      if (!fallbackRes.ok) return { success: false, error: `HTTP_${fallbackRes.status}` };
      return await fallbackRes.json();
    }
    return data;
  } catch (err: any) {
    console.warn('sendPasswordResetOtp error:', err);
    return { success: false, error: err.message || 'NETWORK_ERROR' };
  }
}

/**
 * Send 6-digit OTP code specifically for PIN-code reset
 */
export async function sendPinResetOtp(email: string, code: string): Promise<{ success: boolean; error?: string; message?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { success: false, error: 'INVALID_EMAIL' };
  const url = getAppsScriptUrl();
  if (!url) return { success: false, error: 'BACKEND_NOT_CONFIGURED' };
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendPinResetCode',
        email: cleanEmail,
        code,
        purpose: 'pin_reset',
      }),
    });
    if (!res.ok) return { success: false, error: `HTTP_${res.status}` };
    const data = await res.json();
    if (!data.success) {
      // Fallback to sendVerificationCode
      const fallbackRes = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sendVerificationCode',
          email: cleanEmail,
          code,
          purpose: 'pin_reset',
        }),
      });
      if (!fallbackRes.ok) return { success: false, error: `HTTP_${fallbackRes.status}` };
      return await fallbackRes.json();
    }
    return data;
  } catch (err: any) {
    console.warn('sendPinResetOtp error:', err);
    return { success: false, error: err.message || 'NETWORK_ERROR' };
  }
}

/**
 * Send 6-digit OTP for email registration via Google Apps Script
 */
export async function sendVerificationCodeOtp(email: string, code: string): Promise<{ success: boolean; error?: string; message?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { success: false, error: 'INVALID_EMAIL' };
  const url = getAppsScriptUrl();
  if (!url) return { success: false, error: 'BACKEND_NOT_CONFIGURED' };
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendVerificationCode',
        email: cleanEmail,
        code,
      }),
    });
    if (!res.ok) return { success: false, error: `HTTP_${res.status}` };
    const data = await res.json();
    if (data && data.success === false && data.error === 'USER_ALREADY_EXISTS') {
      return { success: false, error: 'USER_ALREADY_EXISTS' };
    }
    return {
      success: Boolean(data && data.success),
      error: data?.error,
      message: data?.message,
    };
  } catch (err: any) {
    console.warn('sendVerificationCodeOtp error:', err);
    return { success: false, error: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR' };
  }
}

/**
 * Reset user password in remote Google Sheet
 */
export async function resetRemoteUserPassword(email: string, newPassword: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !newPassword) return false;
  const url = getAppsScriptUrl();
  if (!url) return false;
  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'resetPassword',
        email: cleanEmail,
        newPassword,
      }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.success);
  } catch (err) {
    console.warn('resetRemoteUserPassword error:', err);
    return false;
  }
}

