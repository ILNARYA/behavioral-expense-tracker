/**
 * ==============================================================================
 * Google Apps Script — Production Backend API для «Контроль Расходов»
 * (Поведенческий трекер семейного бюджета)
 * ==============================================================================
 *
 * ВОЗМОЖНОСТИ:
 * 1. Реальная отправка 6-значных кодов на Email (Яндекс, Gmail, Mail.ru) через MailApp.
 * 2. Реестр пользователей и защита от повторной регистрации (таблица «users»).
 * 3. Полная поддержка восстановления и смены пароля (action: 'resetPassword').
 * 4. Хранение секретов в «Свойствах скрипта» (PropertiesService):
 *    - SPREADSHEET_ID или SPREADSHEET_URL (ваша база данных)
 *    - GEMINI_API_KEY (API ключ нейросети Gemini)
 *    Это архитектурный стандарт: секреты хранятся на защищённых серверах Google,
 *    не раскрываются в браузере клиента и работают без региональных блокировок.
 * 5. Автоматическое создание всех листов и колонок в новой таблице.
 * 6. Нейросетевой OCR-шлюз к Gemini для распознавания фото- и PDF-чеков.
 * 7. Мгновенный каскад моделей при HTTP 404/429/503 без задержек.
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
 * Теперь скрипт автоматически использует этот ключ для OCR-распознавания чеков.
 */

/**
 * Получение API ключа Gemini из свойств скрипта (Project Settings -> Script Properties):
 * 1. Проверяет GEMINI_API_KEY, GEMINI_KEY, API_KEY в ScriptProperties.
 * 2. Если в свойствах скрипта не задано — использует ключ, переданный из PWA (payload.apiKey).
 */
var GEMINI_VISION_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.1-flash-lite'];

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

  // 2. Авторизация UrlFetchApp (вызовы Gemini API для OCR чеков)
  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com', { muteHttpExceptions: true });
  Logger.log('2. UrlFetchApp проверен, код ответа: ' + res.getResponseCode());

  // 3. Авторизация SpreadsheetApp (база данных)
  var ss = getSpreadsheet();
  initializeAllSheets(ss);
  Logger.log('3. Google Таблица проверена и все листы (users, чеки, бюджеты, логи) созданы: ' + ss.getName());

  Logger.log('--- ВСЕ РАЗРЕШЕНИЯ УСПЕШНО ПОЛУЧЕНЫ! Скрипт готов к работе. ---');
}

function testSendEmail() {
  authorizeAllPermissions();
}

/**
 * Логирование ошибок и системных событий в лист «Логи_API».
 */
function logErrorToSheet(module, errorDesc, userEmail, details) {
  try {
    var message = String(errorDesc || '').substring(0, 400);
    if (userEmail) message += ' | Email: ' + String(userEmail).substring(0, 100);
    logToSheet('ОШИБКА: ' + String(module || 'system'), 'ERROR', message, String(details || ''));
  } catch (e) {
    Logger.log('Could not log error to sheet: ' + e);
  }
}

/**
 * Логирование шагов OCR в лист «Логи_API».
 * Автоматически создаёт лист и хранит только последние 200 строк.
 */
function logToSheet(stage, status, message, payloadPreview) {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName('Логи_API');
    if (!sheet) {
      sheet = ss.insertSheet('Логи_API');
      sheet.appendRow(['Время', 'Этап', 'Статус', 'Сообщение / Ошибка', 'Детали (модель / размер)']);
      var hdr = sheet.getRange(1, 1, 1, 5);
      hdr.setFontWeight('bold');
      hdr.setBackground('#e0f2fe');
      hdr.setFontColor('#0c4a6e');
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([
      new Date().toISOString(),
      String(stage || '').substring(0, 120),
      String(status || '').substring(0, 80),
      String(message || '').substring(0, 500),
      String(payloadPreview || '').substring(0, 500)
    ]);
    var lastRow = sheet.getLastRow();
    if (lastRow > 201) {
      sheet.deleteRows(2, lastRow - 201);
    }
  } catch (e) {
    Logger.log('Could not log to Логи_API: ' + e);
  }
}

const SHEET_NAMES = {
  USERS: 'users',
  CODES: 'Коды_Верификации',
  RECEIPTS: 'Расходы_Чеки',
  RECEIPT_ITEMS: 'Позиции_Чека',
  BUDGETS: 'Месячные_Бюджеты',
  INVITES: 'Семейные_Инвайты',
  LOGS: 'Логи_API'
};

const ACTIVE_SHEET_NAMES = [
  SHEET_NAMES.USERS,
  SHEET_NAMES.CODES,
  SHEET_NAMES.RECEIPTS,
  SHEET_NAMES.RECEIPT_ITEMS,
  SHEET_NAMES.BUDGETS,
  SHEET_NAMES.INVITES,
  SHEET_NAMES.LOGS
];

function resolveSheet(ss, key) {
  var nameMap = {
    'users': SHEET_NAMES.USERS,
    'codes': SHEET_NAMES.CODES,
    'receipts': SHEET_NAMES.RECEIPTS,
    'receipt_items': SHEET_NAMES.RECEIPT_ITEMS,
    'budgets': SHEET_NAMES.BUDGETS,
    'invites': SHEET_NAMES.INVITES
  };
  var name = nameMap[key] || key;
  return ss.getSheetByName(name) || getOrCreateSheet(ss, name);
}

function ensureSheetHeaders(sheet, headers) {
  if (!headers || headers.length === 0) return;
  var lastCol = sheet.getLastColumn();
  var existing = [];
  if (lastCol > 0) {
    existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return h ? h.toString().trim().replace(/^\ufeff/, '') : '';
    });
  }
  for (var i = 0; i < headers.length; i++) {
    if (existing.indexOf(headers[i]) === -1) {
      lastCol = lastCol + 1;
      sheet.getRange(1, lastCol).setValue(headers[i]);
      existing.push(headers[i]);
    }
  }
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
  } else {
    ensureSheetHeaders(sheet, headers);
  }
  return sheet;
}

function initializeAllSheets(ss) {
  getOrCreateSheet(ss, SHEET_NAMES.USERS, [
    'ID_Пользователя', 'Персональный_ID', 'Фамилия', 'Имя', 'Отчество', 'Роль_в_семье',
    'Email', 'Пароль_хэш', 'Дата_регистрации', 'TOTP_Включен', 'TOTP_Секрет'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.CODES, [
    'Email', 'Код', 'Создан', 'Истекает', 'Статус', 'Назначение'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.RECEIPTS, [
    'ID', 'Дата', 'Магазин', 'Общая_сумма', 'Комментарий', 'Пользователь_ID'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.RECEIPT_ITEMS, [
    'ID_позиции', 'ID_чека', 'Название', 'Цена', 'Количество', 'Категория'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.BUDGETS, [
    'Месяц', 'Общий_лимит', 'Лимиты_категорий_JSON', 'Пользователь_ID'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.INVITES, [
    'ID', 'От_Пользователя_ID', 'От_Имя', 'От_Фамилия', 'Кому_Персональный_ID',
    'Название_семьи', 'Роль', 'Роль_Текст', 'Статус', 'Создан'
  ]);
  getOrCreateSheet(ss, SHEET_NAMES.LOGS, [
    'Время', 'Этап', 'Статус', 'Сообщение / Ошибка', 'Детали (модель / размер)'
  ]);
}

/** Удаляет только устаревшие листы, никогда не затрагивая актуальные. */
function cleanupLegacySheets(ss) {
  var legacyNames = [
    'Медицинские_Расходы',
    'Анализы_и_Биомаркеры',
    'Индекс_Здоровья_Сводка',
    'Пользователи_и_Семьи',
    'Логи_и_Ошибки'
  ];
  var removed = [];
  for (var i = 0; i < legacyNames.length; i++) {
    var name = legacyNames[i];
    if (ACTIVE_SHEET_NAMES.indexOf(name) !== -1) continue;
    var sheet = ss.getSheetByName(name);
    if (sheet) {
      ss.deleteSheet(sheet);
      removed.push(name);
    }
  }
  return removed;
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

function getRecordValue(record, header) {
  if (!record || typeof record !== 'object') return undefined;
  var cleanHeader = header ? header.toString().trim().replace(/^\ufeff/, '') : '';
  if (record[cleanHeader] !== undefined) return record[cleanHeader];
  for (var k in record) {
    if (k.replace(/^\ufeff/, '').trim().toLowerCase() === cleanHeader.toLowerCase()) {
      return record[k];
    }
  }
  return undefined;
}

function sheetToRecords(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var item = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) item[headers[c]] = values[r][c];
    }
    rows.push(item);
  }
  return rows;
}

/** Создаёт или обновляет пользователя по Email, сохраняя существующие ID. */
function handleUpsertUser(ss, recordData, emailFallback) {
  var sheet = resolveSheet(ss, 'users');
  var data = sheet.getDataRange().getValues();
  var headers = data.length > 0
    ? data[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; })
    : [];
  var email = String(getRecordValue(recordData, 'Email') || emailFallback || '').trim().toLowerCase();
  var emailIdx = -1;
  for (var c = 0; c < headers.length; c++) {
    if (headers[c].toLowerCase() === 'email') { emailIdx = c; break; }
  }

  if (email && emailIdx >= 0) {
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][emailIdx] || '').trim().toLowerCase() === email) {
        var existing = data[r];
        var nextRow = headers.map(function (header, idx) {
          var key = header.toLowerCase();
          var incoming = getRecordValue(recordData, header);
          if (key === 'id_пользователя' || key === 'персональный_id' || key === 'дата_регистрации') {
            return existing[idx] || incoming || '';
          }
          return incoming !== undefined ? incoming : existing[idx];
        });
        sheet.getRange(r + 1, 1, 1, headers.length).setValues([nextRow]);
        var updatedUser = {};
        for (var i = 0; i < headers.length; i++) {
          if (headers[i]) updatedUser[headers[i]] = nextRow[i];
        }
        return { updated: true, user: updatedUser };
      }
    }
  }

  appendRecordToSheet(sheet, recordData);
  return { updated: false, user: recordData };
}

/** Обновляет только TOTP_Включен и TOTP_Секрет у пользователя по Email / ID_Пользователя / Персональный_ID. */
function handleUpdateUser2FA(ss, payload) {
  var sheet = resolveSheet(ss, 'users');
  ensureSheetHeaders(sheet, ['TOTP_Включен', 'TOTP_Секрет']);
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    return jsonResponse({ success: false, error: 'USER_NOT_FOUND' });
  }
  var headers = data[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
  var lowerHeaders = headers.map(function (h) { return h.toLowerCase(); });
  var emailIdx = lowerHeaders.indexOf('email');
  var idIdx = lowerHeaders.indexOf('id_пользователя');
  var personalIdIdx = lowerHeaders.indexOf('персональный_id');
  var totpEnabledIdx = lowerHeaders.indexOf('totp_включен');
  var totpSecretIdx = lowerHeaders.indexOf('totp_секрет');
  if (totpEnabledIdx === -1 || totpSecretIdx === -1) {
    return jsonResponse({ success: false, error: 'TOTP_COLUMNS_MISSING' });
  }

  var email = String(payload.email || '').trim().toLowerCase();
  var userId = String(payload.userId || payload.id || '').trim();
  var personalId = String(payload.personalId || '').trim().toUpperCase();
  var enabledRaw = payload.totpEnabled !== undefined ? payload.totpEnabled : payload.enabled;
  var totpEnabled = enabledRaw === true || String(enabledRaw).toLowerCase() === 'true';
  var totpSecret = String(payload.totpSecret !== undefined ? payload.totpSecret : payload.secret || '').trim();

  for (var r = 1; r < data.length; r++) {
    var rowEmail = emailIdx >= 0 ? String(data[r][emailIdx] || '').trim().toLowerCase() : '';
    var rowId = idIdx >= 0 ? String(data[r][idIdx] || '').trim() : '';
    var rowPersonalId = personalIdIdx >= 0 ? String(data[r][personalIdIdx] || '').trim().toUpperCase() : '';
    var matched = (email && rowEmail === email) || (userId && rowId === userId) || (personalId && rowPersonalId === personalId);
    if (!matched) continue;
    sheet.getRange(r + 1, totpEnabledIdx + 1).setValue(totpEnabled);
    sheet.getRange(r + 1, totpSecretIdx + 1).setValue(totpSecret);
    return jsonResponse({
      success: true,
      email: rowEmail,
      userId: rowId,
      personalId: rowPersonalId,
      totpEnabled: totpEnabled,
      totpSecret: totpSecret
    });
  }
  return jsonResponse({ success: false, error: 'USER_NOT_FOUND' });
}

function handleDeleteReceipt(ss, receiptId) {
  if (!receiptId) return jsonResponse({ success: false, error: 'RECEIPT_ID_REQUIRED' });
  var receiptSheet = resolveSheet(ss, 'receipts');
  var data = receiptSheet.getDataRange().getValues();
  var deletedReceipts = 0;
  var deletedItems = 0;
  if (data.length > 1) {
    var headers = data[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
    var idCol = headers.indexOf('ID');
    if (idCol === -1) idCol = 0;
    for (var r = data.length - 1; r >= 1; r--) {
      if (String(data[r][idCol] || '') === String(receiptId)) {
        receiptSheet.deleteRow(r + 1);
        deletedReceipts++;
      }
    }
  }
  var itemSheet = resolveSheet(ss, 'receipt_items');
  var itemData = itemSheet.getDataRange().getValues();
  if (itemData.length > 1) {
    var itemHeaders = itemData[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
    var receiptCol = itemHeaders.indexOf('ID_чека');
    if (receiptCol === -1) receiptCol = 1;
    for (var ri = itemData.length - 1; ri >= 1; ri--) {
      if (String(itemData[ri][receiptCol] || '') === String(receiptId)) {
        itemSheet.deleteRow(ri + 1);
        deletedItems++;
      }
    }
  }
  return jsonResponse({ success: true, receiptId: receiptId, deletedReceipts: deletedReceipts, deletedItems: deletedItems });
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

    // 0.2. Безопасная очистка устаревших медицинских листов (GET ?action=cleanupLegacySheets)
    if (action === 'cleanupLegacySheets') {
      var removedLegacy = cleanupLegacySheets(ss);
      return jsonResponse({
        success: true,
        removed: removedLegacy,
        removedCount: removedLegacy.length,
        activeSheets: ACTIVE_SHEET_NAMES
      });
    }

    // 0.3. Полная выгрузка данных семьи для Cloud Pull (GET ?action=pullAll)
    if (action === 'pullAll' || action === 'pullFamilyData') {
      return jsonResponse({
        success: true,
        data: {
          users: sheetToRecords(resolveSheet(ss, 'users')),
          receipts: sheetToRecords(resolveSheet(ss, 'receipts')),
          receipt_items: sheetToRecords(resolveSheet(ss, 'receipt_items')),
          budgets: sheetToRecords(resolveSheet(ss, 'budgets')),
          invites: sheetToRecords(resolveSheet(ss, 'invites'))
        }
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
      var testModelName = (e && e.parameter && e.parameter.model) || GEMINI_VISION_MODELS[0];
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
              maxOutputTokens: 200
            }
          }),
          muteHttpExceptions: true
        });
        var tCode = tRes.getResponseCode();
        var tText = tRes.getContentText();
        var tReply = '';
        try {
          var tParsed = JSON.parse(tText);
          var tParts = (tParsed && tParsed.candidates && tParsed.candidates[0] && tParsed.candidates[0].content && tParsed.candidates[0].content.parts) || [];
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
    ? 'Код сброса доступа (PIN / пароль): ' + code + ' — Контроль Расходов'
    : 'Код подтверждения: ' + code + ' — Контроль Расходов';

  var purposeDesc = isReset
    ? 'Вы запросили сброс PIN-кода или пароля для доступа в семейный кабинет.'
    : 'Вы указали этот адрес электронной почты для регистрации личного кабинета.';

  var greeting = userName ? 'Здравствуйте, ' + userName + '!' : 'Здравствуйте!';
  var htmlBody =
    '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e9d5ff; border-radius: 20px; background-color: #ffffff; color: #1e1b4b;">' +
      '<div style="text-align: center; margin-bottom: 24px;">' +
        '<div style="width: 48px; height: 48px; margin: 0 auto 12px; background: #7c3aed; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 24px; font-weight: bold; line-height: 48px;">' +
          '🧾' +
        '</div>' +
        '<h2 style="color: #7c3aed; margin: 0; font-size: 22px; font-weight: 800;">Контроль Расходов</h2>' +
        '<p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Поведенческий трекер семейного бюджета</p>' +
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
        'Безопасность данных · AES-256 GCM' +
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

  var passwordIndex = headers.indexOf('пароль_хэш');
  if (passwordIndex === -1) passwordIndex = headers.indexOf('пароль');
  if (passwordIndex === -1) passwordIndex = headers.indexOf('password');
  if (passwordIndex === -1) {
    // Добавим колонку «Пароль_хэш», если её ещё нет
    passwordIndex = headers.length;
    userSheet.getRange(1, passwordIndex + 1).setValue('Пароль_хэш');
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
 * Повторная синхронизация того же ID чека пропускается (дедупликация).
 */
function handleSyncReceipt(ss, payload) {
  var receipt = payload.receipt || {};
  var items = Array.isArray(payload.items)
    ? payload.items
    : (Array.isArray(receipt.items) ? receipt.items : []);
  var receiptId = receipt.id || makeId('rec');
  var receiptRecord = {
    'ID': receiptId,
    'Дата': receipt.date || '',
    'Магазин': receipt.merchant || '',
    'Общая_сумма': receipt.total || 0,
    'Комментарий': receipt.comment || receipt.note || '',
    'Пользователь_ID': receipt.memberId || receipt.personalId || receipt.userId || payload.userId || ''
  };

  var receiptSheet = resolveSheet(ss, 'receipts');
  var receiptData = receiptSheet.getDataRange().getValues();
  var removedReceipts = 0;
  if (receiptData.length > 1) {
    var receiptHeaders = receiptData[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
    var idCol = receiptHeaders.indexOf('ID');
    if (idCol === -1) idCol = receiptHeaders.indexOf('ID_Чека');
    if (idCol === -1) idCol = 0;
    // Удаляем все старые строки этого чека снизу вверх, чтобы не оставить дубликаты.
    for (var r = receiptData.length - 1; r >= 1; r--) {
      if (String(receiptData[r][idCol] || '').trim() === String(receiptId).trim()) {
        receiptSheet.deleteRow(r + 1);
        removedReceipts++;
      }
    }
  }

  var itemSheet = resolveSheet(ss, 'receipt_items');
  var itemData = itemSheet.getDataRange().getValues();
  var removedItems = 0;
  if (itemData.length > 1) {
    var itemHeaders = itemData[0].map(function (h) { return h ? h.toString().trim().replace(/^\ufeff/, '') : ''; });
    var receiptCol = itemHeaders.indexOf('ID_чека');
    if (receiptCol === -1) receiptCol = itemHeaders.indexOf('ID_Чека');
    if (receiptCol === -1) receiptCol = 1;
    // Удаляем все старые позиции этого чека снизу вверх.
    for (var ri = itemData.length - 1; ri >= 1; ri--) {
      if (String(itemData[ri][receiptCol] || '').trim() === String(receiptId).trim()) {
        itemSheet.deleteRow(ri + 1);
        removedItems++;
      }
    }
  }

  // Только после полной очистки старых строк пишем актуальный чек и его позиции.
  appendRecordToSheet(receiptSheet, receiptRecord);
  var seenItemKeys = {};
  var uniqueItems = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var itemId = String(it.id || '').trim();
    var itemKey = itemId && itemId.indexOf('draft-') !== 0
      ? 'id:' + itemId
      : 'fallback:' + String(it.name || '').trim().toLowerCase() + '|' + Number(it.price || 0) + '|' + String(it.categoryId || it.category || 'other');
    if (seenItemKeys[itemKey]) continue;
    seenItemKeys[itemKey] = true;
    uniqueItems.push(it);
  }
  for (var j = 0; j < uniqueItems.length; j++) {
    var item = uniqueItems[j] || {};
    appendRecordToSheet(itemSheet, {
      'ID_позиции': item.id || makeId('item'),
      'ID_чека': receiptId,
      'Название': item.name || '',
      'Цена': item.price || 0,
      'Количество': item.qty || item.quantity || 1,
      'Категория': item.categoryId || item.category || 'other'
    });
  }

  var hadExisting = removedReceipts > 0 || removedItems > 0;
  return jsonResponse({
    success: true,
    receiptId: receiptId,
    itemsCount: uniqueItems.length,
    duplicate: hadExisting,
    updated: hadExisting,
    removedReceipts: removedReceipts,
    removedItems: removedItems
  });
}

/**
 * Сохраняет/обновляет месячный бюджет во вкладке «Месячные_Бюджеты» (ключ — Месяц).
 * Лимиты по категориям хранятся JSON-строкой в колонке «Лимиты_категорий_JSON».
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
    budget.userId || budget.memberId || ''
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

    // 0. БЕЗОПАСНАЯ ОЧИСТКА УСТАРЕВШИХ МЕДИЦИНСКИХ ЛИСТОВ
    if (action === 'cleanupLegacySheets') {
      var removedLegacyPost = cleanupLegacySheets(ss);
      return jsonResponse({
        success: true,
        removed: removedLegacyPost,
        removedCount: removedLegacyPost.length,
        activeSheets: ACTIVE_SHEET_NAMES
      });
    }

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

    // 2.5. СОХРАНЕНИЕ TOTP (2FA) ДЛЯ ПОЛЬЗОВАТЕЛЯ
    if (action === 'updateUser2FA') {
      return handleUpdateUser2FA(ss, payload);
    }

    // 3. ВЕРИФИКАЦИЯ КОДА И СОХРАНЕНИЕ ПОЛЬЗОВАТЕЛЯ (upsert по Email, ID сохраняются)
    if (action === 'verifyAndRegister') {
      var recordData = payload.data || payload.profile || {};
      var savedUser = handleUpsertUser(ss, recordData, payload.email || '');

      return jsonResponse({
        success: true,
        message: savedUser.updated
          ? 'Пользователь успешно обновлён в базе данных'
          : 'Пользователь успешно сохранён в базе данных',
        updated: savedUser.updated,
        user: savedUser.user
      });
    }

    // 4. УДАЛЕНИЕ ПОЛЬЗОВАТЕЛЯ ДЛЯ ОЧИСТКИ И ПЕРЕРЕГИСТРАЦИИ
    if (action === 'deleteUser' && payload.email) {
      return handleDeleteUser(ss, payload.email);
    }

    // 5. НЕЙРОСЕТЕВОЙ OCR-ШЛЮЗ GEMINI API ДЛЯ ФОТО И PDF-ЧЕКОВ
    if (action === 'geminiVision' || action === 'ocrReceipt') {
      var ocrBase64 = payload.image || payload.data || payload.base64 || '';
      var ocrMimeType = payload.mimeType || 'image/jpeg';
      logToSheet(
        '1. Получение запроса',
        'INFO',
        'doPost получил ' + action,
        'base64=' + ocrBase64.length + ' символов; mimeType=' + ocrMimeType
      );
      return handleGeminiVision(payload);
    }

    // 6. СИНХРОНИЗАЦИЯ ПОЗИЦИОННОГО ЧЕКА (Расходы_Чеки + Позиции_Чека)
    if (action === 'syncReceipt') {
      return handleSyncReceipt(ss, payload);
    }

    // 6.5. УДАЛЕНИЕ ЧЕКА И ЕГО ПОЗИЦИЙ
    if (action === 'deleteReceipt') {
      return handleDeleteReceipt(ss, payload.receiptId || payload.id || '');
    }

    // 7. СОХРАНЕНИЕ МЕСЯЧНОГО БЮДЖЕТА (Месячные_Бюджеты)
    if (action === 'saveBudget' || action === 'saveBudgets') {
      if (Array.isArray(payload.budgets)) {
        for (var bi = 0; bi < payload.budgets.length; bi++) {
          handleSaveBudget(ss, { budget: payload.budgets[bi] });
        }
        return jsonResponse({ success: true, count: payload.budgets.length });
      }
      return handleSaveBudget(ss, payload);
    }

    // 8. ОБЫЧНОЕ ДОБАВЛЕНИЕ ЗАПИСИ В УКАЗАННУЮ ТАБЛИЦУ (по умолчанию — users)
    var targetTable = payload.table || 'users';
    var sheetToAppend = resolveSheet(ss, targetTable);
    if (payload.data) {
      appendRecordToSheet(sheetToAppend, payload.data);
      return jsonResponse({ success: true, message: 'Record appended', table: targetTable });
    }

    return jsonResponse({ success: true, message: 'OK' });
  } catch (err) {
    logToSheet('doPost', 'ERROR', 'Необработанная ошибка: ' + err.toString(), 'action=' + (typeof action !== 'undefined' ? action : 'unknown'));
    return jsonResponse({ success: false, error: err.toString() });
  }
}

/**
 * Финансовый OCR-промпт: разбор бумажных и электронных (PDF) чеков.
 * Возвращает строгий JSON с датой, магазином и позициями (categoryId из справочника).
 */
function buildVisionPrompt(userPrompt) {
  if (userPrompt) return userPrompt;

  var categories = [
    'groceries (Продукты)',
    'utilities (Коммуналка/Связь)',
    'transport (Транспорт)',
    'household (Дом/Хозтовары)',
    'junkfood (Снеки/Сладости)',
    'fastfood (Фастфуд)',
    'snacks (Перекусы)',
    'trinkets (Мелочи/Сувениры)',
    'coffee (Кофе)',
    'alcohol (Алкоголь)',
    'other (Другое)'
  ].join(', ');

  return [
    'Ты — финансовый OCR-ассистент. Разбирай и бумажные кассовые чеки, и электронные банковские PDF-квитанции (Сбер, Т-Банк, Озон, ОФД, выписки по карте).',
    'Верни ТОЛЬКО валидный JSON без markdown-разметки и пояснений, строго по схеме:',
    '{',
    '  "merchant": "Название магазина, продавца или получателя",',
    '  "date": "YYYY-MM-DD",',
    '  "total": 123.45,',
    '  "fiscalNumber": "ФД/ФП, номер чека или номер операции, либо пустая строка",',
    '  "items": [',
    '    { "name": "Название товара/позиции или описание операции", "price": 12.34, "quantity": 1, "categoryId": "groceries" }',
    '  ]',
    '}',
    'Правила:',
    '1. Разбей чек на отдельные позиции. Сумма всех позиций (price × quantity) должна быть близка к total.',
    '2. Банковские справки по операции (PDF или скриншоты СберБанк Онлайн, Т-Банк и др.) часто не содержат списка товаров — только магазин/получатель, дату и общую сумму. Если детализации по товарам нет или она неполная, ОБЯЗАТЕЛЬНО создай одну общую позицию:',
    '   • name: "Покупка: <магазин/получатель>" (например, "Покупка: AliExpress");',
    '   • price: общая сумма операции (например, 9473), quantity: 1;',
    '   • categoryId: определи по смыслу операции/магазина из справочника (например, AliExpress → trinkets — «Безделушки / Импульсивные покупки»).',
    '   Массив items НИКОГДА не может быть пустым: если товаров нет, верни ровно одну такую позицию на сумму total.',
    '3. Для каждой позиции выбери categoryId СТРОГО из списка: ' + categories + '.',
    '4. Ориентиры: продукты (молоко, хлеб, мясо, овощи, супермаркеты) → groceries; коммуналка/связь → utilities; транспорт/такси/бензин → transport; бытовая химия/посуда → household; чипсы/газировка/сладости → junkfood; бургеры/пицца/шаурма → fastfood; орешки/батончики/печенье → snacks; сувениры/игрушки/аксессуары/маркетплейсы без уточнения (AliExpress и т.п.) → trinkets; кофе на вынос → coffee; алкоголь → alcohol; не уверен → other.',
    '5. Дату приводи к YYYY-MM-DD. Если распознать не удалось — оставь пустую строку.',
    '6. Никакого текста вне JSON.'
  ].join('\n');
}

function handleGeminiVision(payload) {
  var imageBase64 = payload.image || payload.data || payload.base64 || '';
  var mimeType = payload.mimeType || 'image/jpeg';
  var prompt = buildVisionPrompt(payload.prompt);

  // Принимаем фото (image/jpeg, image/png, image/webp и прочие image/*)
  // и электронные чеки (application/pdf). Прочее — явно отклоняем.
  var isImage = mimeType.indexOf('image/') === 0;
  var isPdf = mimeType === 'application/pdf';
  if (!isImage && !isPdf) {
    logToSheet('1. Проверка MIME', 'ERROR', 'Неподдерживаемый тип файла: ' + mimeType, 'mimeType=' + mimeType);
    return jsonResponse({
      success: false,
      error: 'UNSUPPORTED_MIME',
      message: 'Поддерживаются только изображения (image/jpeg, image/png, image/webp) и PDF (application/pdf), получено: ' + mimeType
    });
  }

  var apiKey = getGeminiApiKey();
  if (!apiKey) {
    logToSheet('2. Проверка GEMINI_API_KEY', 'ERROR', 'API-ключ Gemini не найден в свойствах скрипта', 'Проверены: GEMINI_API_KEY, GEMINI_KEY, API_KEY');
    return jsonResponse({
      success: false,
      error: 'GEMINI_KEY_MISSING',
      message: 'API ключ Gemini не найден. Добавьте свойство GEMINI_API_KEY в Настройках проекта (Project Settings -> Script Properties) Google Apps Script.'
    });
  }
  logToSheet('2. Проверка GEMINI_API_KEY', 'OK', 'API-ключ Gemini найден', 'ключ скрыт');

  var models = GEMINI_VISION_MODELS;
  var lastError = '';

  for (var m = 0; m < models.length; m++) {
    var modelName = models[m];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent';
    var generationConfig = {
      temperature: 0.1,
      maxOutputTokens: 4096,
      responseMimeType: payload.responseMimeType || 'application/json'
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

    var maxAttempts = 1;
    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        var options = {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-goog-api-key': apiKey },
          payload: JSON.stringify(body),
          muteHttpExceptions: true
        };
        var res = UrlFetchApp.fetch(url, options);
        var code = res.getResponseCode();
        var responseText = String(res.getContentText() || '');

        logToSheet(
          '3. Вызов модели ' + modelName,
          (code >= 200 && code < 300) ? 'HTTP ' + code : 'ERROR',
          'Попытка ' + attempt + '/' + maxAttempts + ', HTTP ' + code,
          'model=' + modelName + '; ответ: ' + responseText.substring(0, 300)
        );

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
            var itemsCount = -1;
            var parseNote = '';
            try {
              var cleanedReply = reply.replace(/```json/gi, '').replace(/```/g, '').trim();
              var jsonStart = cleanedReply.indexOf('{');
              var jsonEnd = cleanedReply.lastIndexOf('}');
              var replyJson = jsonStart >= 0 && jsonEnd > jsonStart
                ? cleanedReply.substring(jsonStart, jsonEnd + 1)
                : cleanedReply;
              var replyObj = JSON.parse(replyJson);
              if (replyObj && Array.isArray(replyObj.items)) {
                itemsCount = replyObj.items.length;
              }
            } catch (parseErr) {
              parseNote = '; JSON не разобран: ' + parseErr.toString().substring(0, 150);
            }
            logToSheet(
              '4. Результат парсинга',
              itemsCount >= 0 ? 'OK' : 'WARN',
              'Распознано позиций: ' + (itemsCount >= 0 ? itemsCount : 'неизвестно') + parseNote,
              'model=' + modelName + '; response: ' + reply.substring(0, 300)
            );
            return jsonResponse({ success: true, model: modelName, text: reply.trim() });
          }
          lastError = 'Пустой ответ модели ' + modelName + ': ' + responseText.substring(0, 300);
          break;
        } else if (code === 503 || code === 429 || code === 404) {
          lastError = 'HTTP ' + code + ' (' + modelName + '): ' + responseText;
          break;
        } else {
          lastError = 'HTTP ' + code + ' (' + modelName + '): ' + responseText;
          break;
        }
      } catch (e) {
        lastError = e.toString();
        logToSheet(
          '3. Вызов модели ' + modelName,
          'ERROR',
          'Исключение: ' + lastError.substring(0, 300),
          'model=' + modelName + '; попытка ' + attempt + '/' + maxAttempts
        );
        break;
      }
    }
  }

  if (lastError.indexOf('UrlFetchApp') !== -1 || lastError.indexOf('external_request') !== -1) {
    var authMsg = 'В Google Apps Script не подтверждены права на вызовы Gemini (UrlFetchApp). Выберите функцию "authorizeAllPermissions" в редакторе скрипта и нажмите "Выполнить" (Run ▶).';
    logErrorToSheet('GeminiVision', 'Отсутствует разрешение UrlFetchApp', '', authMsg);
    logToSheet('4. Результат', 'ERROR', authMsg, 'UrlFetchApp не авторизован');
    return jsonResponse({ success: false, error: 'URLFETCH_NOT_AUTHORIZED', message: authMsg });
  }

  logErrorToSheet('GeminiVision', lastError, '', prompt);
  logToSheet('4. Результат', 'ERROR', 'Не удалось получить ответ: ' + lastError.substring(0, 500), 'Модели: ' + models.join(', '));
  return jsonResponse({
    success: false,
    error: lastError || 'VISION_FAILED',
    message: lastError || 'Gemini не вернул результат'
  });
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
