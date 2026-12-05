/**
 * VOCA TRAIN ♥ — mã chạy trong Google Sheet (Apps Script)
 * - Mỗi trang tính (tab) là một bộ thẻ. Tab có tên bắt đầu bằng "_" sẽ bị bỏ qua.
 * - Tab "_tiendo" và "_nhatky" do web tự tạo để lưu tiến độ. Đừng sửa tay.
 * Cách cài: xem README.md, phần "Bước 2".
 */

var PROGRESS = '_tiendo';
var LOG = '_nhatky';
var P_HEAD = ['id', 'deck', 'ease', 'interval', 'reps', 'lapses', 'due', 'updated', 'state', 'S', 'D', 'step', 'last'];
var L_HEAD = ['date', 'deck', 'new', 'reviews'];
var AUDIO_FOLDER = 'ID_THU_MUC_AUDIO'; // dán ID thư mục audio trên Drive vào đây

function doGet(e) {
  if (e && e.parameter && e.parameter.audio) return audioFile(e.parameter.audio);
  var ss = SpreadsheetApp.getActive();
  var decks = [];
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (name.charAt(0) === '_' || sh.isSheetHidden()) return;
    decks.push({ id: sh.getSheetId(), name: name, rows: readDeck(sh) }); // id không đổi khi đổi tên tab
  });
  return json({
    ok: true,
    decks: decks,
    progress: readTable(sheet(PROGRESS, P_HEAD)),
    log: readTable(sheet(LOG, L_HEAD))
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.progress && body.progress.length) upsertProgress(body.progress);
    if (body.log && body.log.length) addLog(body.log);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* Đọc một bộ thẻ. Hỗ trợ ô dùng =IMAGE("link") và ảnh chèn trong ô. */
function readDeck(sh) {
  var range = sh.getDataRange();
  var shown = range.getDisplayValues();
  var formulas = range.getFormulas();
  var values = range.getValues();
  return shown.map(function (row, r) {
    return row.map(function (cell, c) {
      var f = formulas[r][c];
      var m = f && f.match(/^=IMAGE\(\s*"([^"]+)"/i);
      if (m) return m[1];
      var v = values[r][c];
      if (v && typeof v === 'object' && v.getContentUrl) {
        try { return v.getContentUrl() || ''; } catch (err) { return ''; }
      }
      return cell;
    });
  }).filter(function (row) { return row.join('').trim() !== ''; });
}

function sheet(name, head) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.hideSheet();
  }
  return sh;
}

function readTable(sh) {
  var v = sh.getDataRange().getValues();
  var head = v.shift();
  return v.map(function (row) {
    var o = {};
    head.forEach(function (h, i) { o[h] = row[i]; });
    return o;
  });
}

function upsertProgress(items) {
  var sh = sheet(PROGRESS, P_HEAD);
  var data = sh.getDataRange().getValues();
  // Bảng cũ ít cột hơn: thêm cột mới cho đủ
  data[0] = P_HEAD.slice();
  for (var j = 1; j < data.length; j++) while (data[j].length < P_HEAD.length) data[j].push('');
  var index = {};
  for (var i = 1; i < data.length; i++) index[data[i][0]] = i;
  items.forEach(function (p) {
    var row = P_HEAD.map(function (h) { return p[h] === undefined ? '' : p[h]; });
    var at = index[p.id];
    if (at === undefined) { index[p.id] = data.length; data.push(row); }
    else if (Number(data[at][7]) <= Number(p.updated)) data[at] = row;
  });
  sh.getRange(1, 1, data.length, P_HEAD.length).setValues(data);
}

function addLog(items) {
  var sh = sheet(LOG, L_HEAD);
  var data = sh.getDataRange().getValues();
  var index = {};
  for (var i = 1; i < data.length; i++) index[data[i][0] + '|' + data[i][1]] = i;
  items.forEach(function (l) {
    var key = l.date + '|' + l.deck;
    var at = index[key];
    if (at === undefined) { index[key] = data.length; data.push([l.date, l.deck, l.new || 0, l.reviews || 0]); }
    else { data[at][2] = Number(data[at][2]) + (l.new || 0); data[at][3] = Number(data[at][3]) + (l.reviews || 0); }
  });
  var range = sh.getRange(1, 1, data.length, L_HEAD.length);
  range.setNumberFormat('@'); // giữ ngày ở dạng chữ yyyy-mm-dd
  range.setValues(data);
}

/* Trả file âm thanh (chỉ file nằm trong thư mục AUDIO_FOLDER) dưới dạng base64. */
function audioFile(id) {
  try {
    var file = DriveApp.getFileById(id);
    var ok = false, parents = file.getParents();
    while (parents.hasNext()) if (parents.next().getId() === AUDIO_FOLDER) ok = true;
    if (!ok) return json({ ok: false, error: 'File không nằm trong thư mục audio' });
    var blob = file.getBlob();
    return json({ ok: true, mime: blob.getContentType() || 'audio/mpeg', data: Utilities.base64Encode(blob.getBytes()) });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
