import type { Expense } from '../types/finance';
import type { FamilyMember } from '../types';

/** Проверяет, относится ли чек к выбранному члену семьи (по ID, Персональному ID или имени). */
export function expenseBelongsToMember(
  expense: Expense,
  member?: Pick<FamilyMember, 'id' | 'personalId' | 'name' | 'lastName'> | null,
): boolean {
  if (!member) return true;
  const ids = [member.id, member.personalId]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());
  if (expense.memberId) {
    return ids.includes(expense.memberId.toLowerCase());
  }
  if (expense.memberName) {
    const expenseName = expense.memberName.trim().toLowerCase();
    const memberNames = [member.name, member.lastName, `${member.name || ''} ${member.lastName || ''}`]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase());
    return memberNames.includes(expenseName);
  }
  return false;
}
