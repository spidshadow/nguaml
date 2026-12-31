/** @OnlyCurrentDoc */
// Đồng bộ trang Điện ảnh phiêu lưu ký (app Ngựa ml) với sheet này.
// Dán toàn bộ vào Tiện ích mở rộng > Apps Script của chính sheet, rồi Triển khai > Ứng dụng web
// (Thực thi với tư cách: Tôi, Ai có quyền truy cập: Bất kỳ ai). Dữ liệu chỉ nằm trong sheet của bạn.
var TAB = '2026', FIRST = 3; // tab phim mặc định và dòng dữ liệu đầu tiên (dòng 2 là tiêu đề)
// Mỗi năm một tab (2026, 2027...). Không gửi năm thì dùng 2026 như trước, để trang cũ đọc sheet này vẫn y nguyên.
var YR = TAB;
function year_(y) { y = String(y || '').trim(); return /^20\d\d$/.test(y) ? y : TAB; }
function sh_() {
  var ss = SpreadsheetApp.getActive(), s = ss.getSheetByName(YR);
  if (!s && Number(YR) > Number(TAB) && Number(YR) <= new Date().getFullYear() + 1) {
    // Tab năm mới: chép tab 2026 để giữ tiêu đề và định dạng, rồi xoá phần phim.
    s = ss.getSheetByName(TAB).copyTo(ss).setName(YR);
    if (s.getLastRow() >= FIRST) s.getRange(FIRST, 1, s.getLastRow() - FIRST + 1, s.getLastColumn()).clearContent();
  }
  return s;
}
function years_() {
  return SpreadsheetApp.getActive().getSheets().map(function (x) { return x.getName(); })
    .filter(function (n) { return /^20\d\d$/.test(n); }).sort();
}
function rows_() {
  var s = sh_();
  if (!s) return [];
  var n = s.getLastRow();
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
// Tab "Gợi ý": trạng thái phim gợi ý và wishlist (chua / da / khong / bo), tự tạo khi ghi lần đầu.
var GTAB = 'Gợi ý';
function gsh_(make) {
  var ss = SpreadsheetApp.getActive(), g = ss.getSheetByName(GTAB);
  if (!g && make) { g = ss.insertSheet(GTAB); g.getRange(1, 1, 1, 6).setValues([['Tên phim', 'Năm', 'Trạng thái', 'Ghi chú', 'Nguồn', 'Cập nhật']]); g.setFrozenRows(1); }
  return g;
}
function goiy_() {
  var g = gsh_(false); if (!g || g.getLastRow() < 2) return [];
  return g.getRange(2, 1, g.getLastRow() - 1, 5).getDisplayValues().map(function (r, i) {
    return { row: i + 2, title: String(r[0]).trim(), year: String(r[1]).trim(), status: String(r[2]).trim(), note: String(r[3]).trim(), src: String(r[4]).trim() };
  }).filter(function (x) { return x.title; });
}
function gkey_(t, y) { return String(t).trim().toLowerCase() + '|' + String(y || '').trim(); }
function setGoiy_(o) {
  var st = { chua: 1, da: 1, khong: 1, bo: 1 }[o.status] ? o.status : 'chua';
  var g = gsh_(true), k = gkey_(o.title, o.year), x = goiy_().filter(function (r) { return gkey_(r.title, r.year) === k; })[0];
  var row = x ? x.row : Math.max(2, g.getLastRow() + 1);
  g.getRange(row, 1, 1, 6).setValues([[clean_(o.title).slice(0, 200), clean_(o.year).slice(0, 4), st, clean_(o.note || (x && x.note) || '').slice(0, 300),
    clean_(o.src || (x && x.src) || 'goi-y').slice(0, 20), new Date()]]);
}
function res_() { return out_({ ok: true, year: YR, years: years_(), rows: rows_(), goiy: goiy_() }); }
function doGet(e) { YR = year_(e && e.parameter && e.parameter.year); return res_(); }
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var b = {};
    try { b = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (err) {}
    YR = year_(b.year);
    var s = sh_(), rs = rows_(), sc;
    if (b.goiy && b.goiy.title) {
      (Array.isArray(b.goiy) ? b.goiy : [b.goiy]).forEach(setGoiy_);
      return res_();
    }
    if (Array.isArray(b.goiy)) { b.goiy.forEach(function (o) { if (o && o.title) setGoiy_(o); }); return res_(); }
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
    return res_();
  } finally { lock.releaseLock(); }
}
