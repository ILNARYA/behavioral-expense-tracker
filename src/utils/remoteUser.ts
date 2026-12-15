/** Общие преобразования записей листа users в локальные профили. */
export type FamilyRoleCode = 'head' | 'spouse' | 'parent' | 'child';

export function roleCodeFromValue(value: unknown): FamilyRoleCode {
  const raw = String(value ?? '').trim().toLowerCase();
  if (['head', 'spouse', 'parent', 'child'].includes(raw)) return raw as FamilyRoleCode;
  if (/супруг/.test(raw)) return 'spouse';
  if (/реб[её]н/.test(raw)) return 'child';
  if (/родствен|родител/.test(raw)) return 'parent';
  return 'head';
}

export const ROLE_LABELS: Record<FamilyRoleCode, string> = {
  head: 'Глава семьи',
  spouse: 'Супруг(а)',
  parent: 'Родственник / Родитель',
  child: 'Ребёнок',
};

function normalizeBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return String(value ?? '').trim().toLowerCase() === 'true';
}

export function normalizeRemoteUser(remote: any, fallbackEmail = ''): any {
  const firstName = String(remote?.['Имя'] ?? remote?.firstName ?? '').trim();
  const lastName = String(remote?.['Фамилия'] ?? remote?.lastName ?? '').trim();
  const middleName = String(remote?.['Отчество'] ?? remote?.middleName ?? '').trim();
  return {
    ...remote,
    id: remote?.['ID_Пользователя'] || remote?.id || `user_${Date.now()}`,
    personalId: remote?.['Персональный_ID'] || remote?.personalId || '',
    email: String(remote?.Email ?? remote?.email ?? fallbackEmail).trim().toLowerCase(),
    name: `${firstName} ${lastName}`.trim() || remote?.name || 'Пользователь',
    firstName: firstName || remote?.firstName || 'Пользователь',
    lastName: lastName || remote?.lastName || '',
    middleName: middleName || remote?.middleName || '',
    familyRole: roleCodeFromValue(remote?.['Роль_в_семье'] ?? remote?.familyRole),
    familyName: remote?.['Семья'] || remote?.['Название_семьи'] || remote?.familyName || 'Моя семья',
    password: remote?.['Пароль_хэш'] || remote?.['Пароль'] || remote?.password || '',
    registeredAt: remote?.['Дата_регистрации'] || remote?.registeredAt || '',
    twoFactorEnabled: normalizeBoolean(remote?.['TOTP_Включен'] ?? remote?.twoFactorEnabled),
    totpSecret: String(remote?.['TOTP_Секрет'] ?? remote?.totpSecret ?? '').trim(),
    isDemo: false,
  };
}

export function cacheUserLocally(user: any): void {
  if (!user?.email) return;
  try {
    const existing = JSON.parse(localStorage.getItem('app-users-registry-db') || '[]');
    const list = Array.isArray(existing) ? existing : [];
    const email = String(user.email).toLowerCase();
    const existingMatch = list.find((u: any) => String(u.email || '').toLowerCase() === email);
    const merged = {
      ...(existingMatch || {}),
      ...user,
      id: user.id || existingMatch?.id,
      personalId: user.personalId || existingMatch?.personalId,
      password: user.password || existingMatch?.password || '',
      familyName:
        user.familyName && user.familyName !== 'Моя семья'
          ? user.familyName
          : existingMatch?.familyName || user.familyName,
      registeredAt: user.registeredAt || existingMatch?.registeredAt || '',
    };
    const filtered = list.filter((u: any) => String(u.email || '').toLowerCase() !== email);
    filtered.push(merged);
    localStorage.setItem('app-users-registry-db', JSON.stringify(filtered));
  } catch (err) {
    console.warn('Local user cache error:', err);
  }
}
