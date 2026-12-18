/**
 * DATUM — Google Forms + Google Sheets Otomatik T.C. Kimlik Kontrol & Düzeltme Maili
 *
 * Kurulum:
 * 1. Google Formunuzun "Yanıtlar" sekmesinden bağlı Google Sheets tablosunu açın.
 * 2. Menüden: Uzantılar -> Apps Script tıklayın.
 * 3. Açılan editördeki varsayılan kodu silip bu dosyanın tamamını yapıştırın ve Kaydedin.
 * 4. Google Sheets sayfasını yenileyin; üst menüye "DATUM TC Kontrol" gelecektir.
 * 5. "DATUM TC Kontrol -> 1. Otomatik Tetikleyiciyi Kur (Tek Tık)" seçeneğine tıklayıp izin verin.
 */

var CONFIG = {
  // Bağımsız Apps Script projesinde çalışıyorsanız Google Sheets linkinizi (veya ID'sini) buraya yapıştırın:
  // Örn: 'https://docs.google.com/spreadsheets/d/1AbC.../edit'
  SPREADSHEET_URL: '',
  // 6-8 telefonla canlı kapı senkronizasyonu için Firebase Realtime Database URL'niz:
  // Örn: 'https://datum-giris-default-rtdb.europe-west1.firebasedatabase.app'
  FIREBASE_DB_URL: '',
  FIREBASE_AUTH: '', // Opsiyonel (Firebase kuralları açıksa boş bırakın)
  EVENT_NAME: 'DATUM Büyük Veri ve İş Zekâsı Zirvesi',
  ORGANIZER_NAME: 'Ankara Üniversitesi Fen İstatistik Öğrenci Topluluğu',
  REPLY_TO_EMAIL: '', // İsteğe bağlı: örn. 'iletisim@afit.org.tr'
  DESK_COUNT: 4, // Bina girişindeki yaka kartı masa sayısı (Masa 1..4)
  BILET_BASE_URL: '', // İsteğe bağlı: örn. 'https://siteniz.com/giris-sistemi/bilet.html'
  SEND_QR_EMAIL_ON_REGISTER: true,
  SEND_INVALID_TC_MAIL: true,
  SEND_FIXED_CONFIRMATION_MAIL: true,
  SEND_DUPLICATE_MAIL: false
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('DATUM TC Kontrol')
    .addItem('1. Otomatik Tetikleyiciyi Kur (Tek Tık)', 'kurulumYap')
    .addItem('2. Tüm Mevcut Satırları Kontrol Et (Mail Atmadan)', 'tumSatirlariKontrolEt')
    .addItem('3. Hatalı TC\'lere Düzeltme Maili Gönder', 'hataliSatirlaraMailGonder')
    .addItem('4. Bekleyen QR Maillerini Gönder', 'bekleyenQrMailleriniGonder')
    .addSeparator()
    .addItem('5. Listeyi Firebase\'e Aktar (Maskeli TC)', 'firebaseeAktar')
    .addItem('6. Firebase\'den E-Tabloyu Güncelle (Şimdi)', 'firebasedenSheetseYaz')
    .addItem('7. Canlı 1 Dk E-Tablo Senkronunu Başlat', 'canliSenkronBaslat')
    .addItem('8. Canlı E-Tablo Senkronunu Durdur', 'canliSenkronDurdur')
    .addToUi();
}

function kurulumYap() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  ensureMeta_(sheet);

  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'formGonderildiginde') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  ScriptApp.newTrigger('formGonderildiginde')
    .forSpreadsheet(ss)
    .onFormSubmit()
    .create();

  Logger.log('Kurulum Tamamlandı: Otomatik TC kontrol tetikleyicisi "' + ss.getName() + '" tablosu için kuruldu.');

  try {
    SpreadsheetApp.getUi().alert(
      'Kurulum Tamamlandı',
      'Otomatik TC kontrol tetikleyicisi kuruldu. Bundan sonra her yeni form gönderiminde ve düzeltmesinde TC numarası otomatik kontrol edilecek.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

function izinleriTestEt() {
  var ss = getSpreadsheet_();
  Logger.log('1. Tablo OK: ' + ss.getName());
  var quota = MailApp.getRemainingDailyQuota();
  Logger.log('2. MailApp Kota OK: ' + quota);
  var res = UrlFetchApp.fetch('https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=DATUM-TEST', { muteHttpExceptions: true });
  Logger.log('3. UrlFetchApp OK (HTTP ' + res.getResponseCode() + ')');
  if (String(CONFIG.FIREBASE_DB_URL || '').trim()) {
    fbRequest_('/ping', 'PUT', { ts: new Date().getTime() });
    Logger.log('4. Firebase OK: ' + CONFIG.FIREBASE_DB_URL);
  } else {
    Logger.log('4. Firebase URL boş (henüz bağlanmadı).');
  }
}

function formGonderildiginde(e) {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, e);
  var rowNum = (e && e.range) ? e.range.getRow() : sheet.getLastRow();
  if (rowNum < 2) return;

  var meta = ensureMeta_(sheet);
  evaluateRow_(ss, sheet, meta, rowNum, true);
}

function tumSatirlariKontrolEt() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  var meta = ensureMeta_(sheet);
  var lastRow = sheet.getLastRow();
  var stats = { valid: 0, invalid: 0, dup: 0 };

  for (var r = 2; r <= lastRow; r++) {
    var outcome = evaluateRow_(ss, sheet, meta, r, false);
    if (outcome === 'VALID') stats.valid++;
    else if (outcome === 'DUP') stats.dup++;
    else if (outcome === 'INVALID') stats.invalid++;
  }

  Logger.log('Kontrol Tamamlandı — Geçerli: ' + stats.valid + ', Hatalı: ' + stats.invalid + ', Mükerrer: ' + stats.dup);

  try {
    SpreadsheetApp.getUi().alert(
      'Kontrol Tamamlandı',
      'Geçerli: ' + stats.valid + '\nHatalı: ' + stats.invalid + '\nMükerrer: ' + stats.dup,
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

function hataliSatirlaraMailGonder() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  var meta = ensureMeta_(sheet);
  var lastRow = sheet.getLastRow();
  var sent = 0;

  for (var r = 2; r <= lastRow; r++) {
    var mailCellVal = String(sheet.getRange(r, meta.idxMailStatus).getValue() || '').trim();
    if (mailCellVal.indexOf('Gönderildi') === 0) continue;

    var outcome = evaluateRow_(ss, sheet, meta, r, true, true);
    if (outcome === 'MAILED') sent++;
  }

  Logger.log('Toplu Uyarı Maili Tamamlandı — ' + sent + ' kişiye düzeltme e-postası gönderildi.');

  try {
    SpreadsheetApp.getUi().alert(
      'Toplu Uyarı Maili',
      sent + ' kişiye T.C. Kimlik No düzeltme e-postası gönderildi.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

/* ---------- Satır Değerlendirme ---------- */

function evaluateRow_(ss, sheet, meta, rowNum, allowMail, onlyNewInvalidMail) {
  var lastCol = sheet.getLastColumn();
  var rowVals = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];

  var name = extractName_(rowVals, meta);
  var rawTc = meta.idxTc ? rowVals[meta.idxTc - 1] : '';
  var email = meta.idxEmail ? String(rowVals[meta.idxEmail - 1] || '').trim() : '';
  var prevMailStatus = String(rowVals[meta.idxMailStatus - 1] || '').trim();

  var tcRes = validateTCDetailed_(rawTc);
  var statusCell = sheet.getRange(rowNum, meta.idxStatus);
  var mailCell = sheet.getRange(rowNum, meta.idxMailStatus);
  var timeCell = sheet.getRange(rowNum, meta.idxLastCheck);

  timeCell.setValue(formatDateTimeNow_());

  // Mükerrer kontrolü (yalnızca geçerli TC'lerde)
  var dupRow = tcRes.valid ? findDuplicateTcRow_(sheet, meta.idxTc, tcRes.cleanTc, rowNum) : null;

  if (!tcRes.valid) {
    statusCell.setValue('HATALI: ' + tcRes.reason);
    statusCell.setBackground('#fee2e2').setFontColor('#991b1b');

    if (allowMail && CONFIG.SEND_INVALID_TC_MAIL && isValidEmail_(email)) {
      if (MailApp.getRemainingDailyQuota() > 0) {
        var editUrl = getEditUrlForRow_(ss, sheet, rowNum, email);
        sendInvalidTcEmail_(email, name, tcRes.cleanTc, tcRes.reason, editUrl);
        mailCell.setValue('Gönderildi (' + formatTimeNow_() + ')');
        return onlyNewInvalidMail ? 'MAILED' : 'INVALID';
      } else {
        mailCell.setValue('Kota Dolu');
      }
    }
    return 'INVALID';
  }

  if (dupRow !== null) {
    statusCell.setValue('MÜKERRER (İlk Satır: #' + dupRow + ')');
    statusCell.setBackground('#fef3c7').setFontColor('#92400e');

    if (allowMail && CONFIG.SEND_DUPLICATE_MAIL && isValidEmail_(email) && prevMailStatus.indexOf('Gönderildi') !== 0) {
      if (MailApp.getRemainingDailyQuota() > 0) {
        sendDuplicateTcEmail_(email, name);
        mailCell.setValue('Gönderildi - Mükerrer (' + formatTimeNow_() + ')');
        return onlyNewInvalidMail ? 'MAILED' : 'DUP';
      }
    }
    return 'DUP';
  }

  // Geçerli TC
  var validLabel = tcRes.isForeign ? 'GEÇERLİ (Yabancı Kimlik)' : 'GEÇERLİ';
  statusCell.setValue(validLabel);
  statusCell.setBackground('#d1fae5').setFontColor('#065f46');

  // Daha önce hatalı uyarısı gönderilmiş ve kullanıcı düzeltmişse onay maili at
  if (allowMail && !onlyNewInvalidMail && CONFIG.SEND_FIXED_CONFIRMATION_MAIL && prevMailStatus.indexOf('Gönderildi') === 0 && isValidEmail_(email)) {
    if (MailApp.getRemainingDailyQuota() > 0) {
      sendFixedConfirmationEmail_(email, name);
      mailCell.setValue('Düzeltildi & Onaylandı (' + formatTimeNow_() + ')');
    }
  }

  return 'VALID';
}

/* ---------- Resmi T.C. Kimlik Doğrulama Kuralları ---------- */

function validateTCDetailed_(raw) {
  var tc = String(raw === null || raw === undefined ? '' : raw).trim();
  if (!tc) {
    return { valid: false, code: 'EMPTY', reason: 'T.C. Kimlik No boş.', isForeign: false, cleanTc: '' };
  }
  if (/[^0-9]/.test(tc)) {
    return { valid: false, code: 'NON_DIGIT', reason: 'Yalnızca rakam içermeli (harf, boşluk veya sembol olamaz).', isForeign: false, cleanTc: tc };
  }
  if (tc.length !== 11) {
    return { valid: false, code: 'LENGTH', reason: 'Tam 11 haneli olmalı (girilen: ' + tc.length + ' hane).', isForeign: false, cleanTc: tc };
  }
  if (tc.charAt(0) === '0') {
    return { valid: false, code: 'LEADING_ZERO', reason: 'İlk hane 0 ile başlayamaz.', isForeign: false, cleanTc: tc };
  }

  var d = [];
  for (var i = 0; i < 11; i++) {
    d.push(parseInt(tc.charAt(i), 10));
  }

  if (d[10] % 2 !== 0) {
    return { valid: false, code: 'ODD_LAST_DIGIT', reason: '11. (son) hane mutlaka çift sayı (0, 2, 4, 6, 8) olmalıdır.', isForeign: false, cleanTc: tc };
  }
  if (/^([0-9])\1{9}[0-9]$/.test(tc) || tc === '12345678950') {
    return { valid: false, code: 'FAKE_PATTERN', reason: 'Geçersiz / sahte tekrarlı veya sıralı numara.', isForeign: false, cleanTc: tc };
  }

  var oddSum = d[0] + d[2] + d[4] + d[6] + d[8];
  var evenSum = d[1] + d[3] + d[5] + d[7];
  var d10 = ((7 * oddSum - evenSum) % 10 + 10) % 10;
  if (d10 !== d[9]) {
    return { valid: false, code: 'CHECKSUM_10', reason: '10. hane algoritma doğrulamasından geçmedi.', isForeign: false, cleanTc: tc };
  }

  var sum10 = 0;
  for (var j = 0; j < 10; j++) {
    sum10 += d[j];
  }
  if ((sum10 % 10) !== d[10] || ((8 * oddSum) % 10) !== d[10]) {
    return { valid: false, code: 'CHECKSUM_11', reason: '11. hane algoritma doğrulamasından geçmedi.', isForeign: false, cleanTc: tc };
  }

  var isForeign = tc.indexOf('99') === 0 || tc.indexOf('98') === 0;
  return {
    valid: true,
    code: 'OK',
    reason: isForeign ? 'Geçerli (Yabancı Kimlik No)' : 'Geçerli T.C. Kimlik No',
    isForeign: isForeign,
    cleanTc: tc
  };
}

/* ---------- E-posta Gönderimleri ---------- */

function sendInvalidTcEmail_(toEmail, name, rawTc, reason, editUrl) {
  var safeName = escapeHtml_(name || 'Katılımcımız');
  var safeTc = escapeHtml_(rawTc || '(boş)');
  var safeReason = escapeHtml_(reason);
  var subject = '[' + CONFIG.EVENT_NAME + '] T.C. Kimlik Numaranızı Düzeltmeniz Gerekiyor';

  var linkBlockHtml = editUrl
    ? '<p style="margin:20px 0;"><a href="' + escapeHtml_(editUrl) + '" style="background:#4338ca;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;display:inline-block;">Kayıt Formunu Düzenle</a></p>' +
      '<p style="font-size:12px;color:#475569;">Buton çalışmazsa şu bağlantıyı açın: ' + escapeHtml_(editUrl) + '</p>'
    : '<p>Lütfen kayıt formunu geçerli 11 haneli T.C. Kimlik Numaranız ile tekrar doldurunuz.</p>';

  var htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a;line-height:1.55;">' +
      '<p>Merhaba <strong>' + safeName + '</strong>,</p>' +
      '<p><strong>' + escapeHtml_(CONFIG.EVENT_NAME) + '</strong> başvurunuz bize ulaştı; ancak girdiğiniz T.C. Kimlik Numarası resmi doğrulamadan geçemedi.</p>' +
      '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 14px;margin:14px 0;">' +
        '<div><strong>Girilen Değer:</strong> <code>' + safeTc + '</code></div>' +
        '<div style="color:#991b1b;margin-top:4px;"><strong>Tespit Edilen Sorun:</strong> ' + safeReason + '</div>' +
      '</div>' +
      '<p>TÜİK Genel Merkezi güvenlik giriş prosedürü gereği kapıda sorun yaşamamanız için geçerli 11 haneli T.C. Kimlik Numaranızı güncellemeniz gerekmektedir.</p>' +
      linkBlockHtml +
      '<p style="margin-top:20px;color:#475569;font-size:13px;">Sevgiler,<br><strong>' + escapeHtml_(CONFIG.ORGANIZER_NAME) + '</strong></p>' +
    '</div>';

  var textBody =
    'Merhaba ' + (name || 'Katılımcımız') + ',\n\n' +
    CONFIG.EVENT_NAME + ' başvurunuzdaki T.C. Kimlik Numarası (' + (rawTc || 'boş') + ') doğrulanamadı.\n' +
    'Sorun: ' + reason + '\n\n' +
    'TÜİK güvenlik girişinde sorun yaşamamak için lütfen bilginizi güncelleyin' +
    (editUrl ? (':\n' + editUrl) : '.') + '\n\n' +
    CONFIG.ORGANIZER_NAME;

  var opts = { htmlBody: htmlBody };
  if (CONFIG.REPLY_TO_EMAIL) opts.replyTo = CONFIG.REPLY_TO_EMAIL;
  MailApp.sendEmail(toEmail, subject, textBody, opts);
}

function sendFixedConfirmationEmail_(toEmail, name) {
  var safeName = escapeHtml_(name || 'Katılımcımız');
  var subject = '[' + CONFIG.EVENT_NAME + '] T.C. Kimlik Numaranız Doğrulandı ✓';
  var htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a;line-height:1.55;">' +
      '<p>Merhaba <strong>' + safeName + '</strong>,</p>' +
      '<p>Güncellediğiniz T.C. Kimlik Numaranız başarıyla doğrulandı. Kaydınız etkinlik güvenlik listesi için onaylanmıştır.</p>' +
      '<p style="color:#475569;font-size:13px;">Etkinlik öncesi kişiye özel QR giriş kartınız ayrıca e-posta ile iletilecektir.<br><strong>' + escapeHtml_(CONFIG.ORGANIZER_NAME) + '</strong></p>' +
    '</div>';
  var textBody = 'Merhaba ' + (name || 'Katılımcımız') + ',\n\nGüncellediğiniz T.C. Kimlik Numaranız doğrulandı. Kaydınız onaylanmıştır.\n\n' + CONFIG.ORGANIZER_NAME;
  var opts = { htmlBody: htmlBody };
  if (CONFIG.REPLY_TO_EMAIL) opts.replyTo = CONFIG.REPLY_TO_EMAIL;
  MailApp.sendEmail(toEmail, subject, textBody, opts);
}

function sendDuplicateTcEmail_(toEmail, name) {
  var subject = '[' + CONFIG.EVENT_NAME + '] Mükerrer Başvuru Bilgilendirmesi';
  var body = 'Merhaba ' + (name || 'Katılımcımız') + ',\n\nAynı T.C. Kimlik Numarası ile sistemde birden fazla kaydınız bulunmaktadır. İlk kaydınız geçerlidir.\n\n' + CONFIG.ORGANIZER_NAME;
  var opts = {};
  if (CONFIG.REPLY_TO_EMAIL) opts.replyTo = CONFIG.REPLY_TO_EMAIL;
  MailApp.sendEmail(toEmail, subject, body, opts);
}

/* ---------- Yardımcı Fonksiyonlar ---------- */

function getSpreadsheet_() {
  var raw = String(CONFIG.SPREADSHEET_URL || '').trim();
  if (raw) {
    var match = raw.match(/\/d\/([a-zA-Z0-9-_]+)/);
    var id = match ? match[1] : raw;
    return SpreadsheetApp.openById(id);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('Google Sheets tablosu bulunamadı! Kodun en üstündeki CONFIG.SPREADSHEET_URL alanına Google Sheets linkinizi yapıştırıp kaydedin.');
}

function getResponseSheet_(ss, e) {
  if (e && e.range) return e.range.getSheet();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    try {
      if (sheets[i].getFormUrl()) return sheets[i];
    } catch (err) {}
  }
  return sheets[0];
}

function ensureMeta_(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  function findHeader(exactNames, containsNames) {
    for (var i = 0; i < headers.length; i++) {
      var h = normalizeTR_(headers[i]);
      if (exactNames && exactNames.indexOf(h) !== -1) return i + 1;
    }
    if (containsNames) {
      for (var j = 0; j < headers.length; j++) {
        var hc = normalizeTR_(headers[j]);
        for (var p = 0; p < containsNames.length; p++) {
          if (hc.indexOf(containsNames[p]) !== -1) return j + 1;
        }
      }
    }
    return 0;
  }

  function ensureCol(title) {
    var existing = findHeader([normalizeTR_(title)], null);
    if (existing) return existing;
    lastCol++;
    sheet.getRange(1, lastCol).setValue(title).setFontWeight('bold');
    headers.push(title);
    return lastCol;
  }

  var idxFull = findHeader(['ad soyad', 'isim soyisim'], ['ad soyad', 'isim soyisim']);
  var idxFirst = idxFull ? 0 : findHeader(['ad', 'adi', 'isim'], ['ad']);
  var idxLast = idxFull ? 0 : findHeader(['soyad', 'soyadi'], ['soyad']);
  var idxTc = findHeader(null, ['tc', 'kimlik', 'tckn']);
  var idxEmail = findHeader(null, ['posta', 'mail', 'email']);
  var idxPhone = findHeader(null, ['iletisim', 'telefon', 'tel']);
  var idxRole = findHeader(null, ['katilim sekli', 'rol']);
  var idxOrg = findHeader(null, ['universite', 'kurum', 'okul', 'sirket']);

  var idxStatus = ensureCol('TC Kontrol Durumu');
  var idxMailStatus = ensureCol('Uyarı Maili');
  var idxLastCheck = ensureCol('Son Kontrol');
  var idxToken = ensureCol('QR Token');
  var idxDesk = ensureCol('Masa');
  var idxCardNo = ensureCol('Kart No');
  var idxBiletUrl = ensureCol('Bilet Linki');
  var idxQrMail = ensureCol('QR Maili');

  return {
    idxFull: idxFull,
    idxFirst: idxFirst,
    idxLast: idxLast,
    idxTc: idxTc,
    idxEmail: idxEmail,
    idxPhone: idxPhone,
    idxRole: idxRole,
    idxOrg: idxOrg,
    idxStatus: idxStatus,
    idxMailStatus: idxMailStatus,
    idxLastCheck: idxLastCheck,
    idxToken: idxToken,
    idxDesk: idxDesk,
    idxCardNo: idxCardNo,
    idxBiletUrl: idxBiletUrl,
    idxQrMail: idxQrMail
  };
}

function extractName_(rowVals, meta) {
  if (meta.idxFull) return String(rowVals[meta.idxFull - 1] || '').trim();
  var f = meta.idxFirst ? String(rowVals[meta.idxFirst - 1] || '').trim() : '';
  var l = meta.idxLast ? String(rowVals[meta.idxLast - 1] || '').trim() : '';
  return (f + ' ' + l).trim();
}

function findAnyDuplicateTcRow_(sheet, idxTc, cleanTc) {
  if (!idxTc || !cleanTc) return null;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var vals = sheet.getRange(2, idxTc, lastRow - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    var other = String(vals[i][0] === null || vals[i][0] === undefined ? '' : vals[i][0]).trim();
    if (other === cleanTc) return i + 2;
  }
  return null;
}

/* ---------- Web Uygulaması API (kayit.html için) ---------- */

function doGet() {
  return jsonOut_({ ok: true, service: 'DATUM Kayıt API', event: CONFIG.EVENT_NAME });
}

function doPost(e) {
  try {
    return handleDoPost_(e);
  } catch (err) {
    return jsonOut_({
      ok: false,
      code: 'SERVER_ERROR',
      message: 'Sunucu hatası: ' + (err && err.message ? err.message : String(err))
    });
  }
}

function handleDoPost_(e) {
  var payload;
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(rawBody);
  } catch (err) {
    return jsonOut_({ ok: false, code: 'BAD_JSON', message: 'Geçersiz istek formatı.' });
  }

  var ad = String(payload.ad || '').trim();
  var soyad = String(payload.soyad || '').trim();
  var isForeignId = payload.isForeignId === true;
  var isForeignPhone = payload.isForeignPhone === true;
  var email = String(payload.email || '').trim();
  var phone = String(payload.phone || '').trim();
  var katilimSekli = String(payload.katilimSekli || '').trim();
  var gunler = Array.isArray(payload.gunler)
    ? payload.gunler.map(function (g) { return String(g || '').trim(); }).filter(Boolean)
    : [];
  var kvkkOnay = payload.kvkkOnay === true;
  var fotoOnay = payload.fotoOnay === true;
  var universite = String(payload.universite || '').trim();
  var kurum = String(payload.kurum || '').trim();
  var bolum = String(payload.bolum || '').trim();
  var sinif = String(payload.sinif || '').trim();

  if (!ad || !soyad) {
    return jsonOut_({ ok: false, code: 'MISSING_NAME', message: 'Lütfen ad ve soyad alanlarını doldurun.' });
  }

  var cleanId = '';
  var isForeignTc = false;
  if (isForeignId) {
    cleanId = String(payload.tc || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{5,20}$/.test(cleanId) || !/[0-9]/.test(cleanId)) {
      return jsonOut_({ ok: false, code: 'INVALID_PASSPORT', message: 'Geçersiz pasaport numarası.' });
    }
  } else {
    var tcRes = validateTCDetailed_(payload.tc);
    if (!tcRes.valid) {
      return jsonOut_({ ok: false, code: tcRes.code, message: 'Geçersiz T.C. Kimlik Numarası.' });
    }
    cleanId = tcRes.cleanTc;
    isForeignTc = tcRes.isForeign;
  }

  if (!isValidEmail_(email)) {
    return jsonOut_({ ok: false, code: 'INVALID_EMAIL', message: 'Geçersiz e-posta adresi.' });
  }
  if (isForeignPhone) {
    if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) {
      return jsonOut_({ ok: false, code: 'INVALID_PHONE', message: 'Ülke kodu ile geçerli bir numara girin (+...).' });
    }
  } else {
    if (!/^05[0-9]{9}$/.test(phone)) {
      return jsonOut_({ ok: false, code: 'INVALID_PHONE', message: '05 ile başlayan 11 haneli telefon numarası girin.' });
    }
  }
  if (!katilimSekli) {
    return jsonOut_({ ok: false, code: 'MISSING_ROLE', message: 'Lütfen katılım şeklinizi seçin.' });
  }
  if (gunler.length === 0) {
    return jsonOut_({ ok: false, code: 'MISSING_DAYS', message: 'Lütfen katılacağınız en az bir günü seçin.' });
  }
  if (!kvkkOnay) {
    return jsonOut_({ ok: false, code: 'MISSING_KVKK', message: 'Etkinlik kaydı ve TÜİK güvenlik bildirimi onayını işaretlemelisiniz.' });
  }
  if (!fotoOnay) {
    return jsonOut_({ ok: false, code: 'MISSING_FOTO', message: 'Fotoğraf ve video izni onayını işaretlemelisiniz.' });
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (lockErr) {
    return jsonOut_({ ok: false, code: 'BUSY', message: 'Sistem şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.' });
  }

  try {
    var ss = getSpreadsheet_();
    var sheet = getResponseSheet_(ss, null);

    // Tablo tamamen boşsa standart başlıkları oluştur
    if (sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
      sheet.appendRow([
        'Zaman Damgası', 'Ad', 'Soyad', 'T.C. Kimlik Numarası', 'E-Posta',
        'İletişim Numarası', 'Katılım Şekli', 'Katılım Sağlayacağınız günler',
        'KVKK & Fotoğraf Onayı', 'Katılım Sağlanan Üniversite',
        'Okuduğunuz Bölüm', 'Sınıfınız'
      ]);
    }

    var meta = ensureMeta_(sheet);
    var dupRow = findAnyDuplicateTcRow_(sheet, meta.idxTc, cleanId);
    if (dupRow !== null) {
      return jsonOut_({
        ok: false,
        code: 'DUPLICATE_TC',
        message: isForeignId
          ? 'Bu pasaport numarası ile daha önce kayıt oluşturulmuştur.'
          : 'Bu T.C. Kimlik Numarası ile daha önce kayıt oluşturulmuştur.'
      });
    }

    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var now = new Date();
    var nowStr = formatDateTimeNow_();
    var validLabel = isForeignId ? 'GEÇERLİ (Pasaport)' : (isForeignTc ? 'GEÇERLİ (Yabancı Kimlik)' : 'GEÇERLİ');
    var gunlerStr = gunler.join(', ');
    var kvkkText = 'KVKK & TÜİK Onaylı' + (fotoOnay ? ' | Fotoğraf/Video İzni: Evet' : ' | Fotoğraf/Video İzni: Hayır');
    var orgValue = universite || kurum;

    var token = generateUniqueToken_(sheet, meta.idxToken);
    var cardNo = getNextCardNo_(sheet, meta.idxCardNo);
    var cardLabel = formatCardNo_(cardNo);
    var desk = assignDesk_(cardNo, katilimSekli);
    var maskedId = maskId_(cleanId);
    var biletUrl = buildBiletUrl_(CONFIG.BILET_BASE_URL, {
      t: token,
      n: ad + ' ' + soyad,
      m: maskedId,
      r: normalizeRole_(katilimSekli),
      d: desk,
      c: cardNo,
      o: orgValue
    });
    var qrMailState = 'Gönderilmedi';

    var rowArr = [];
    for (var c = 0; c < headers.length; c++) {
      var h = normalizeTR_(headers[c]);
      if (h === 'tc kontrol durumu') rowArr.push(validLabel);
      else if (h === 'uyari maili') rowArr.push('Web Kayıt (Doğrulandı)');
      else if (h === 'son kontrol') rowArr.push(nowStr);
      else if (h === 'qr token') rowArr.push(token);
      else if (h === 'masa') rowArr.push(desk);
      else if (h === 'kart no') rowArr.push(cardLabel);
      else if (h === 'bilet linki') rowArr.push(biletUrl);
      else if (h === 'qr maili') rowArr.push(qrMailState);
      else if (h.indexOf('zaman') !== -1 || h.indexOf('timestamp') !== -1) rowArr.push(now);
      else if (h === 'ad soyad' || h === 'isim soyisim' || h.indexOf('ad soyad') !== -1) rowArr.push(ad + ' ' + soyad);
      else if (h === 'ad' || h === 'adi' || h === 'isim') rowArr.push(ad);
      else if (h === 'soyad' || h === 'soyadi') rowArr.push(soyad);
      else if (h.indexOf('tc') !== -1 || h.indexOf('kimlik') !== -1 || h.indexOf('tckn') !== -1) rowArr.push(cleanId);
      else if (h.indexOf('posta') !== -1 || h.indexOf('mail') !== -1 || h.indexOf('email') !== -1) rowArr.push(email);
      else if (h.indexOf('ogrenci') !== -1) rowArr.push('');
      else if (h.indexOf('iletisim') !== -1 || h.indexOf('telefon') !== -1 || h.indexOf('tel') !== -1 || h.indexOf('numara') !== -1) rowArr.push(phone);
      else if (h.indexOf('katilim sekli') !== -1 || h === 'rol' || h.indexOf('rol') !== -1) rowArr.push(katilimSekli);
      else if (h.indexOf('gun') !== -1) rowArr.push(gunlerStr);
      else if (h.indexOf('6698') !== -1 || h.indexOf('kvkk') !== -1 || h.indexOf('fotograf') !== -1 || h.indexOf('onay') !== -1) rowArr.push(kvkkText);
      else if (h.indexOf('universite') !== -1 || h.indexOf('kurum') !== -1 || h.indexOf('okul') !== -1 || h.indexOf('sirket') !== -1) rowArr.push(orgValue);
      else if (h.indexOf('bolum') !== -1) rowArr.push(bolum);
      else if (h.indexOf('sinif') !== -1) rowArr.push(sinif);
      else rowArr.push('');
    }

    sheet.appendRow(rowArr);
    var newRow = sheet.getLastRow();
    if (meta.idxTc) {
      sheet.getRange(newRow, meta.idxTc).setNumberFormat('@').setValue(cleanId);
    }
    if (meta.idxPhone) {
      sheet.getRange(newRow, meta.idxPhone).setNumberFormat('@').setValue(phone);
    }
    sheet.getRange(newRow, meta.idxStatus).setBackground('#d1fae5').setFontColor('#065f46');

    var emailSent = false;
    if (CONFIG.SEND_QR_EMAIL_ON_REGISTER && isValidEmail_(email)) {
      try {
        if (MailApp.getRemainingDailyQuota() > 0) {
          sendQrTicketEmail_(email, ad + ' ' + soyad, token, desk, cardLabel, maskedId, biletUrl);
          qrMailState = 'Gönderildi (' + formatTimeNow_() + ')';
          emailSent = true;
        } else {
          qrMailState = 'Bekliyor (Kota)';
        }
      } catch (mailErr) {
        qrMailState = 'Hata: ' + (mailErr && mailErr.message ? mailErr.message : String(mailErr));
      }
      sheet.getRange(newRow, meta.idxQrMail).setValue(qrMailState);
    }

    // Canlı Firebase açıksa yeni kaydı anında tüm görevli telefonlarına gönder (açık TC gönderilmez)
    if (String(CONFIG.FIREBASE_DB_URL || '').trim()) {
      try {
        var fbAttendee = buildFirebaseAttendeeObj_(
          token, ad + ' ' + soyad, maskedId, sha256Prefix_(cleanId),
          email, orgValue, normalizeRole_(katilimSekli), desk, cardNo, null
        );
        fbRequest_('/attendees/' + encodeURIComponent(token), 'PUT', fbAttendee);
      } catch (fbErr) {}
    }

    return jsonOut_({
      ok: true,
      message: 'Kaydınız başarıyla alındı.',
      token: token,
      desk: desk,
      cardNo: cardNo,
      cardLabel: cardLabel,
      maskedId: maskedId,
      biletUrl: biletUrl,
      emailSent: emailSent,
      isForeign: isForeignId || isForeignTc
    });
  } finally {
    lock.releaseLock();
  }
}

function bekleyenQrMailleriniGonder() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  var meta = ensureMeta_(sheet);
  var lastRow = sheet.getLastRow();
  var sent = 0;
  var skippedQuota = 0;

  for (var r = 2; r <= lastRow; r++) {
    var statusVal = String(sheet.getRange(r, meta.idxStatus).getValue() || '').trim();
    if (statusVal.indexOf('GEÇERLİ') !== 0) continue;

    var qrMailVal = String(sheet.getRange(r, meta.idxQrMail).getValue() || '').trim();
    if (qrMailVal.indexOf('Gönderildi') === 0) continue;

    var rowVals = sheet.getRange(r, 1, 1, sheet.getLastColumn()).getValues()[0];
    var name = extractName_(rowVals, meta);
    var email = meta.idxEmail ? String(rowVals[meta.idxEmail - 1] || '').trim() : '';
    if (!isValidEmail_(email)) continue;

    var cleanId = meta.idxTc ? String(rowVals[meta.idxTc - 1] || '').trim() : '';
    var roleRaw = meta.idxRole ? String(rowVals[meta.idxRole - 1] || '').trim() : 'Katılımcı';
    var orgVal = meta.idxOrg ? String(rowVals[meta.idxOrg - 1] || '').trim() : '';

    var token = String(rowVals[meta.idxToken - 1] || '').trim();
    if (!token) {
      token = generateUniqueToken_(sheet, meta.idxToken);
      sheet.getRange(r, meta.idxToken).setValue(token);
    }

    var rawCard = String(rowVals[meta.idxCardNo - 1] || '').replace(/\D/g, '');
    var cardNo = rawCard ? parseInt(rawCard, 10) : getNextCardNo_(sheet, meta.idxCardNo);
    var cardLabel = formatCardNo_(cardNo);
    sheet.getRange(r, meta.idxCardNo).setValue(cardLabel);

    var desk = String(rowVals[meta.idxDesk - 1] || '').trim();
    if (!desk) {
      desk = assignDesk_(cardNo, roleRaw);
      sheet.getRange(r, meta.idxDesk).setValue(desk);
    }

    var maskedId = maskId_(cleanId);
    var biletUrl = String(rowVals[meta.idxBiletUrl - 1] || '').trim();
    if (!biletUrl && CONFIG.BILET_BASE_URL) {
      biletUrl = buildBiletUrl_(CONFIG.BILET_BASE_URL, {
        t: token,
        n: name,
        m: maskedId,
        r: normalizeRole_(roleRaw),
        d: desk,
        c: cardNo,
        o: orgVal
      });
      sheet.getRange(r, meta.idxBiletUrl).setValue(biletUrl);
    }

    if (MailApp.getRemainingDailyQuota() <= 0) {
      sheet.getRange(r, meta.idxQrMail).setValue('Bekliyor (Kota)');
      skippedQuota++;
      continue;
    }

    sendQrTicketEmail_(email, name, token, desk, cardLabel, maskedId, biletUrl);
    sheet.getRange(r, meta.idxQrMail).setValue('Gönderildi (' + formatTimeNow_() + ')');
    sent++;
  }

  Logger.log('QR Mail Dağıtımı — Gönderilen: ' + sent + ', Kota Bekleyen: ' + skippedQuota);
  try {
    SpreadsheetApp.getUi().alert(
      'QR Mail Dağıtımı',
      'Gönderilen QR maili: ' + sent + '\nKota nedeniyle bekleyen: ' + skippedQuota,
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

function generateUniqueToken_(sheet, idxToken) {
  var alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  var existing = {};
  var lastRow = sheet.getLastRow();
  if (idxToken && lastRow >= 2) {
    var vals = sheet.getRange(2, idxToken, lastRow - 1, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var v = String(vals[i][0] || '').trim();
      if (v) existing[v] = true;
    }
  }
  for (var attempt = 0; attempt < 30; attempt++) {
    var p1 = '';
    var p2 = '';
    for (var a = 0; a < 4; a++) p1 += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    for (var b = 0; b < 4; b++) p2 += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    var tok = 'DTM26-' + p1 + '-' + p2;
    if (!existing[tok]) return tok;
  }
  return 'DTM26-' + new Date().getTime().toString(36).toUpperCase();
}

function getNextCardNo_(sheet, idxCardNo) {
  var maxNo = 0;
  var lastRow = sheet.getLastRow();
  if (idxCardNo && lastRow >= 2) {
    var vals = sheet.getRange(2, idxCardNo, lastRow - 1, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var digits = String(vals[i][0] || '').replace(/\D/g, '');
      if (digits) {
        var n = parseInt(digits, 10);
        if (n > maxNo) maxNo = n;
      }
    }
  }
  return maxNo + 1;
}

function formatCardNo_(num) {
  var s = String(parseInt(num, 10) || 1);
  while (s.length < 4) s = '0' + s;
  return '#' + s;
}

function normalizeRole_(raw) {
  var r = normalizeTR_(raw);
  if (r.indexOf('konusmaci') !== -1 || r.indexOf('speaker') !== -1) return 'Konuşmacı';
  if (r.indexOf('sponsor') !== -1) return 'Sponsor';
  if (r.indexOf('vip') !== -1 || r.indexOf('protokol') !== -1) return 'VIP';
  return 'Katılımcı';
}

function assignDesk_(cardNo, roleRaw) {
  var role = normalizeRole_(roleRaw);
  if (role !== 'Katılımcı') return 'VIP Masası';
  var count = Math.max(1, parseInt(CONFIG.DESK_COUNT, 10) || 4);
  return 'Masa ' + (((cardNo - 1) % count) + 1);
}

function maskId_(id) {
  var s = String(id || '').trim();
  if (s.length <= 4) return '****';
  var stars = '';
  for (var i = 0; i < s.length - 4; i++) stars += '*';
  return s.slice(0, 2) + stars + s.slice(-2);
}

function buildBiletUrl_(baseUrl, attObj) {
  var base = String(baseUrl || '').trim();
  if (!base) return '';
  var bytes = Utilities.newBlob(JSON.stringify(attObj)).getBytes();
  var b64url = Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
  var sep = base.indexOf('?') !== -1 ? '&' : '?';
  return base + sep + 'd=' + b64url;
}

function sendQrTicketEmail_(toEmail, name, token, desk, cardLabel, maskedId, biletUrl) {
  var safeName = escapeHtml_(name || 'Katılımcımız');
  var safeToken = escapeHtml_(token);
  var safeDesk = escapeHtml_(desk);
  var safeCard = escapeHtml_(cardLabel);
  var safeMasked = escapeHtml_(maskedId);
  var subject = '[' + CONFIG.EVENT_NAME + '] Kişiye Özel QR Giriş Kartınız';

  var inlineImages = null;
  var qrImgHtml = '';
  try {
    var qrApiUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=' + encodeURIComponent(token);
    var resp = UrlFetchApp.fetch(qrApiUrl, { muteHttpExceptions: true });
    if (resp && resp.getResponseCode() === 200) {
      var blob = resp.getBlob().setName('datum-qr.png');
      inlineImages = { qrImg: blob };
      qrImgHtml =
        '<div style="text-align:center;margin:18px 0;">' +
          '<img src="cid:qrImg" alt="DATUM QR Giriş Kodu" width="220" height="220" style="border:3px solid #0f172a;border-radius:12px;padding:8px;background:#ffffff;" />' +
        '</div>';
    }
  } catch (qrErr) {}

  var biletBtnHtml = biletUrl
    ? '<p style="text-align:center;margin:18px 0;"><a href="' + escapeHtml_(biletUrl) + '" style="background:#4338ca;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;display:inline-block;">Dijital Giriş Kartını Aç / Yazdır</a></p>'
    : '';

  var htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.55;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">' +
      '<div style="background:#1e1b4b;color:#ffffff;padding:18px 20px;">' +
        '<div style="font-size:11px;letter-spacing:0.08em;color:#c7d2fe;font-weight:bold;">' + escapeHtml_(CONFIG.ORGANIZER_NAME) + '</div>' +
        '<h2 style="margin:4px 0 0;font-size:20px;">' + escapeHtml_(CONFIG.EVENT_NAME) + '</h2>' +
      '</div>' +
      '<div style="padding:20px;">' +
        '<p>Merhaba <strong>' + safeName + '</strong>,</p>' +
        '<p>Kaydınız onaylandı. Aşağıdaki kişiye özel QR kodunuz <strong>1. ve 2. gün</strong> girişlerinde geçerlidir.</p>' +
        qrImgHtml +
        '<div style="text-align:center;margin:10px 0 16px;">' +
          '<span style="font-family:monospace;font-size:16px;font-weight:bold;background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 14px;border-radius:8px;">' + safeToken + '</span>' +
        '</div>' +
        '<div style="background:#fef3c7;border:2px solid #f59e0b;border-radius:12px;padding:12px 14px;text-align:center;margin:14px 0;">' +
          '<div style="font-size:11px;font-weight:bold;color:#92400e;">YAKA KARTI TESLİM NOKTANIZ</div>' +
          '<div style="font-size:22px;font-weight:bold;color:#78350f;margin-top:2px;">' + safeDesk + ' · ' + safeCard + '</div>' +
        '</div>' +
        biletBtnHtml +
        '<ol style="font-size:13px;color:#334155;padding-left:18px;">' +
          '<li><strong>Dış Kapı:</strong> Kimliğiniz (<code>' + safeMasked + '</code>) ile birlikte bu QR kodu gösterin.</li>' +
          '<li><strong>Bina Girişi:</strong> Doğrudan <strong>' + safeDesk + '</strong> masasına geçip <strong>' + safeCard + '</strong> numaralı yaka kartınızı alın.</li>' +
          '<li><strong>2. Gün:</strong> Yaka kartınızı ve aynı QR kodu 2. gün girişinde tekrar kullanın.</li>' +
        '</ol>' +
        '<p style="font-size:12px;color:#64748b;margin-top:16px;">İpucu: Kapıda internet beklemeden hızlı geçiş için QR kodun ekran görüntüsünü alabilirsiniz.</p>' +
      '</div>' +
    '</div>';

  var textBody =
    'Merhaba ' + (name || 'Katılımcımız') + ',\n\n' +
    CONFIG.EVENT_NAME + ' kaydınız onaylandı.\n' +
    'Giriş Kodunuz (1. & 2. Gün): ' + token + '\n' +
    'Yaka Kartı Noktanız: ' + desk + ' · ' + cardLabel + '\n' +
    (biletUrl ? ('Dijital Bilet Linki: ' + biletUrl + '\n') : '') +
    '\nDış kapıda kimliğiniz ve QR kodunuzu hazır tutunuz.\n' + CONFIG.ORGANIZER_NAME;

  var opts = { htmlBody: htmlBody };
  if (inlineImages) opts.inlineImages = inlineImages;
  if (CONFIG.REPLY_TO_EMAIL) opts.replyTo = CONFIG.REPLY_TO_EMAIL;
  MailApp.sendEmail(toEmail, subject, textBody, opts);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findDuplicateTcRow_(sheet, idxTc, cleanTc, currentRow) {
  if (!idxTc || !cleanTc || currentRow <= 2) return null;
  var vals = sheet.getRange(2, idxTc, currentRow - 2, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    var rNum = i + 2;
    var other = String(vals[i][0] === null || vals[i][0] === undefined ? '' : vals[i][0]).trim();
    if (other === cleanTc) return rNum;
  }
  return null;
}

function getEditUrlForRow_(ss, sheet, rowNum, email) {
  var formUrl = '';
  try {
    formUrl = ss.getFormUrl() || sheet.getFormUrl() || '';
    if (!formUrl) return '';
    var form = FormApp.openByUrl(formUrl);
    var responses = form.getResponses();
    var rowTs = sheet.getRange(rowNum, 1).getValue();
    var rowTsMs = (rowTs instanceof Date) ? rowTs.getTime() : 0;
    var targetEmail = String(email || '').toLowerCase();

    for (var i = responses.length - 1; i >= 0; i--) {
      var resp = responses[i];
      var respEmail = '';
      try { respEmail = String(resp.getRespondentEmail() || '').toLowerCase(); } catch (e0) {}
      var tsMatch = rowTsMs && Math.abs(resp.getTimestamp().getTime() - rowTsMs) < 120000;
      if (tsMatch || (targetEmail && respEmail === targetEmail)) {
        return resp.getEditResponseUrl() || formUrl;
      }
      if (!tsMatch && targetEmail) {
        var itemResps = resp.getItemResponses();
        for (var j = 0; j < itemResps.length; j++) {
          if (String(itemResps[j].getResponse() || '').trim().toLowerCase() === targetEmail) {
            return resp.getEditResponseUrl() || formUrl;
          }
        }
      }
    }
  } catch (err) {}
  return formUrl;
}

function normalizeTR_(str) {
  if (!str) return '';
  return String(str)
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

var EMAIL_TYPO_DOMAINS_ = {
  'gmail.con': 1, 'gmail.co': 1, 'gmail.cm': 1, 'gmail.om': 1, 'gmail.cmo': 1,
  'gmial.com': 1, 'gmal.com': 1, 'gamil.com': 1, 'gnail.com': 1, 'gmai.com': 1, 'gmaill.com': 1,
  'hotmail.con': 1, 'hotmail.co': 1, 'hotmal.com': 1, 'hotmial.com': 1, 'hotamil.com': 1,
  'outlook.con': 1, 'outlok.com': 1, 'outllok.com': 1,
  'icloud.con': 1, 'icoud.com': 1, 'yahoo.con': 1, 'yaho.com': 1
};
var DISPOSABLE_DOMAINS_ = {
  'mailinator.com': 1, 'tempmail.com': 1, 'temp-mail.org': 1, '10minutemail.com': 1,
  'guerrillamail.com': 1, 'yopmail.com': 1, 'trashmail.com': 1, 'fakeinbox.com': 1, 'getnada.com': 1
};

function isValidEmail_(raw) {
  var email = String(raw || '').trim();
  if (!email || email.length > 254) return false;
  if (/[^\x21-\x7E]/.test(email)) return false;
  var parts = email.split('@');
  if (parts.length !== 2) return false;
  var local = parts[0];
  var domain = parts[1].toLowerCase();
  if (!local || local.length > 64) return false;
  if (!/^[a-zA-Z0-9._%+-]+$/.test(local)) return false;
  if (local.charAt(0) === '.' || local.charAt(local.length - 1) === '.' || local.indexOf('..') !== -1) return false;
  if (!domain || domain.length > 253 || domain.indexOf('.') === -1 || domain.indexOf('..') !== -1) return false;
  var labels = domain.split('.');
  for (var i = 0; i < labels.length; i++) {
    var lb = labels[i];
    if (!/^[a-z0-9-]+$/.test(lb) || lb.charAt(0) === '-' || lb.charAt(lb.length - 1) === '-') return false;
  }
  var tld = labels[labels.length - 1];
  if (!/^[a-z]{2,}$/.test(tld)) return false;
  if (EMAIL_TYPO_DOMAINS_[domain] || DISPOSABLE_DOMAINS_[domain]) return false;
  if (/\.(edu|com|org|net|gov)\.rt$/.test(domain)) return false;
  return true;
}

function escapeHtml_(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimeNow_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Istanbul', 'HH:mm');
}

function formatDateTimeNow_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Istanbul', 'dd.MM.yyyy HH:mm:ss');
}

/* ---------- Hibrit Firebase <-> Google Sheets Köprüsü ---------- */

function fbUrl_(path) {
  var base = String(CONFIG.FIREBASE_DB_URL || '').trim().replace(/\/+$/, '');
  if (!base) {
    throw new Error('CONFIG.FIREBASE_DB_URL boş! Firebase Realtime Database adresinizi girip kaydedin.');
  }
  var url = base + '/datum_v1' + path + '.json';
  var auth = String(CONFIG.FIREBASE_AUTH || '').trim();
  if (auth) {
    url += (url.indexOf('?') !== -1 ? '&' : '?') + 'auth=' + encodeURIComponent(auth);
  }
  return url;
}

function fbRequest_(path, method, bodyObj) {
  var opts = {
    method: String(method || 'GET').toLowerCase(),
    muteHttpExceptions: true
  };
  if (bodyObj !== undefined) {
    opts.contentType = 'application/json';
    opts.payload = JSON.stringify(bodyObj);
  }
  var resp = UrlFetchApp.fetch(fbUrl_(path), opts);
  var code = resp.getResponseCode();
  var text = resp.getContentText() || '';
  if (code >= 400) {
    throw new Error('Firebase HTTP ' + code + ': ' + text.slice(0, 180));
  }
  if (!text || text === 'null') return null;
  return JSON.parse(text);
}

function sha256Prefix_(raw) {
  var clean = String(raw || '').trim();
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'DATUM26:' + clean, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < Math.min(8, bytes.length); i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    if (h.length < 2) h = '0' + h;
    hex += h;
  }
  return hex;
}

function formatIsoToClock_(iso) {
  if (!iso) return '';
  try {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return Utilities.formatDate(d, Session.getScriptTimeZone() || 'Europe/Istanbul', 'HH:mm:ss');
  } catch (e) {
    return '';
  }
}

function ensureCheckinColumns_(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  function findExact(title) {
    var target = normalizeTR_(title);
    for (var i = 0; i < headers.length; i++) {
      if (normalizeTR_(headers[i]) === target) return i + 1;
    }
    return 0;
  }

  function ensureCol(title) {
    var idx = findExact(title);
    if (idx) return idx;
    lastCol++;
    sheet.getRange(1, lastCol).setValue(title).setFontWeight('bold');
    headers.push(title);
    return lastCol;
  }

  var idxD1Status = ensureCol('1. Gün Durum');
  var idxD1Gate = ensureCol('1. Gün Dış Kapı');
  var idxD1Bld = ensureCol('1. Gün Bina');
  var idxD2Status = ensureCol('2. Gün Durum');
  var idxD2Gate = ensureCol('2. Gün Dış Kapı');
  var idxD2Bld = ensureCol('2. Gün Bina');
  var idxBadge = ensureCol('Yaka Kartı');

  var contiguous = (
    idxD1Gate === idxD1Status + 1 &&
    idxD1Bld === idxD1Status + 2 &&
    idxD2Status === idxD1Status + 3 &&
    idxD2Gate === idxD1Status + 4 &&
    idxD2Bld === idxD1Status + 5 &&
    idxBadge === idxD1Status + 6
  );

  // Renklendirmeyi Apps Script yerine Google Sheets Koşullu Biçimlendirme ile yap (3 kat daha hızlı)
  try {
    var existingRules = sheet.getConditionalFormatRules() || [];
    var alreadyConfigured = false;
    for (var r = 0; r < existingRules.length; r++) {
      var bc = existingRules[r].getBooleanCondition();
      if (bc && bc.getCriteriaValues && String(bc.getCriteriaValues()[0] || '') === 'SARI') {
        alreadyConfigured = true;
        break;
      }
    }
    if (!alreadyConfigured && typeof SpreadsheetApp.newConditionalFormatRule === 'function') {
      var targetRanges = [
        sheet.getRange(2, idxD1Status, 2500, 1),
        sheet.getRange(2, idxD2Status, 2500, 1),
        sheet.getRange(2, idxBadge, 2500, 1)
      ];
      var ruleYellow = SpreadsheetApp.newConditionalFormatRule()
        .whenTextStartsWith('SARI')
        .setBackground('#fef3c7')
        .setFontColor('#92400e')
        .setBold(true)
        .setRanges([targetRanges[0], targetRanges[1]])
        .build();
      var ruleGreen = SpreadsheetApp.newConditionalFormatRule()
        .whenTextStartsWith('YEŞİL')
        .setBackground('#d1fae5')
        .setFontColor('#065f46')
        .setBold(true)
        .setRanges([targetRanges[0], targetRanges[1]])
        .build();
      var ruleBadge = SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('Teslim Edildi')
        .setBackground('#d1fae5')
        .setFontColor('#065f46')
        .setBold(true)
        .setRanges([targetRanges[2]])
        .build();
      existingRules.push(ruleYellow, ruleGreen, ruleBadge);
      sheet.setConditionalFormatRules(existingRules);
    }
  } catch (cfErr) {}

  return {
    contiguous: contiguous,
    firstCol: idxD1Status,
    idxD1Status: idxD1Status,
    idxD1Gate: idxD1Gate,
    idxD1Bld: idxD1Bld,
    idxD2Status: idxD2Status,
    idxD2Gate: idxD2Gate,
    idxD2Bld: idxD2Bld,
    idxBadge: idxBadge
  };
}

function buildFirebaseAttendeeObj_(token, name, maskedTc, tcHash, email, org, role, desk, cardNo, existing) {
  var emptyDay = { status: 'pending', gateAt: null, gateBy: null, buildingAt: null, buildingBy: null, anomaly: null };
  var ex = existing || {};
  return {
    token: token,
    name: name,
    maskedTc: maskedTc,
    tcHash: tcHash,
    email: email,
    org: org,
    role: role,
    desk: desk,
    cardNo: cardNo,
    badgeDelivered: !!ex.badgeDelivered,
    badgeDeliveredAt: ex.badgeDeliveredAt || null,
    badgeDeliveredBy: ex.badgeDeliveredBy || null,
    day1: ex.day1 || emptyDay,
    day2: ex.day2 || { status: 'pending', gateAt: null, gateBy: null, buildingAt: null, buildingBy: null, anomaly: null }
  };
}

function firebaseeAktar() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  var meta = ensureMeta_(sheet);
  ensureCheckinColumns_(sheet);

  var existingMap = fbRequest_('/attendees', 'GET') || {};
  var patchMap = {};
  var count = 0;
  var removedCount = 0;

  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var allVals = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
    for (var i = 0; i < allVals.length; i++) {
      var rowNum = i + 2;
      var rowVals = allVals[i];
      var statusVal = String(rowVals[meta.idxStatus - 1] || '').trim();
      if (statusVal.indexOf('GEÇERLİ') !== 0) continue;

      var name = extractName_(rowVals, meta);
      if (!name) continue;

      var cleanId = meta.idxTc ? String(rowVals[meta.idxTc - 1] || '').trim() : '';
      var email = meta.idxEmail ? String(rowVals[meta.idxEmail - 1] || '').trim() : '';
      var roleRaw = meta.idxRole ? String(rowVals[meta.idxRole - 1] || '').trim() : 'Katılımcı';
      var orgVal = meta.idxOrg ? String(rowVals[meta.idxOrg - 1] || '').trim() : '';

      var token = String(rowVals[meta.idxToken - 1] || '').trim();
      if (!token) {
        token = generateUniqueToken_(sheet, meta.idxToken);
        sheet.getRange(rowNum, meta.idxToken).setValue(token);
        rowVals[meta.idxToken - 1] = token;
      }

      var rawCard = String(rowVals[meta.idxCardNo - 1] || '').replace(/\D/g, '');
      var cardNo = rawCard ? parseInt(rawCard, 10) : getNextCardNo_(sheet, meta.idxCardNo);
      if (!rawCard) {
        sheet.getRange(rowNum, meta.idxCardNo).setValue(formatCardNo_(cardNo));
        rowVals[meta.idxCardNo - 1] = formatCardNo_(cardNo);
      }

      var desk = String(rowVals[meta.idxDesk - 1] || '').trim();
      if (!desk) {
        desk = assignDesk_(cardNo, roleRaw);
        sheet.getRange(rowNum, meta.idxDesk).setValue(desk);
      }

      patchMap[token] = buildFirebaseAttendeeObj_(
        token,
        name,
        maskId_(cleanId),
        sha256Prefix_(cleanId || name + rowNum),
        email,
        orgVal,
        normalizeRole_(roleRaw),
        desk,
        cardNo,
        existingMap[token]
      );
      count++;
    }
  }

  // E-Tablodan silinen kayıtların eski token'larını Firebase'den temizle
  var existingTokens = Object.keys(existingMap);
  for (var eIdx = 0; eIdx < existingTokens.length; eIdx++) {
    var oldTok = existingTokens[eIdx];
    if (!patchMap[oldTok]) {
      patchMap[oldTok] = null;
      removedCount++;
    }
  }

  if (count > 0 || removedCount > 0) {
    fbRequest_('/attendees', 'PATCH', patchMap);
  }

  Logger.log('Firebase Aktarımı Tamamlandı: ' + count + ' katılımcı aktarıldı, ' + removedCount + ' silinen kayıt temizlendi.');
  try {
    SpreadsheetApp.getUi().alert(
      'Firebase Aktarımı Tamamlandı',
      count + ' geçerli katılımcı maskeli TC ile Firebase\'e aktarıldı.\n' +
      removedCount + ' silinen kayıt Firebase\'den temizlendi.\nMevcut Sarı/Yeşil giriş kayıtları korundu.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

function firebasedenSheetseYaz() {
  var ss = getSpreadsheet_();
  var sheet = getResponseSheet_(ss, null);
  var meta = ensureMeta_(sheet);
  var chk = ensureCheckinColumns_(sheet);

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var fbMap = fbRequest_('/attendees', 'GET') || {};
  var numRows = lastRow - 1;
  var tokenVals = sheet.getRange(2, meta.idxToken, numRows, 1).getValues();

  function statusText(dayObj) {
    var st = (dayObj && dayObj.status) || 'pending';
    if (st === 'green') return 'YEŞİL (Binada)';
    if (st === 'yellow') return 'SARI (Kampüste)';
    return 'BEKLİYOR';
  }

  var matrix = [];
  var summary = { d1Y: 0, d1G: 0, d2Y: 0, d2G: 0, badges: 0 };

  for (var i = 0; i < numRows; i++) {
    var tok = String(tokenVals[i][0] || '').trim();
    var att = tok ? fbMap[tok] : null;
    if (!att) {
      matrix.push(['', '', '', '', '', '', '']);
      continue;
    }

    var d1 = att.day1 || {};
    var d2 = att.day2 || {};
    if (d1.status === 'yellow') summary.d1Y++;
    else if (d1.status === 'green') summary.d1G++;
    if (d2.status === 'yellow') summary.d2Y++;
    else if (d2.status === 'green') summary.d2G++;
    if (att.badgeDelivered) summary.badges++;

    matrix.push([
      statusText(d1),
      formatIsoToClock_(d1.gateAt),
      formatIsoToClock_(d1.buildingAt),
      statusText(d2),
      formatIsoToClock_(d2.gateAt),
      formatIsoToClock_(d2.buildingAt),
      att.badgeDelivered ? 'Teslim Edildi' : 'Bekliyor'
    ]);
  }

  if (chk.contiguous) {
    sheet.getRange(2, chk.firstCol, numRows, 7).setValues(matrix);
  } else {
    var colIndexes = [chk.idxD1Status, chk.idxD1Gate, chk.idxD1Bld, chk.idxD2Status, chk.idxD2Gate, chk.idxD2Bld, chk.idxBadge];
    for (var c = 0; c < 7; c++) {
      var colVec = [];
      for (var r = 0; r < numRows; r++) colVec.push([matrix[r][c]]);
      sheet.getRange(2, colIndexes[c], numRows, 1).setValues(colVec);
    }
  }

  Logger.log(
    'E-Tablo Güncellendi — 1.Gün Sarı:' + summary.d1Y + ' Yeşil:' + summary.d1G +
    ' | 2.Gün Sarı:' + summary.d2Y + ' Yeşil:' + summary.d2G +
    ' | Kart Teslim:' + summary.badges
  );
}

function canliSenkronBaslat() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'firebasedenSheetseYaz') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  ScriptApp.newTrigger('firebasedenSheetseYaz')
    .timeBased()
    .everyMinutes(1)
    .create();

  firebasedenSheetseYaz();
  Logger.log('Canlı Senkron Başlatıldı: Firebase verileri her 1 dakikada bir Google Sheets\'e işlenecek.');

  try {
    SpreadsheetApp.getUi().alert(
      'Canlı Senkron Başlatıldı',
      'Firebase\'deki Sarı/Yeşil kapı girişleri her 1 dakikada bir otomatik olarak bu tabloya yazılacak.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

function canliSenkronDurdur() {
  var removed = 0;
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'firebasedenSheetseYaz') {
      ScriptApp.deleteTrigger(triggers[i]);
      removed++;
    }
  }
  Logger.log('Canlı Senkron Durduruldu (' + removed + ' zamanlayıcı kaldırıldı).');
  try {
    SpreadsheetApp.getUi().alert(
      'Canlı Senkron Durduruldu',
      'Otomatik 1 dakikalık e-tablo senkronizasyonu durduruldu.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}
