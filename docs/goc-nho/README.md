# Góc nhỏ - web cá nhân

Đang chạy trong app Bản tin Ngựa ml, thư mục `docs/goc-nho/` (địa chỉ `.../nguaml/goc-nho/`).

**Cập nhật 14/12:** chưa có TMDB key thì poster tự lấy từ Wikipedia (không cần key; có thể thêm trường `"wiki": "Tên bài Wikipedia"` cho phim bị nhận nhầm). Có chế độ tối theo máy, giao diện điện thoại gọn hơn, nút lọc giữ nguyên chỗ khi dùng bàn phím.

Web tĩnh (HTML/CSS/JS thuần), không cần backend, không cần cài gì, deploy miễn phí.

## Cấu trúc trang

```
/                    Trang chủ (thư gửi + 3 mục + phim mới xem + yapping mới)
/cinema/             Điện ảnh phiêu lưu ký: danh sách phim, tìm kiếm, lọc thể loại, sắp xếp
/cinema/movie.html   Chi tiết một phim: điểm, review, thông tin từ TMDB
/cinema/add.html     Trang dành cho chủ site: tạo nhanh đoạn JSON khi thêm phim (không có link dẫn tới)
/portfolio/          Portfolio: danh sách dự án, lọc theo loại
/blog/               Yapping blog: danh sách bài
/blog/post.html      Một bài viết
```

## Cài đặt lần đầu (10 phút)

1. **Lấy TMDB API key (miễn phí):** đăng ký tại https://www.themoviedb.org, vào Settings, API, xin key loại Developer. Copy "API Key".
2. Mở `assets/js/config.js`, dán key vào `tmdbKey`, đổi `name` thành tên bạn muốn. Cài xong thì đặt `showSetupHints: false`.
3. Sửa lời chào trên trang chủ: mở `index.html`, tìm thẻ `<h1>` và dòng `lead` ngay dưới.
4. Xóa dữ liệu mẫu (xem bên dưới) và thêm nội dung thật.
5. Deploy (xem phần cuối).

## Thêm nội dung

### Thêm phim (cách nhanh)

1. Vào themoviedb.org, tìm phim, mở trang phim, copy link (dạng `.../movie/129-spirited-away`).
2. Mở `cinema/add.html` trên web của bạn, dán link, nhập điểm, ngày xem, review. Bấm "Tạo đoạn JSON".
3. Copy đoạn JSON, mở `data/movies.json`, dán ngay sau dấu `[` ở dòng đầu, lưu lại.

Poster, năm, thể loại, đạo diễn, thời lượng tự lấy từ TMDB. Muốn sửa tay thì thêm các trường `title`, `original_title`, `year`, `genres`, `poster`, `director`, `runtime` vào phim đó, dữ liệu bạn nhập sẽ được ưu tiên hơn TMDB.

Các trường của một phim:

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `tmdb` | có | ID phim trên TMDB |
| `type` | không | `"tv"` nếu là phim bộ, bỏ trống nếu là phim lẻ |
| `rating` | có | Điểm 0 đến 10, cho phép 8.5 |
| `watched` | nên có | Ngày xem, dạng `2026-11-10`. Danh sách xếp theo ngày này |
| `note` | không | Một dòng về lần xem (xem ở đâu, xem cùng ai) |
| `review` | không | Review. Dòng trống để xuống đoạn, `**đậm**`, `*nghiêng*` |

Lưu ý: JSON rất dễ lỗi vì dấu phẩy. Giữa hai phim phải có dấu phẩy, phim cuối cùng thì không. Nếu sai, trang sẽ hiện thông báo "bị lỗi cú pháp".

### Thêm dự án portfolio

Mở `data/projects.json`, thêm một khối như dự án mẫu. Ảnh thumbnail: bỏ file vào `assets/img/` rồi điền `"image": "assets/img/ten-anh.jpg"`. Nút lọc theo loại tự hiện khi có từ 2 giá trị `category` khác nhau.

### Thêm bài yapping

1. Tạo file `blog/posts/ten-bai.md` (tên viết thường, không dấu, nối bằng dấu gạch ngang) và viết nội dung.
2. Mở `data/posts.json`, thêm một khối với `slug` đúng bằng tên file không có đuôi `.md`.

Hỗ trợ: `## tiêu đề phụ`, `**đậm**`, `*nghiêng*`, `> trích dẫn`, danh sách `- ` và `1. `, ảnh `![mô tả](../../assets/img/anh.jpg)`, link `[chữ](url)`, code.

### Xóa dữ liệu mẫu

- Phim: xóa các khối trong `data/movies.json` (các phim mẫu có `title`, `year`, `genres` viết sẵn để xem thử khi chưa có API key).
- Dự án: các khối có tiêu đề `[Mẫu]` trong `data/projects.json`.
- Bài: các khối `bai-mau-*` trong `data/posts.json` và các file `blog/posts/bai-mau-*.md`.

## Xem thử trên máy

Mở file `index.html` bằng cách nhấp đúp sẽ **không tải được dữ liệu** (trình duyệt chặn). Có hai cách:

- Dùng VS Code với tiện ích Live Server: bấm chuột phải vào `index.html`, chọn "Open with Live Server".
- Hoặc deploy luôn rồi xem trên web (cách dễ nhất cho người mới).

## Deploy miễn phí

Chọn một trong ba, cách 1 dễ nhất:

1. **Netlify Drop:** vào https://app.netlify.com/drop, kéo thả cả thư mục site vào. Tạo tài khoản để giữ link lâu dài. Mỗi lần sửa nội dung, kéo thả lại thư mục.
2. **Cloudflare Pages:** tạo dự án, chọn "Direct Upload", tải thư mục lên.
3. **GitHub Pages:** tạo repo, đẩy code lên, bật Pages trong Settings. Hợp nếu muốn sửa file ngay trên github.com rồi tự cập nhật.

Domain riêng (không bắt buộc): mua tên miền rồi trỏ về một trong các dịch vụ trên, đều có hướng dẫn trong trang cài đặt của họ.

## Riêng tư

Web ở chế độ public nhưng đã chặn công cụ tìm kiếm: mọi trang có thẻ `noindex`. Vẫn ai có link là xem được. Muốn đặt mật khẩu thật sự: Cloudflare Access (miễn phí đến 50 người) hoặc bật password protection của Netlify (trả phí).

## Đổi giao diện

- Màu và phông: các biến ở đầu `assets/css/style.css` (`--blue`, `--gold`, `--font-display`...). Nếu đổi phông, nhớ đổi cả dòng link Google Fonts trong phần `<head>` của các file `.html`.
- Menu: biến `NAV` ở đầu `assets/js/main.js`.
- Gợi ý khi nhờ AI sửa: gửi file liên quan kèm mô tả cụ thể, ví dụ "đổi màu chủ đạo sang xanh lá, giữ nguyên bố cục".

## Khi có sự cố

| Triệu chứng | Nguyên nhân thường gặp |
|---|---|
| Poster trống, có dòng vàng nhắc API key | Chưa dán key vào `config.js`, hoặc dán sai |
| "Có phim chưa lấy được dữ liệu từ TMDB" | ID phim sai, hoặc key sai |
| Trang trống, báo lỗi cú pháp | Thiếu/thừa dấu phẩy trong file `.json` |
| Bài blog báo "thiếu file .md" | `slug` trong `posts.json` không khớp tên file |
| Mở file trực tiếp không có dữ liệu | Cần Live Server hoặc deploy, xem mục "Xem thử trên máy" |

Dữ liệu phim được trình duyệt nhớ 7 ngày. Nếu sửa TMDB mà chưa thấy đổi, bấm Ctrl+Shift+R.

---

Dữ liệu phim từ TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
