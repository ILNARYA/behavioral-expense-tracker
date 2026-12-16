import { useState, type FC } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  QrCode,
  Server,
  Smartphone,
  Table,
} from 'lucide-react';
import { useFamily } from '../../context/FamilyContext';
import {
  TEMPLATE_SHEET_COPY_URL,
  initializeRemoteDatabase,
  isValidAppsScriptUrl,
  testAppsScriptConnection,
} from '../../config/api';

interface Props {
  onConnected: (familyCode?: string) => void;
}

type WizardTab = 'create' | 'existing';

function readHashParam(rawUrl: string, key: string): string {
  const hashIndex = rawUrl.indexOf('#');
  if (hashIndex === -1) return '';
  const hash = rawUrl.slice(hashIndex);
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) return '';
  return new URLSearchParams(hash.slice(queryIndex + 1)).get(key) || '';
}

function parseIncomingLink(raw: string): { gatewayUrl: string; familyCode: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { gatewayUrl: '', familyCode: '' };
  try {
    const parsed = new URL(trimmed);
    const api =
      parsed.searchParams.get('api') ||
      parsed.searchParams.get('syncUrl') ||
      readHashParam(trimmed, 'api');
    if (api) {
      const family =
        parsed.searchParams.get('family') ||
        parsed.searchParams.get('familyId') ||
        readHashParam(trimmed, 'family');
      return { gatewayUrl: api.trim(), familyCode: family.trim().toUpperCase() };
    }
  } catch {
    // Не URL-ссылка — проверим как обычный адрес шлюза.
  }
  return { gatewayUrl: trimmed, familyCode: '' };
}

export const ConnectDatabaseWizard: FC<Props> = ({ onConnected }) => {
  const { setAppsScriptUrl } = useFamily();
  const [tab, setTab] = useState<WizardTab>('create');
  const [urlInput, setUrlInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const templateReady =
    Boolean(TEMPLATE_SHEET_COPY_URL) && !TEMPLATE_SHEET_COPY_URL.includes('REPLACE_WITH');

  const handleOpenTemplate = () => {
    if (!templateReady) {
      setError('Ссылка на эталонную таблицу-шаблон ещё не добавлена автором. Уточните её у владельца приложения.');
      return;
    }
    setError(null);
    window.open(TEMPLATE_SHEET_COPY_URL, '_blank', 'noopener,noreferrer');
  };

  const handleConnect = async () => {
    setError(null);
    const incoming = parseIncomingLink(urlInput);
    const gatewayUrl = incoming.gatewayUrl;

    if (!gatewayUrl) {
      setError('Вставьте URL веб-приложения Google Apps Script.');
      return;
    }
    if (!isValidAppsScriptUrl(gatewayUrl)) {
      setError('Ссылка должна иметь вид https://script.google.com/macros/s/.../exec');
      return;
    }

    setBusy(true);
    try {
      const ping = await testAppsScriptConnection(gatewayUrl);
      if (!ping.ok) {
        setError(`Не удалось проверить связь: ${ping.message}`);
        return;
      }

      const init = await initializeRemoteDatabase(gatewayUrl);
      if (!init.ok) {
        setError(`Связь есть, но не удалось инициализировать листы: ${init.message}`);
        return;
      }

      setAppsScriptUrl(gatewayUrl);
      if (incoming.familyCode) {
        localStorage.setItem('app-family-code', incoming.familyCode);
      }
      onConnected(incoming.familyCode || undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#161b26] rounded-3xl p-4 border border-purple-200/70 dark:border-purple-500/20 shadow-sm space-y-3 text-left">
      <div className="flex items-start gap-2.5">
        <div className="w-9 h-9 rounded-2xl bg-purple-700 text-white flex items-center justify-center flex-shrink-0 shadow-md">
          <Server size={18} />
        </div>
        <div>
          <h3 className="text-sm font-black text-gray-900 dark:text-white leading-tight">
            Подключение вашей семейной базы (3 шага)
          </h3>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 leading-snug">
            Каждая семья использует собственную Google Таблицу. Данные видны только тем, кому вы отправите семейную ссылку.
          </p>
        </div>
      </div>

      <div className="bg-gray-100 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 border border-gray-200/60 dark:border-gray-800">
        <button
          type="button"
          onClick={() => {
            setTab('create');
            setError(null);
          }}
          className={`flex-1 py-2 px-2 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1 ${
            tab === 'create'
              ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-sm'
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          <Table size={12} />
          <span>Создать свою базу</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('existing');
            setError(null);
          }}
          className={`flex-1 py-2 px-2 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1 ${
            tab === 'existing'
              ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-sm'
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          <QrCode size={12} />
          <span>У меня уже есть семейная ссылка</span>
        </button>
      </div>

      {tab === 'create' && (
        <div className="space-y-2.5">
          {/* Шаг 1 */}
          <div className="rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40 p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">
                1
              </span>
              <h4 className="text-[11px] font-black text-gray-900 dark:text-white">
                Создайте копию Google Таблицы-шаблона
              </h4>
            </div>
            <button
              type="button"
              onClick={handleOpenTemplate}
              className="w-full py-2.5 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 active:scale-98"
            >
              <ExternalLink size={13} />
              <span>Создать копию Google Таблицы-шаблона</span>
            </button>
            <p className="text-[9px] text-gray-500 dark:text-gray-400 mt-1.5 leading-snug">
              В открывшейся таблице уже встроен скрипт базы. Ничего дополнительно вставлять не нужно.
            </p>
          </div>

          {/* Шаг 2 */}
          <div className="rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40 p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">
                2
              </span>
              <h4 className="text-[11px] font-black text-gray-900 dark:text-white">
                Опубликуйте скрипт как Веб-приложение
              </h4>
            </div>
            <div className="rounded-xl bg-white/80 dark:bg-[#121620] border border-purple-100 dark:border-purple-900/50 p-2.5 text-[10px] font-semibold text-gray-700 dark:text-gray-200 leading-relaxed">
              Расширения → Apps Script → Начать развертывание → Веб-приложение → Доступ: Все
            </div>
            <p className="text-[9px] text-gray-500 dark:text-gray-400 mt-1.5 leading-snug">
              После развертывания скопируйте URL, который заканчивается на <span className="font-mono">/exec</span>.
            </p>
            <div className="mt-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-2.5 flex items-start gap-1.5">
              <Smartphone size={13} className="text-amber-600 dark:text-amber-300 flex-shrink-0 mt-0.5" />
              <p className="text-[10px] text-amber-900 dark:text-amber-200 leading-snug font-semibold">
                «Развернуть скрипт удобнее всего с компьютера или в режиме „Настольный веб-сайт“ в Safari, а затем отправить готовую семейную ссылку на оба iPhone».
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'existing' && (
        <div className="rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40 p-3 text-[10px] text-gray-600 dark:text-gray-300 leading-relaxed">
          Вам не нужна камера: вставьте семейную ссылку, которую прислал владелец базы, или URL веб-приложения
          (<span className="font-mono">https://script.google.com/macros/s/.../exec</span>). Параметры{' '}
          <span className="font-mono">api</span> и <span className="font-mono">family</span> определятся автоматически.
        </div>
      )}

      {/* Шаг 3 */}
      <div className="rounded-2xl bg-gray-50/70 dark:bg-[#1a202c]/50 border border-gray-200/70 dark:border-gray-800 p-3">
        <div className="flex items-center gap-2 mb-2">
          <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">
            {tab === 'create' ? '3' : '1'}
          </span>
          <h4 className="text-[11px] font-black text-gray-900 dark:text-white">
            {tab === 'create' ? 'Вставьте полученный URL шлюза' : 'Вставьте семейную ссылку или URL шлюза'}
          </h4>
        </div>
        <label className="block text-[9px] font-bold text-gray-400 mb-1">
          URL веб-приложения Google Apps Script
        </label>
        <input
          type="url"
          value={urlInput}
          onChange={(event) => {
            setUrlInput(event.target.value);
            if (error) setError(null);
          }}
          placeholder="https://script.google.com/macros/s/.../exec"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-full px-3 py-2 text-[11px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#121620] text-gray-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="button"
          onClick={handleConnect}
          disabled={busy || !urlInput.trim()}
          className="w-full mt-2.5 py-2.5 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-[11px] font-black shadow-md transition-all flex items-center justify-center gap-1.5 active:scale-98"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
          <span>{busy ? 'Проверка и инициализация...' : 'Подключить и инициализировать базу'}</span>
          {!busy && <ArrowRight size={13} />}
        </button>
        <p className="text-[9px] text-gray-400 mt-1.5 leading-snug">
          Скрипт проверит соединение и автоматически создаст 7 листов базы. URL сохранится только в этом браузере.
        </p>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[10px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
          <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
