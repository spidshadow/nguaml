/** @OnlyCurrentDoc */
// Đồng bộ trang Điện ảnh phiêu lưu ký (app Ngựa ml) với sheet này.
// Dán toàn bộ vào Tiện ích mở rộng > Apps Script của chính sheet, rồi Triển khai > Ứng dụng web
// (Thực thi với tư cách: Tôi, Ai có quyền truy cập: Bất kỳ ai). Dữ liệu chỉ nằm trong sheet của bạn.
var TAB = '2026', FIRST = 3; // tab phim và dòng dữ liệu đầu tiên (dòng 2 là tiêu đề)
function sh_() { return SpreadsheetApp.getActive().getSheetByName(TAB); }
function rows_() {
  var s = sh_(), n = s.getLastRow();
  if (n < FIRST) return [];
  var d = s.getRange(FIRST, 4, n - FIRST + 1, 1).getDisplayValues(); // điểm như đang hiện (7.5 có thể bị lưu thành ngày)
  return s.getRange(FIRST, 1, n - FIRST + 1, 9).getValues().map(function (r, i) {
    var sc = String(d[i][0]).replace(',', '.').trim();
    return { row: FIRST + i, stt: Number(r[0]) || 0, title: String(r[1]).trim(), year: String(r[2]).trim(),
      score: sc === '' || isNaN(Number(sc)) ? null : Number(sc), director: String(r[4]).trim(),
      country: String(r[5]).trim(), genre: String(r[6]).trim(), review: String(r[8]).trim() };
  }).filter(function (x) { return x.title; });
}
function clean_(v) { return String(v == null ? '' : v).slice(0, 5000).replace(/^[=+\-@]/, "'$&"); }
// Ghi điểm dạng số (cột điểm đang để định dạng ngày nên 9 hiện thành 8.1)
function num_(c, sc) { c.setNumberFormat(sc % 1 ? '0.0' : '0').setValue(sc); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, rows: rows_() }); }
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var b = {};
    try { b = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (err) {}
    var s = sh_(), rs = rows_(), sc;
    if (b.add && b.add.title) {
      var a = b.add; sc = Number(a.score);
      if (isNaN(sc) || sc < 0 || sc > 10) return out_({ ok: false, err: 'score' });
      var stt = 0, row = FIRST;
      rs.forEach(function (x) { stt = Math.max(stt, x.stt); row = Math.max(row, x.row + 1); });
      s.getRange(row, 1, 1, 5).setValues([[stt + 1, clean_(a.title), clean_(a.year), sc, clean_(a.director)]]);
      num_(s.getRange(row, 4), sc);
      if (a.review) s.getRange(row, 9).setValue(clean_(a.review));
    } else if (b.update && b.update.stt) {
      var u = b.update, x = rs.filter(function (r) { return r.stt === Number(u.stt); })[0];
      sc = Number(u.score);
      if (x && !isNaN(sc) && sc >= 0 && sc <= 10) {
        num_(s.getRange(x.row, 4), sc);
        if (u.year) s.getRange(x.row, 3).setValue(clean_(u.year));
        if (u.director) s.getRange(x.row, 5).setValue(clean_(u.director));
        s.getRange(x.row, 9).setValue(clean_(u.review));
      }
    }
    return out_({ ok: true, rows: rows_() });
  } finally { lock.releaseLock(); }
}
