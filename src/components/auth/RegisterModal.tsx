import React, { useState } from 'react';
import { UserCheck, X, Check, Copy, Sparkles } from 'lucide-react';
import { useFamily } from '../../context/FamilyContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const RegisterModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { userProfile, updateUserProfile, googleAccount } = useFamily();

  const [lastName, setLastName] = useState(userProfile.lastName || '');
  const [firstName, setFirstName] = useState(userProfile.firstName || '');
  const [middleName, setMiddleName] = useState(userProfile.middleName || '');
  const [copied, setCopied] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCopyId = () => {
    navigator.clipboard?.writeText(userProfile.personalId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile({
      lastName: lastName.trim(),
      firstName: firstName.trim(),
      middleName: middleName.trim(),
      avatar: `${firstName.trim().slice(0, 1)}${lastName.trim().slice(0, 1)}`.toUpperCase(),
    });

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 animate-fade-in select-none">
      <div className="w-full max-w-[390px] bg-white dark:bg-[#161b26] rounded-3xl p-4 border border-purple-500/20 shadow-2xl animate-scale-in text-gray-900 dark:text-white max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400">
              <UserCheck size={18} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">Личный кабинет</h2>
              <p className="text-[10px] text-gray-400">Личные данные и Google ID</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-700 transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Compact Combined Google & Personal ID Bar */}
        <div className="mt-2.5 p-2.5 rounded-2xl bg-gradient-to-r from-purple-50 via-indigo-50/60 to-blue-50 dark:from-purple-950/50 dark:via-indigo-950/30 dark:to-blue-950/40 border border-purple-200/60 dark:border-purple-800/40 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0 pr-1">
            <div className="w-7 h-7 rounded-xl bg-blue-600 text-white font-black text-xs flex items-center justify-center flex-shrink-0 shadow-xs">
              G
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-gray-900 dark:text-white truncate block">
                {googleAccount.email || userProfile.email || 'Google-аккаунт не подключён'}
              </span>
              <span className="text-[9px] text-purple-700 dark:text-purple-300 font-mono font-bold">
                ID: {userProfile.personalId}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyId}
            className="px-2 py-1 rounded-xl bg-white dark:bg-[#161b26] border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-[10px] font-bold flex items-center gap-1 shadow-xs hover:bg-purple-50 transition-all flex-shrink-0"
          >
            {copied ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
            <span>{copied ? 'Скопирован' : 'Копировать'}</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="mt-3 space-y-3">
          <div>
            <label className="text-[10px] font-bold text-gray-400 block mb-1">Фамилия *</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-[#1a202c] font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="Например: Иванов"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold text-gray-400 block mb-1">Имя *</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-[#1a202c] text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-400 block mb-1">Отчество</label>
              <input
                type="text"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                placeholder="Не обязательно"
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-[#1a202c] text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          {/* Submit Actions */}
          <div className="pt-2 flex gap-2">
            <button
              type="submit"
              disabled={savedSuccess}
              className="flex-1 py-3 bg-purple-700 hover:bg-purple-800 text-white rounded-2xl text-xs font-extrabold shadow-lg shadow-purple-500/25 flex items-center justify-center gap-1.5 active:scale-98 transition-all"
            >
              {savedSuccess ? (
                <>
                  <Check size={16} className="text-emerald-400" />
                  <span>Профиль обновлён!</span>
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  <span>Сохранить профиль</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
            >
              Отмена
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RegisterModal;
