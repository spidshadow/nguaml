/* ==========================================================
   CẤU HÌNH CHUNG - đây là file duy nhất bạn cần sửa để cài đặt site.
   ========================================================== */
window.SITE = {
  // Tên hiển thị ở góc trái trên cùng và ở chân trang
  name: 'Góc nhỏ',

  // TMDB API key: đăng ký miễn phí tại https://www.themoviedb.org/settings/api
  // Dán "API Key" (chuỗi 32 ký tự) hoặc "API Read Access Token" (chuỗi dài bắt đầu bằng eyJ) vào giữa hai dấu nháy.
  // Key này chỉ cho phép đọc dữ liệu phim công khai, dán vào web tĩnh là chuyện bình thường.
  tmdbKey: 'DAN_API_KEY_TMDB_VAO_DAY',

  // Ngôn ngữ dữ liệu phim lấy về (vi-VN = tiếng Việt, en-US = tiếng Anh)
  tmdbLanguage: 'vi-VN',

  // true: hiện dòng nhắc cài đặt khi thiếu API key hoặc lỗi dữ liệu.
  // Cài xong xuôi thì đổi thành false.
  showSetupHints: true
};
