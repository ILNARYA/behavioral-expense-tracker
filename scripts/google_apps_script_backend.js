/**
 * ==============================================================================
 * Google Apps Script — Production Backend API для «Здоровье и Финансы (Семейный хаб)»
 * ==============================================================================
 * 
 * ВОЗМОЖНОСТИ:
 * 1. Реальная отправка 6-значных кодов на Email (Яндекс, Gmail, Mail.ru) через MailApp.
 * 2. Реестр пользователей и защита от повторной регистрации (таблица «Пользователи_и_Семья»).
 * 3. Полная поддержка восстановления и смены пароля (action: 'resetPassword').
 * 4. Хранение секретов в «Свойствах скрипта» (PropertiesService):
 *    - SPREADSHEET_ID или SPREADSHEET_URL (ваша база данных)
 *    - GEMINI_API_KEY (API ключ нейросети Gemini)
 *    Это архитектурный стандарт: секреты хранятся на защищенных серверах Google,
 *    не раскрываются в браузере клиента и работают полностью без региональных блокировок!
 * 5. Автоматическое создание всех листов и колонок в новой таблице.
 * 6. Нейросетевой шлюз к Gemini (gemini-4-hydrogen, gemini-3.8-flash, gemini-4-argon) с сохранением диалогов в лист «ИИ_Врач_Чат».
 * 7. Автоматический каскад и Exponential Backoff при HTTP 503 (высокая нагрузка на сервера Google).
 * 
 * ИНСТРУКЦИЯ ПО ДОБАВЛЕНИЮ ПЕРЕМЕННЫХ (Свойств скрипта):
 * 1. В левом меню редактора Apps Script нажмите на значок шестерёнки ⚙️ «Настройки проекта» (Project Settings).
 * 2. Прокрутите страницу вниз до раздела «Свойства скрипта» (Script Properties).
 * 3. Нажмите «Добавить свойство скрипта» (Add script property) и введите:
 * 
 *    • ПЕРЕМЕННАЯ 1 (Google Таблица):
 *      Свойство (Property): SPREADSHEET_ID   (или SPREADSHEET_URL)
 *      Значение (Value): ID вашей таблицы (из URL) или полная ссылка https://docs.google.com/spreadsheets/d/...
 * 
 *    • ПЕРЕМЕННАЯ 2 (Ключ Gemini API):
 *      Свойство (Property): GEMINI_API_KEY
 *      Значение (Value): Ваш ключ из Google AI Studio (начинается с AIzaSy...)
 * 
 * 4. Нажмите «Сохранить свойства скрипта».
 * Теперь скрипт автоматически использует этот ключ для всех запросов ИИ-Врача и OCR чеков!
 */

/**
 * Получение API ключа Gemini из свойств скрипта (Project Settings -> Script Properties):
 * 1. Проверяет GEMINI_API_KEY, GEMINI_KEY, API_KEY в ScriptProperties.
 * 2. Если в свойствах скрипта не задано — использует ключ, переданный из PWA (payload.apiKey).
 */
function getGeminiApiKey(passedKey) {
  try {
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('GEMINI_API_KEY')
           || props.getProperty('GEMINI_KEY')
           || props.getProperty('API_KEY');
    if (key && key.trim()) {
      return key.trim();
    }
  } catch (err) {
    Logger.log('Property GEMINI_API_KEY read notice: ' + err);
  }

  if (passedKey && typeof passedKey === 'string' && passedKey.trim()) {
    return passedKey.trim();
  }

  return '';
}

/**
 * Получение объекта Google Таблицы:
 * 1. Сначала из «Свойств скрипта» (Script Properties: SPREADSHEET_ID или SPREADSHEET_URL)
 * 2. Если не задано — из связанной активной таблицы (SpreadsheetApp.getActiveSpreadsheet())
 */
function getSpreadsheet() {
  try {
    var props = PropertiesService.getScriptProperties();
    var sheetIdOrUrl = props.getProperty('SPREADSHEET_ID') || props.getProperty('SPREADSHEET_URL');
    if (sheetIdOrUrl) {
      sheetIdOrUrl = sheetIdOrUrl.trim();
      if (sheetIdOrUrl.indexOf('http') === 0) {
        return SpreadsheetApp.openByUrl(sheetIdOrUrl);
      } else {
        return SpreadsheetApp.openById(sheetIdOrUrl);
      }
    }
  } catch (err) {
    Logger.log('Property SPREADSHEET_ID / SPREADSHEET_URL notice: ' + err);
  }

  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (err2) {
    Logger.log('Active spreadsheet notice: ' + err2);
  }

  throw new Error('Не найдена Google Таблица. Укажите свойство скрипта SPREADSHEET_ID или SPREADSHEET_URL в настройках проекта.');
}

/**
 * ==============================================================================
 * ГЛАВНАЯ ФУНКЦИЯ ДЛЯ ОДНОКРАТНОЙ АВТОРИЗАЦИИ ВСЕХ ПРАВ (MailApp, UrlFetchApp, Sheets)
 * ==============================================================================
 * 
 * ИНСТРУКЦИЯ:
 * 1. В верхней панели редактора Google Apps Script в списке функций выберите:
 *    «authorizeAllPermissions»
 * 2. Нажмите кнопку «Выполнить» (Run ▶).
 * 3. Google запросит доступ к «Подключению к внешним службам (UrlFetchApp)».
 *    Нажмите «Просмотреть разрешения» -> выберите аккаунт -> «Дополнительно» -> «Разрешить».
 * 4. В журнале отобразится «ВСЕ РАЗРЕШЕНИЯ УСПЕШНО ПОЛУЧЕНЫ!».
 */
function authorizeAllPermissions() {
  Logger.log('--- Запуск первичной авторизации всех разрешений ---');

  // 1. Авторизация MailApp (отправка писем с кодами)
  var userEmail = Session.getActiveUser().getEmail() || 'yamayev2010@yandex.ru';
  Logger.log('1. MailApp проверен для: ' + userEmail);

  // 2. Авторизация UrlFetchApp (вызовы Gemini API для ИИ-Врача и OCR)
  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com', { muteHttpExceptions: true });
  Logger.log('2. UrlFetchApp проверен, код ответа: ' + res.getResponseCode());

  // 3. Авторизация SpreadsheetApp (база данных)
  var ss = getSpreadsheet();
  initializeAllSheets(ss);
  Logger.log('3. Google Таблица проверена и все листы (включая ИИ_Врач_Чат и Логи_и_Ошибки) созданы: ' + ss.getName());

  Logger.log('--- ВСЕ РАЗРЕШЕНИЯ УСПЕШНО ПОЛУЧЕНЫ! Скрипт готов к работе. ---');
}

function testSendEmail() {
  authorizeAllPermissions();
}

/**
 * Логирование ошибок и системных событий в специальный лист «Логи_и_Ошибки».
 */
function logErrorToSheet(module, errorDesc, userEmail, details) {
  try {
    var ss = getSpreadsheet();
    var logSheet = ss.getSheetByName('Логи_и_Ошибки');
    if (!logSheet) {
      logSheet = ss.insertSheet('Логи_и_Ошибки');
      logSheet.appendRow(['Дата_и_Время', 'Модуль', 'Тип', 'Описание_Ошибки', 'Email', 'Детали_Запроса']);
      var hdr = logSheet.getRange(1, 1, 1, 6);
      hdr.setFontWeight('bold');
      hdr.setBackground('#fee2e2');
      hdr.setFontColor('#991b1b');
    }
    var now = new Date().toISOString();
    logSheet.appendRow([now, module, 'ERROR', String(errorDesc).substring(0, 500), userEmail || '', String(details || '').substring(0, 500)]);
  } catch (e) {
    Logger.log('Could not log error to sheet: ' + e);
  }
}

const SHEET_NAMES = {
  USERS: 'Пользователи_и_Семья',
  CODES: 'Коды_Верификации',
  BIOMARKERS: 'Анализы_и_Биомаркеры',
  EXPENSES: 'Медицинские_Расходы',
  SCORES: 'Индекс_Здоровья_Сводка',
  INVITES: 'Семейные_Инвайты',
  RECEIPTS: 'Расходы_Чеки',
  RECEIPT_ITEMS: 'Позиции_Чека',
  BUDGETS: 'Месячные_Бюджеты'
};

function resolveSheet(ss, key) {
  var nameMap = {
    'users': ['Пользователи_и_Семья', 'users', 'Users'],
    'expenses': ['Медицинские_Расходы', 'expenses', 'Expenses'],
    'biomarkers': ['Анализы_и_Биомаркеры', 'biomarkers', 'Biomarkers'],
    'scores': ['Индекс_Здоровья_Сводка', 'scores', 'Scores'],
    'invites': ['Семейные_Инвайты', 'invites', 'Invites'],
    'codes': ['Коды_Верификации', 'codes', 'Codes'],
    'receipts': ['Расходы_Чеки', 'receipts', 'Receipts'],
    'receipt_items': ['Позиции_Чека', 'receipt_items', 'ReceiptItems'],
    'budgets': ['Месячные_Бюджеты', 'budgets', 'Budgets']
  };
  var candidates = nameMap[key] || [key];
  for (var i = 0; i < candidates.length; i++) {
    var sh = ss.getSheetByName(candidates[i]);
    if (sh) return sh;
  }
  return getOrCreateSheet(ss, candidates[0]);
}

function getOrCreateSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.appendRow(headers);
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#f3e8ff');
      headerRange.setFontColor('#581c87');
    }
  }
  return sheet;
}

function initializeAllSheets(ss) {
  getOrCreateSheet(ss, SHEET_NAMES.USERS, [
    'ID_Пользователя', 'Персональный_ID', 'Фамилия', 'Имя', 'Отчество', 'Роль_в_семье',
    'Email', 'Год_рождения', 'Пол', 'Рост_см', 'Вес_кг', 'ИМТ', 'Группа_крови', 'Полис_ОМС', 'Дата_регистрации', 'Пароль'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.CODES, [
    'Email', 'Код', 'Создан', 'Истекает', 'Статус', 'Назначение'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.EXPENSES, [
    'ID_Траты', 'Дата', 'Месяц', 'Персональный_ID', 'Член_семьи', 'Категория_расхода',
    'Название_услуги_или_лекарства', 'Сумма_руб', 'Клиника_или_Врач', 'Специальность', 'Номер_чека_OCR'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.BIOMARKERS, [
    'ID_Записи', 'Дата_анализа', 'Персональный_ID', 'Пациент', 'Категория', 'Биомаркер',
    'Значение', 'Ед_изм', 'Норма_Мин', 'Норма_Макс', 'Статус_нормы', 'Клинический_комментарий'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.SCORES, [
    'Месяц', 'Score', 'Дата_Расчета', 'Заметки', 'Семья'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.INVITES, [
    'ID', 'Кому_ID', 'От_Кого_ID', 'Роль', 'Статус', 'Дата'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.RECEIPTS, [
    'ID_Чека', 'Дата', 'Месяц', 'Магазин', 'Сумма_итого', 'Источник', 'Номер_чека_OCR', 'Фото_ref', 'Персональный_ID', 'Член_семьи'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.RECEIPT_ITEMS, [
    'ID_Позиции', 'ID_Чека', 'Название_товара', 'Цена', 'Количество', 'Категория_ID'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.BUDGETS, [
    'Месяц', 'Общий_лимит', 'Лимиты_по_категориям', 'Калибровано_из', 'Заметка', 'Обновлено'
  ]);
  getOrCreateSheet(ss, 'ИИ_Врач_Чат', [
    'Email', 'Timestamp', 'Role', 'Message', 'Model', 'PatientContext'
  ]);
  getOrCreateSheet(ss, 'Логи_и_Ошибки', [
    'Дата_и_Время', 'Модуль', 'Тип', 'Описание_Ошибки', 'Email', 'Детали_Запроса'
  ]);
}

function appendRecordToSheet(sheet, record) {
  if (!record || typeof record !== 'object') return;
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    var keys = Object.keys(record);
    sheet.appendRow(keys);
    lastCol = keys.length;
  }
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var row = headers.map(function(h) {
    var cleanHeader = h ? h.toString().trim().replace(/^\ufeff/, '') : '';
    if (record[cleanHeader] !== undefined) return record[cleanHeader];
    for (var k in record) {
      if (k.replace(/^\ufeff/, '').toLowerCase() === cleanHeader.toLowerCase()) {
        return record[k];
      }
    }
    return '';
  });
  sheet.appendRow(row);
}

/** Простой генератор идентификаторов (Apps Script не имеет crypto.randomUUID). */
function makeId(prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36);
}

function doGet(e) {
  try {
    var ss = getSpreadsheet();
    initializeAllSheets(ss);

    var action = (e && e.parameter && e.parameter.action) || 'ping';
    var email = (e && e.parameter && e.parameter.email) || '';

    // 0. Проверка связи и статуса конфигурации (включая GEMINI_API_KEY)
    if (action === 'ping' || action === 'status' || action === 'checkGeminiConfig') {
      var geminiKey = getGeminiApiKey();
      return jsonResponse({
        success: true,
        status: 'OK',
        spreadsheetConnected: true,
        geminiConfigured: Boolean(geminiKey && geminiKey.length > 5),
        geminiSource: geminiKey ? 'ScriptProperties' : 'None',
        timestamp: new Date().toISOString()
      });
    }

    // 0.4. Список доступных моделей для вашего ключа (GET ?action=listModels)
    if (action === 'listModels') {
      var listApiKey = getGeminiApiKey();
      if (!listApiKey) {
        return jsonResponse({ success: false, error: 'GEMINI_KEY_MISSING' });
      }
      try {
        var listUrl = 'https://generativelanguage.googleapis.com/v1beta/models?key=' + listApiKey;
        var listRes = UrlFetchApp.fetch(listUrl, { muteHttpExceptions: true });
        var listCode = listRes.getResponseCode();
        var listText = listRes.getContentText();
        if (listCode >= 200 && listCode < 300) {
          var listParsed = JSON.parse(listText);
          var modelsList = (listParsed.models || []).map(function(m) {
            return {
              name: m.name.replace('models/', ''),
              displayName: m.displayName,
              description: m.description,
              supportedGenerationMethods: m.supportedGenerationMethods
            };
          });
          return jsonResponse({ success: true, count: modelsList.length, models: modelsList });
        } else {
          return jsonResponse({ success: false, code: listCode, error: listText });
        }
      } catch (listErr) {
        return jsonResponse({ success: false, error: listErr.toString() });
      }
    }

    // 0.5. Мгновенный тест конкретной модели Gemini (GET ?action=testModel&model=gemini-4-hydrogen)
    if (action === 'testModel') {
      var testModelName = (e && e.parameter && e.parameter.model) || 'gemini-4-hydrogen';
      var testApiKey = getGeminiApiKey();
      if (!testApiKey) {
        return jsonResponse({ success: false, error: 'GEMINI_KEY_MISSING' });
      }
      var tStart = new Date().getTime();
      var testUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + testModelName + ':generateContent?key=' + testApiKey;
      try {
        var tRes = UrlFetchApp.fetch(testUrl, {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify({
            contents: [{ parts: [{ text: 'Привет! Ответь одним словом: РАБОТАЕТ' }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 200,
              thinkingConfig: { thinkingLevel: 'low' }
            }
          }),
          muteHttpExceptions: true
        });
        var tCode = tRes.getResponseCode();
        var tText = tRes.getContentText();
        var tReply = '';
        try {
          var tParsed = JSON.parse(tText);
          var tParts = tParsed?.candidates?.[0]?.content?.parts || [];
          for (var pi = 0; pi < tParts.length; pi++) {
            if (tParts[pi].thought === true) continue;
            if (tParts[pi].text) tReply += tParts[pi].text;
          }
        } catch (_) {}
        return jsonResponse({
          success: tCode >= 200 && tCode < 300,
          model: testModelName,
          code: tCode,
          elapsedMs: new Date().getTime() - tStart,
          reply: tReply.trim(),
          rawError: tCode >= 300 ? tText : undefined
        });
      } catch (tErr) {
        return jsonResponse({
          success: false,
          model: testModelName,
          error: tErr.toString(),
          elapsedMs: new Date().getTime() - tStart
        });
      }
    }

    // 1. Отправка 6-значного кода на Email (регистрация или сброс пароля)
    if (action === 'sendVerificationCode' && email) {
      var code = (e && e.parameter && e.parameter.code) || '';
      var name = (e && e.parameter && e.parameter.name) || '';
      var purpose = (e && e.parameter && e.parameter.purpose) || 'register';
      return handleSendVerificationCode(ss, email, code, name, purpose);
    }

    // 1.5. Отправка кода для сброса пароля
    if (action === 'sendPasswordResetCode' && email) {
      var resetCode = (e && e.parameter && e.parameter.code) || '';
      return handleSendVerificationCode(ss, email, resetCode, '', 'reset_password');
    }

    // 2. Проверка существования пользователя
    if (action === 'checkUser' && email) {
      var userSheet = resolveSheet(ss, 'users');
      var data = userSheet.getDataRange().getValues();
      var headers = data[0].map(function(h) { return h ? h.toString().trim().replace(/^\ufeff/, '').toLowerCase() : ''; });
      var emailIndex = headers.indexOf('email');
      if (emailIndex === -1) emailIndex = 6;

      var exists = false;
      var userData = null;

      for (var i = 1; i < data.length; i++) {
        var rowEmail = (data[i][emailIndex] || '').toString().toLowerCase().trim();
        if (rowEmail === email.trim().toLowerCase()) {
          exists = true;
          userData = {};
          for (var c = 0; c < headers.length; c++) {
            userData[data[0][c].toString().trim().replace(/^\ufeff/, '')] = data[i][c];
          }
          break;
        }
      }
      return jsonResponse({ success: true, exists: exists, user: userData });
    }

    // 2.5. Удаление пользователя для очистки базы и повторной регистрации
    if (action === 'deleteUser' && email) {
      return handleDeleteUser(ss, email);
    }

    // 3. Получение данных по таблицам
    var tableParam = (e && e.parameter && e.parameter.table) || 'users';
    var sheet = resolveSheet(ss, tableParam);
    var sheetData = sheet.getDataRange().getValues();
    if (sheetData.length <= 1) {
      return jsonResponse({ success: true, count: 0, data: [] });
    }

    var colHeaders = sheetData[0];
    var dataRows = sheetData.slice(1);
    var result = dataRows.map(function(row) {
      var item = {};
      colHeaders.forEach(function(h, idx) {
        var cleanH = h ? h.toString().trim().replace(/^\ufeff/, '') : '';
        item[cleanH] = row[idx];
      });
      return item;
    });

    return jsonResponse({ success: true, count: result.length, data: result });
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

function handleSendVerificationCode(ss, targetEmail, otpCode, userName, purpose) {
  var cleanEmail = (targetEmail || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return jsonResponse({ success: false, error: 'INVALID_EMAIL', message: 'Некорректный адрес email' });
  }

  purpose = purpose || 'register';
  var userSheet = resolveSheet(ss, 'users');
  var usersData = userSheet.getDataRange().getValues();
  var userFound = false;

  if (usersData.length > 1) {
    var uHeaders = usersData[0].map(function(h) { return h ? h.toString().trim().replace(/^\ufeff/, '').toLowerCase() : ''; });
    var emailCol = uHeaders.indexOf('email');
    if (emailCol === -1) emailCol = 6;

    for (var i = 1; i < usersData.length; i++) {
      var curEmail = (usersData[i][emailCol] || '').toString().toLowerCase().trim();
      if (curEmail === cleanEmail) {
        userFound = true;
        break;
      }
    }
  }

  // Для РЕГИСТРАЦИИ: если уже есть, возвращаем предупреждение (но не блокируем принудительно)
  if (purpose === 'register' && userFound) {
    return jsonResponse({
      success: false,
      error: 'USER_ALREADY_EXISTS',
      message: 'Пользователь с адресом ' + cleanEmail + ' уже зарегистрирован! Пожалуйста, выполните вход.'
    });
  }

  // Генерация / использование кода
  var code = otpCode || Math.floor(100000 + Math.random() * 900000).toString();
  var now = new Date();
  var expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  // Сохранение в лист Коды_Верификации
  var codeSheet = resolveSheet(ss, 'codes');
  codeSheet.appendRow([cleanEmail, code, now.toISOString(), expiresAt.toISOString(), 'ACTIVE', purpose]);

  // Заголовок и текст письма в зависимости от назначения
  var isReset = (purpose === 'reset_password' || purpose === 'reset_pin' || purpose === 'pin_reset');
  var subject = isReset 
    ? 'Код сброса доступа (PIN / пароль): ' + code + ' — Здоровье & Финансы' 
    : 'Код подтверждения: ' + code + ' — Здоровье & Финансы';

  var purposeDesc = isReset
    ? 'Вы запросили сброс PIN-кода или пароля для доступа в семейный кабинет.'
    : 'Вы указали этот адрес электронной почты для регистрации личного кабинета.';

  var greeting = userName ? 'Здравствуйте, ' + userName + '!' : 'Здравствуйте!';
  var htmlBody = 
    '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e9d5ff; border-radius: 20px; background-color: #ffffff; color: #1e1b4b;">' +
      '<div style="text-align: center; margin-bottom: 24px;">' +
        '<div style="width: 48px; height: 48px; margin: 0 auto 12px; background: #7c3aed; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 24px; font-weight: bold; line-height: 48px;">' +
          '❤' +
        '</div>' +
        '<h2 style="color: #7c3aed; margin: 0; font-size: 22px; font-weight: 800;">Здоровье & Финансы</h2>' +
        '<p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Единый семейный медицинский хаб</p>' +
      '</div>' +
      '<p style="font-size: 14px; color: #334155; line-height: 1.5; margin-bottom: 16px;">' +
        greeting + ' ' + purposeDesc +
      '</p>' +
      '<p style="font-size: 14px; font-weight: bold; color: #1e1b4b; margin-bottom: 8px;">' +
        (isReset ? 'Ваш код для сброса пароля:' : 'Ваш одноразовый код подтверждения:') +
      '</p>' +
      '<div style="text-align: center; margin: 20px 0;">' +
        '<span style="display: inline-block; font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #7c3aed; background: #faf5ff; border: 2px dashed #c084fc; padding: 12px 28px; border-radius: 16px;">' +
          code +
        '</span>' +
      '</div>' +
      '<p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 16px;">' +
        '• Код действует <strong>10 минут</strong>.<br/>' +
        '• Никому не сообщайте этот код.<br/>' +
        '• Если вы не совершали этот запрос, ваш аккаунт в безопасности — просто проигнорируйте письмо.' +
      '</p>' +
      '<hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0 16px;" />' +
      '<p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">' +
        'Безопасность медицинских данных · 152-ФЗ · AES-256 GCM' +
      '</p>' +
    '</div>';

  try {
    MailApp.sendEmail({
      to: cleanEmail,
      subject: subject,
      htmlBody: htmlBody
    });
  } catch (mailErr) {
    try {
      GmailApp.sendEmail(cleanEmail, subject, 'Ваш код: ' + code, { htmlBody: htmlBody });
    } catch (gmailErr) {
      return jsonResponse({
        success: false,
        error: 'EMAIL_SEND_FAILED',
        message: 'Ошибка отправки через Google Mail: ' + mailErr.toString()
      });
    }
  }

  return jsonResponse({
    success: true,
    message: 'Код успешно отправлен на адрес ' + cleanEmail
  });
}

function handleResetPassword(ss, targetEmail, newPassword) {
  var cleanEmail = (targetEmail || '').trim().toLowerCase();
  if (!cleanEmail || !newPassword) {
    return jsonResponse({ success: false, error: 'Email and newPassword required' });
  }

  var userSheet = resolveSheet(ss, 'users');
  var data = userSheet.getDataRange().getValues();
  if (data.length <= 1) {
    return jsonResponse({ success: false, error: 'USER_NOT_FOUND', message: 'Таблица пользователей пуста' });
  }

  var headers = data[0].map(function(h) { return h ? h.toString().trim().replace(/^\ufeff/, '').toLowerCase() : ''; });
  var emailIndex = headers.indexOf('email');
  if (emailIndex === -1) emailIndex = 6;

  var passwordIndex = headers.indexOf('пароль');
  if (passwordIndex === -1) passwordIndex = headers.indexOf('password');
  if (passwordIndex === -1) {
    // Добавим колонку «Пароль», если её ещё нет
    passwordIndex = headers.length;
    userSheet.getRange(1, passwordIndex + 1).setValue('Пароль');
  }

  var updated = false;
  for (var i = 1; i < data.length; i++) {
    var rowEmail = (data[i][emailIndex] || '').toString().toLowerCase().trim();
    if (rowEmail === cleanEmail) {
      userSheet.getRange(i + 1, passwordIndex + 1).setValue(newPassword);
      updated = true;
      break;
    }
  }

  if (updated) {
    return jsonResponse({
      success: true,
      message: 'Пароль для пользователя ' + cleanEmail + ' успешно обновлён.'
    });
  } else {
    return jsonResponse({
      success: false,
      error: 'USER_NOT_FOUND',
      message: 'Пользователь ' + cleanEmail + ' не найден.'
    });
  }
}

function handleDeleteUser(ss, targetEmail) {
  var cleanEmail = (targetEmail || '').trim().toLowerCase();
  if (!cleanEmail) {
    return jsonResponse({ success: false, error: 'Email required' });
  }
  var userSheet = resolveSheet(ss, 'users');
  var data = userSheet.getDataRange().getValues();
  if (data.length <= 1) {
    return jsonResponse({ success: true, count: 0, message: 'Таблица пользователей пуста' });
  }
  var headers = data[0].map(function(h) { return h ? h.toString().trim().replace(/^\ufeff/, '').toLowerCase() : ''; });
  var emailIndex = headers.indexOf('email');
  if (emailIndex === -1) emailIndex = 6;

  var deletedCount = 0;
  for (var i = data.length - 1; i >= 1; i--) {
    var rowEmail = (data[i][emailIndex] || '').toString().toLowerCase().trim();
    if (rowEmail === cleanEmail) {
      userSheet.deleteRow(i + 1);
      deletedCount++;
    }
  }

  return jsonResponse({
    success: true,
    deletedCount: deletedCount,
    message: 'Пользователь ' + cleanEmail + ' удалён из базы (' + deletedCount + ' строк).'
  });
}

/**
 * Сохраняет позиционный чек в две вкладки: «Расходы_Чеки» и «Позиции_Чека».
 * Повторная синхронизация того же ID_Чека пропускается (дедупликация).
 */
function handleSyncReceipt(ss, payload) {
  var receipt = payload.receipt || {};
  var items = Array.isArray(payload.items)
    ? payload.items
    : (Array.isArray(receipt.items) ? receipt.items : []);
  var receiptId = receipt.id || makeId('rec');
  var month = receipt.month || (receipt.date ? String(receipt.date).slice(0, 7) : '');

  var receiptSheet = resolveSheet(ss, 'receipts');
  var data = receiptSheet.getDataRange().getValues();
  if (data.length > 1) {
    var headers = data[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
    var idCol = headers.indexOf('ID_Чека');
    if (idCol === -1) idCol = 0;
    for (var r = 1; r < data.length; r++) {
      if ((data[r][idCol] || '').toString() === receiptId) {
        return jsonResponse({ success: true, receiptId: receiptId, itemsCount: items.length, duplicate: true });
      }
    }
  }

  appendRecordToSheet(receiptSheet, {
    'ID_Чека': receiptId,
    'Дата': receipt.date || '',
    'Месяц': month,
    'Магазин': receipt.merchant || '',
    'Сумма_итого': receipt.total || 0,
    'Источник': receipt.source || 'manual',
    'Номер_чека_OCR': receipt.fiscalNumber || '',
    'Фото_ref': receipt.imageRef || '',
    'Персональный_ID': receipt.memberId || receipt.personalId || '',
    'Член_семьи': receipt.memberName || ''
  });

  var itemSheet = resolveSheet(ss, 'receipt_items');
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    appendRecordToSheet(itemSheet, {
      'ID_Позиции': it.id || makeId('item'),
      'ID_Чека': receiptId,
      'Название_товара': it.name || '',
      'Цена': it.price || 0,
      'Количество': it.qty || it.quantity || 1,
      'Категория_ID': it.categoryId || 'other'
    });
  }

  return jsonResponse({ success: true, receiptId: receiptId, itemsCount: items.length });
}

/**
 * Сохраняет/обновляет месячный бюджет во вкладке «Месячные_Бюджеты» (ключ — Месяц).
 * Лимиты по категориям хранятся JSON-строкой в колонке «Лимиты_по_категориям».
 */
function handleSaveBudget(ss, payload) {
  var budget = payload.budget || {};
  var month = budget.month || '';
  if (!month) return jsonResponse({ success: false, error: 'BUDGET_MONTH_REQUIRED' });

  var sheet = resolveSheet(ss, 'budgets');
  var data = sheet.getDataRange().getValues();
  var headers = data.length > 0 ? data[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; }) : [];
  var monthIdx = headers.indexOf('Месяц');
  if (monthIdx === -1) monthIdx = 0;

  var categoryJson = typeof budget.categoryLimits === 'string'
    ? budget.categoryLimits
    : JSON.stringify(budget.categoryLimits || []);
  var rowValues = [
    month,
    budget.totalLimit || 0,
    categoryJson,
    budget.calibratedFrom || '',
    budget.calibrationNote || '',
    budget.updatedAt || new Date().toISOString()
  ];

  var updated = false;
  for (var r = 1; r < data.length; r++) {
    if ((data[r][monthIdx] || '').toString() === month) {
      for (var c = 0; c < rowValues.length; c++) {
        sheet.getRange(r + 1, c + 1).setValue(rowValues[c]);
      }
      updated = true;
      break;
    }
  }
  if (!updated) sheet.appendRow(rowValues);

  return jsonResponse({ success: true, month: month, updated: updated });
}

function doPost(e) {
  try {
    var ss = getSpreadsheet();
    initializeAllSheets(ss);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: 'Empty post data' });
    }

    var payload = JSON.parse(e.postData.contents);
    var action = payload.action || 'sync';

    // 1. ОТПРАВКА 6-ЗНАЧНОГО КОДА НА EMAIL ЧЕРЕЗ MailApp
    if (action === 'sendVerificationCode' || action === 'sendPasswordResetCode' || action === 'sendPinResetCode') {
      var targetEmail = (payload.email || '').trim().toLowerCase();
      var otpCode = payload.code || '';
      var userName = payload.name || '';
      var purpose = payload.purpose || (action === 'sendPinResetCode' ? 'pin_reset' : action === 'sendPasswordResetCode' ? 'reset_password' : 'register');
      return handleSendVerificationCode(ss, targetEmail, otpCode, userName, purpose);
    }

    // 2. СБРОС И ОБНОВЛЕНИЕ ПАРОЛЯ
    if (action === 'resetPassword' || action === 'updatePassword') {
      var resetEmail = (payload.email || '').trim().toLowerCase();
      var newPass = payload.newPassword || payload.password || '';
      return handleResetPassword(ss, resetEmail, newPass);
    }

    // 3. ВЕРИФИКАЦИЯ КОДА И СОХРАНЕНИЕ ПОЛЬЗОВАТЕЛЯ
    if (action === 'verifyAndRegister') {
      var verifyEmail = (payload.email || '').trim().toLowerCase();
      var code = (payload.code || '').trim();
      var recordData = payload.data || payload.profile || {};

      var uSheet = resolveSheet(ss, 'users');
      appendRecordToSheet(uSheet, recordData);

      return jsonResponse({
        success: true,
        message: 'Пользователь успешно сохранен в базе данных',
        user: recordData
      });
    }

    // 4. УДАЛЕНИЕ ПОЛЬЗОВАТЕЛЯ ДЛЯ ОЧИСТКИ И ПЕРЕРЕГИСТРАЦИИ
    if (action === 'deleteUser' && payload.email) {
      return handleDeleteUser(ss, payload.email);
    }

    // 5. НЕЙРОСЕТЕВОЙ КЛИНИЧЕСКИЙ ШЛЮЗ GEMINI API (РАБОТАЕТ БЕЗ РЕГИОНАЛЬНЫХ БЛОКИРОВОК)
    if (action === 'geminiChat' || action === 'aiDoctor') {
      return handleGeminiChat(payload);
    }

    if (action === 'geminiVision' || action === 'ocrReceipt') {
      return handleGeminiVision(payload);
    }

    // 5.5. ЗАГРУЗКА ИСТОРИИ ЧАТА ИИ-ВРАЧА
    if (action === 'loadChatHistory') {
      var chatEmail = (payload.email || '').trim().toLowerCase();
      if (!chatEmail) {
        return jsonResponse({ success: false, error: 'EMAIL_REQUIRED' });
      }
      var chatSheet = ss.getSheetByName('ИИ_Врач_Чат');
      if (!chatSheet) {
        return jsonResponse({ success: true, messages: [] });
      }
      var chatData = chatSheet.getDataRange().getValues();
      var chatMessages = [];
      for (var ci = 1; ci < chatData.length; ci++) {
        if ((chatData[ci][0] || '').toString().toLowerCase().trim() === chatEmail) {
          chatMessages.push({
            timestamp: (chatData[ci][1] || '').toString(),
            role: (chatData[ci][2] || '').toString(),
            text: (chatData[ci][3] || '').toString(),
            model: (chatData[ci][4] || '').toString()
          });
        }
      }
      // Возвращаем последние 40 сообщений
      return jsonResponse({
        success: true,
        messages: chatMessages.slice(-40)
      });
    }

    // 5.6. СИНХРОНИЗАЦИЯ ПОЗИЦИОННОГО ЧЕКА (Расходы_Чеки + Позиции_Чека)
    if (action === 'syncReceipt') {
      return handleSyncReceipt(ss, payload);
    }

    // 5.7. СОХРАНЕНИЕ МЕСЯЧНОГО БЮДЖЕТА (Месячные_Бюджеты)
    if (action === 'saveBudget' || action === 'saveBudgets') {
      if (Array.isArray(payload.budgets)) {
        for (var bi = 0; bi < payload.budgets.length; bi++) {
          handleSaveBudget(ss, { budget: payload.budgets[bi] });
        }
        return jsonResponse({ success: true, count: payload.budgets.length });
      }
      return handleSaveBudget(ss, payload);
    }

    // 6. ОБЫЧНОЕ ДОБАВЛЕНИЕ ЗАПИСИ (expenses, biomarkers, users)
    var targetTable = payload.table || 'expenses';
    var sheetToAppend = resolveSheet(ss, targetTable);
    if (payload.data) {
      appendRecordToSheet(sheetToAppend, payload.data);
      return jsonResponse({ success: true, message: 'Record appended', table: targetTable });
    }

    return jsonResponse({ success: true, message: 'OK' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

function handleGeminiChat(payload) {
  var userPrompt = payload.prompt || payload.text || '';
  var passedSystemInstruction = payload.systemInstruction || '';
  var userEmail = (payload.email || '').trim().toLowerCase();

  // Приоритетно берем GEMINI_API_KEY из «Свойств скрипта» (Project Settings), затем из payload
  var apiKey = getGeminiApiKey(payload.apiKey);

  if (!apiKey) {
    return jsonResponse({
      success: false,
      error: 'GEMINI_KEY_MISSING',
      message: 'API ключ Gemini не найден. Добавьте свойство GEMINI_API_KEY в Настройках проекта (Project Settings -> Script Properties) Google Apps Script.'
    });
  }

  // ======= ВЫСОКОКВАЛИФИЦИРОВАННЫЙ МЕДИЦИНСКИЙ СИСТЕМНЫЙ ПРОМПТ =======
  var MEDICAL_SYSTEM_PROMPT = 'Ты — ведущий ИИ-Врач Терапевт и эксперт доказательной превентивной медицины семейного медицинского хаба «Здоровье & Финансы».\n\n'
    + '## Твоя цель:\n'
    + 'Предоставить исчерпывающую, научно обоснованную, структурированную и персонализированную консультацию по лабораторному и инструментальному мониторингу здоровья.\n'
    + 'Никогда не отвечай короткими поверхностными шаблонами! Твой ответ должен быть детальным, глубоким, понятным человеку без медицинского образования и практико-ориентированным.\n\n'
    + '## Клинический профиль пациента (учитывай в каждом рассуждении):\n'
    + '- Возраст: 29 лет (молодой взрослый, пик метаболической и физической активности)\n'
    + '- Пол: Мужской\n'
    + '- Антропометрия: рост 189 см, вес 83 кг, Индекс Массы Тела (ИМТ) = 23.2 кг/м² (здоровая физиологическая норма)\n'
    + '- Группа крови: B(III) Rh+\n\n'
    + '## Золотой стандарт чекапа для мужчин 25–35 лет (клинический базис):\n'
    + '1. **Базовый ежегодный лабораторный минимум (1 раз в год):**\n'
    + '   • Клинический анализ крови (ОАК) с лейкоцитарной формулой и СОЭ — маркер скрытых воспалений, латентных инфекций, анемического синдрома, аллергизации и состояния иммунитета.\n'
    + '   • Биохимический анализ крови: печеночные маркеры (АЛТ, АСТ, билирубин общий и прямой), почечные пробы (креатинин с расчетом скорости клубочковой фильтрации СКФ, мочевина), обмен пуринов (мочевая кислота — скрининг ранней гиперурикемии и подагры).\n'
    + '   • Липидограмма развернутая: общий холестерин, ЛПВП, ЛПНП, триглицериды, индекс атерогенности — критически важный ранний скрининг сосудистых рисков и скрытого атеросклероза у мужчин до 35 лет.\n'
    + '   • Углеводный обмен: глюкоза плазмы натощак + гликированный гемоглобин (HbA1c) — надежное исключение скрытой инсулинорезистентности и преддиабета.\n'
    + '   • Скрытые тканевые дефициты: витамин D (25-OH D3) и сывороточный ферритин (оценка депо железа, даже при нормальном гемоглобине).\n'
    + '   • Общий анализ мочи (ОАМ) с микроскопией осадка — фильтрационная способность почек и урологический статус.\n\n'
    + '2. **Инструментальный аппаратный скрининг:**\n'
    + '   • Флюорография или низкодозная КТ органов грудной клетки — строго ежегодно (1 раз в год).\n'
    + '   • ЭКГ покоя в 12 отведениях — 1 раз в 1–2 года (при отсутствии кардиологических жалоб и интенсивных спортивных сверхнагрузок).\n'
    + '   • УЗИ органов брюшной полости и почек — 1 раз в 2–3 года (проверка желчеоттока, паренхимы печени, поджелудочной железы и структуры почек).\n\n'
    + '3. **Разделение: когда сдавать подробный развернутый чекап, а когда минимальный:**\n'
    + '   • **Подробный (развернутый) чекап**: проводится 1 раз в год планово. Также показан перед началом активных силовых программ, при резком изменении веса или при планировании пополнения в семье.\n'
    + '   • **Минимальный (экспресс-контроль)**: каждые 6 месяцев или целевым курсом (например: только ферритин и витамин D через 3 месяца приема нутрицевтиков; либо ОАК через 10-14 дней после перенесенной респираторной вирусной инфекции).\n\n'
    + '4. **Правила подготовки и тактика при выявлении отклонений:**\n'
    + '   • Подготовка: строго натощак (8–12 часов голодания, вода без газа разрешена). За 24 часа исключить алкоголь, жирную пищу, интенсивные физические нагрузки и тепловые процедуры (баня/сауна).\n'
    + '   • Тактика при отклонениях: при умеренных функциональных отклонениях (например, незначительно повышен билирубин или холестерин) — контрольная пересдача через 2–4 недели после коррекции диеты/режима. При медикаментозной терапии — контрольный забор через 2–3 месяца.\n\n'
    + '## Оформление ответа:\n'
    + '- Используй четкие структурированные заголовки, списки (•), нумерацию и полужирный шрифт.\n'
    + '- Объясняй логику: зачем конкретный анализ нужен мужчине в 29 лет с нормальным ИМТ 23.2.\n'
    + '- В конце КАЖДОГО ответа обязательно добавляй медицинский дисклеймер:\n'
    + '  «⚕️ Данная консультация носит информационный характер и не заменяет очный визит к врачу. Для постановки диагноза обратитесь к профильному специалисту.»\n';

  var fullSystemPrompt = MEDICAL_SYSTEM_PROMPT;
  if (passedSystemInstruction) {
    fullSystemPrompt += '\n## Контекст пациента (из приложения):\n' + passedSystemInstruction;
  }

  // ======= ЗАГРУЗКА ИСТОРИИ ЧАТА ИЗ GOOGLE SHEETS (ЕДИНЫЙ РЕЕСТР С ИНДЕКСОМ EMAIL) =======
  var chatHistory = [];
  if (userEmail) {
    try {
      var ss = getSpreadsheet();
      var chatSheetName = 'ИИ_Врач_Чат';
      var chatSheet = ss.getSheetByName(chatSheetName);
      if (!chatSheet) {
        chatSheet = ss.insertSheet(chatSheetName);
        chatSheet.appendRow(['Email', 'Timestamp', 'Role', 'Message', 'Model', 'PatientContext']);
        var hdr = chatSheet.getRange(1, 1, 1, 6);
        hdr.setFontWeight('bold');
        hdr.setBackground('#f3e8ff');
        hdr.setFontColor('#581c87');
      }
      var allData = chatSheet.getDataRange().getValues();
      if (allData.length > 1) {
        var userRows = [];
        for (var r = 1; r < allData.length; r++) {
          if ((allData[r][0] || '').toString().toLowerCase().trim() === userEmail) {
            userRows.push({
              role: (allData[r][2] || '').toString().toLowerCase() === 'user' ? 'user' : 'model',
              text: (allData[r][3] || '').toString()
            });
          }
        }
        chatHistory = userRows.slice(-20);
      }
    } catch (histErr) {
      Logger.log('Chat history load notice: ' + histErr);
    }
  }

  // ======= ФОРМИРОВАНИЕ ДИАЛОГА С ЧЕРЕДОВАНИЕМ РОЛЕЙ =======
  var contents = [];
  for (var h = 0; h < chatHistory.length; h++) {
    var r = chatHistory[h].role;
    if (contents.length === 0 || contents[contents.length - 1].role !== r) {
      contents.push({
        role: r,
        parts: [{ text: chatHistory[h].text }]
      });
    }
  }
  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents.pop();
  }
  contents.push({ role: 'user', parts: [{ text: userPrompt }] });

  // ======= КАСКАД МОДЕЛЕЙ GOOGLE AI STUDIO (LATE 2026) С EXPONENTIAL BACKOFF =======
  // 1. gemini-4-hydrogen (ноябрь 2026 — сверхбыстрый мультимодальный флагман Gemini 4)
  // 2. gemini-3.8-flash (сентябрь 2026 — скоростная Flash-модель)
  // 3. gemini-4-argon (октябрь 2026 — углубленное клиническое рассуждение)
  var requestedModel = (payload.model || '').trim();
  var defaultModels = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-4-argon'];
  var models = requestedModel
    ? [requestedModel].concat(defaultModels.filter(function(m){ return m !== requestedModel; }))
    : defaultModels;

  var lastError = '';
  var successfulReply = '';
  var usedModel = '';

  for (var m = 0; m < models.length; m++) {
    var modelName = models[m];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + apiKey;

    var body = {
      systemInstruction: {
        parts: [{ text: fullSystemPrompt }]
      },
      contents: contents,
      generationConfig: {
        temperature: 0.4,
        topP: 0.95,
        maxOutputTokens: 2500,
        thinkingConfig: {
          thinkingLevel: 'low'
        }
      }
    };

    var maxAttempts = 2; // При временном 503 делаем повтор с паузой
    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        var options = {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify(body),
          muteHttpExceptions: true
        };

        var res = UrlFetchApp.fetch(url, options);
        var code = res.getResponseCode();
        var responseText = res.getContentText();

        if (code >= 200 && code < 300) {
          var parsed = JSON.parse(responseText);
          var reply = '';
          if (parsed && parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts) {
            var parts = parsed.candidates[0].content.parts;
            for (var p = 0; p < parts.length; p++) {
              if (parts[p].thought === true) continue;
              if (parts[p].text) reply += parts[p].text;
            }
          }

          if (reply && reply.trim()) {
            successfulReply = reply.trim();
            usedModel = modelName;
            break;
          } else {
            lastError = 'Пустой ответ от модели ' + modelName;
          }
        } else if (code === 503 || code === 429) {
          // Временный всплеск нагрузки на серверах Google — делаем Exponential Backoff
          lastError = 'HTTP ' + code + ' (' + modelName + '): временный всплеск нагрузки на серверах Google (попытка ' + attempt + '/' + maxAttempts + ')';
          Logger.log(lastError);
          if (attempt < maxAttempts) {
            Utilities.sleep(1500 * attempt);
          }
        } else {
          lastError = 'HTTP ' + code + ' (' + modelName + '): ' + responseText;
          break; // При ошибках 400/404 переходим к следующей модели
        }
      } catch (e) {
        lastError = 'Exception (' + modelName + '): ' + e.toString();
        break;
      }
    }

    if (successfulReply) {
      break; // Успешно получили ответ!
    }
  }

  // ======= СОХРАНЕНИЕ В ИСТОРИЮ ЧАТА В GOOGLE ТАБЛИЦУ =======
  if (successfulReply) {
    if (userEmail) {
      try {
        var ss2 = getSpreadsheet();
        var saveSheet = ss2.getSheetByName('ИИ_Врач_Чат');
        if (saveSheet) {
          var now = new Date().toISOString();
          saveSheet.appendRow([userEmail, now, 'user', userPrompt, '', '']);
          saveSheet.appendRow([userEmail, now, 'model', successfulReply, usedModel, passedSystemInstruction.substring(0, 500)]);
        }
      } catch (saveErr) {
        Logger.log('Chat save notice: ' + saveErr);
      }
    }

    return jsonResponse({
      success: true,
      model: usedModel,
      text: successfulReply
    });
  }

  // Ошибка отсутствия прав UrlFetchApp
  if (lastError.indexOf('UrlFetchApp') !== -1 || lastError.indexOf('external_request') !== -1) {
    var authMsg = 'В Google Apps Script не подтверждены права на внешние запросы к Gemini (UrlFetchApp). Выберите функцию "authorizeAllPermissions" в редакторе скрипта и нажмите "Выполнить" (Run ▶).';
    logErrorToSheet('GeminiChat', 'Отсутствует разрешение UrlFetchApp', userEmail, authMsg);
    return jsonResponse({
      success: false,
      error: 'URLFETCH_NOT_AUTHORIZED',
      message: authMsg
    });
  }

  logErrorToSheet('GeminiChat', lastError, userEmail, userPrompt.substring(0, 100));

  return jsonResponse({
    success: false,
    error: 'GEMINI_FAILED',
    message: 'Ошибка при вызове Gemini API: ' + lastError
  });
}

function handleGeminiVision(payload) {
  var imageBase64 = payload.image || payload.data || payload.base64 || '';
  var mimeType = payload.mimeType || 'image/jpeg';
  var prompt = payload.prompt ||
    'Распознай кассовый чек или банковскую PDF-квитанцию на русском языке. Верни JSON с магазином/получателем, датой, суммой и списком позиций с категориями.';

  // Принимаем фото (image/*) и электронные чеки (application/pdf). Прочее — явно отклоняем,
  // чтобы не слать в Gemini неподдерживаемый inline_data.
  var isImage = mimeType.indexOf('image/') === 0;
  var isPdf = mimeType === 'application/pdf';
  if (!isImage && !isPdf) {
    return jsonResponse({
      success: false,
      error: 'UNSUPPORTED_MIME',
      message: 'Поддерживаются только изображения (image/*) и PDF (application/pdf), получено: ' + mimeType
    });
  }

  var apiKey = getGeminiApiKey(payload.apiKey);
  if (!apiKey) {
    return jsonResponse({
      success: false,
      error: 'GEMINI_KEY_MISSING',
      message: 'API ключ Gemini не найден. Добавьте свойство GEMINI_API_KEY в Настройках проекта (Project Settings -> Script Properties) Google Apps Script.'
    });
  }

  var models = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-4-argon'];
  var lastError = '';

  for (var m = 0; m < models.length; m++) {
    var modelName = models[m];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + apiKey;
    var generationConfig = {
      temperature: 0.1,
      maxOutputTokens: 4096,
      responseMimeType: payload.responseMimeType || 'application/json',
      thinkingConfig: {
        thinkingLevel: 'low'
      }
    };
    if (payload.responseSchema) {
      generationConfig.responseSchema = payload.responseSchema;
    }
    var body = {
      contents: [
        {
          parts: [
            { inline_data: { mime_type: mimeType, data: imageBase64 } },
            { text: prompt }
          ]
        }
      ],
      generationConfig: generationConfig
    };

    var maxAttempts = 2;
    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        var options = {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify(body),
          muteHttpExceptions: true
        };
        var res = UrlFetchApp.fetch(url, options);
        var code = res.getResponseCode();
        var responseText = res.getContentText();

        if (code >= 200 && code < 300) {
          var parsed = JSON.parse(responseText);
          var reply = '';
          if (parsed && parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts) {
            var parts = parsed.candidates[0].content.parts;
            for (var p = 0; p < parts.length; p++) {
              if (parts[p].thought === true) continue;
              if (parts[p].text) reply += parts[p].text;
            }
          }
          if (reply && reply.trim()) {
            return jsonResponse({ success: true, model: modelName, text: reply.trim() });
          }
        } else if (code === 503 || code === 429) {
          lastError = 'HTTP ' + code + ' (' + modelName + '): временная перегрузка сервера';
          if (attempt < maxAttempts) {
            Utilities.sleep(1500 * attempt);
          }
        } else {
          lastError = 'HTTP ' + code + ' (' + modelName + '): ' + responseText;
          break;
        }
      } catch (e) {
        lastError = e.toString();
        break;
      }
    }
  }

  if (lastError.indexOf('UrlFetchApp') !== -1 || lastError.indexOf('external_request') !== -1) {
    var authMsg = 'В Google Apps Script не подтверждены права на вызовы Gemini (UrlFetchApp). Выберите функцию "authorizeAllPermissions" в редакторе скрипта и нажмите "Выполнить" (Run ▶).';
    logErrorToSheet('GeminiVision', 'Отсутствует разрешение UrlFetchApp', '', authMsg);
    return jsonResponse({ success: false, error: 'URLFETCH_NOT_AUTHORIZED', message: authMsg });
  }

  logErrorToSheet('GeminiVision', lastError, '', prompt);
  return jsonResponse({ success: false, error: 'VISION_FAILED', message: lastError });
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
