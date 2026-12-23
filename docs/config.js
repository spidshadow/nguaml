// Điền khoá công khai VAPID (lấy ở setup.html) vào đây, rồi commit.
window.APP_CONFIG = {
  VAPID_PUBLIC_KEY: "BMURRLeEmnurD7SoqK5yc3Ui97FtZ5M7q51oroAa2Ei2O7T_VZRH7_tBo-ZO9kX9SijSSdd1_hTOXYbUyLk6gT0",
  // Link Apps Script (phần /macros/s/<id>/exec) của sheet phim và tủ truyện. SpiD đồng ý để công khai trên repo (23/12).
  // Có giá trị thì mọi máy tự dùng, không phải nhập lại trên từng trình duyệt.
  PHIM_SHEET: "AKfycbwUXCpsHE6oQNTYEJ95HUSumhREhq9UVhdclmQfxl7fBp48EGKVIZRPiKqf9j2eaEZXDA",
  TRUYEN_SYNC: "AKfycbxRENHUh1eherE3l2ZdHNaFOHWECPmBjUkXhOGC4jCpLJkRgH3hptEarLw0MyVU0lLlwA"
};
// Tủ truyện (spidshadow.github.io/manga) chung trình duyệt với app này: máy nào chưa nối thì nối sẵn.
(function () {
  try {
    var t = window.APP_CONFIG.TRUYEN_SYNC;
    if (t && !JSON.parse(localStorage.getItem("manga-sync-gas") || "null")) localStorage.setItem("manga-sync-gas", JSON.stringify(t));
  } catch (e) {}
})();
