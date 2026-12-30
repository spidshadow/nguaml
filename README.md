# Bản tin Ngựa ml

Bản tin 8h sáng trên điện thoại: 5 tin nổi bật x 5 lĩnh vực (LoL Esports, thể thao, manga/anime, giải trí phim ảnh, thời sự), lịch LCP, lịch bóng đá, họp/email/task, quote Ngựa ml, joke.

**Người không code: đọc tài liệu hướng dẫn từng bước trong Claude (Project Bản tin Ngựa ml). File này dành cho tham khảo.**
Chạy tự động bằng GitHub Actions + Gemini API free, hiển thị bằng PWA, báo bằng web push. Chi phí hướng tới 0đ và không tốn usage Claude.

## Luồng hoạt động

```
05:00/06:00 (cron, chạy dự phòng 2 lần) -> chờ tới 07:30 -> build_brief.py
   |- Gemini + Google Search -> tin tức + lịch đấu   --> docs/brief/today.json (công khai, commit)
   |- Gemini -> joke (hoặc lấy từ data/jokes.json)
   |- chọn quote từ data/quotes.json (không lặp)
   |- Google/Outlook API -> họp, email, task           --> .private/private.json (KHÔNG commit)
 -> commit today.json -> chờ Pages -> send_push.py
 -> điện thoại nhận push, mở app. Phần riêng tư nằm trong payload mã hoá, lưu cục bộ trên máy.
```

Vì sao tách công khai/riêng tư: GitHub Pages của repo miễn phí là công khai. Tin tức, quote, joke không nhạy cảm nên để ở đó. Họp/email/task chỉ đi qua push đã mã hoá end-to-end tới máy bạn, không nằm trên repo.

## Cài đặt (khoảng 30 phút)

1. **Tạo repo GitHub** (public), đẩy toàn bộ thư mục này lên. Bật Pages: Settings > Pages > Deploy from branch > `main` / `/docs`.
2. **Sửa `config.json`**: `app_url` (địa chỉ Pages của bạn), `push_contact` (email của bạn), danh sách chủ đề.
3. **Gemini key**: lấy ở Google AI Studio, thêm secret `GEMINI_API_KEY`. Thêm variable `GEMINI_MODEL` (tên model Flash hiện hành, xem ai.google.dev/gemini-api/docs/models). Mặc định trong code là `gemini-3.5-flash-lite` (tự thử `gemini-3.6-flash`, `gemini-3.8-flash` nếu bị 404, 429 hoặc quá thời gian chờ). Xem model key của bạn dùng được ở aistudio.google.com/rate-limit.
4. **Khoá VAPID**: mở `https://<tên>.github.io/ban-tin-ngua/setup.html` trên máy tính, bấm "Tạo khoá". Dán khoá công khai vào `docs/config.js` rồi commit. Lưu khoá riêng vào secret `VAPID_PRIVATE_KEY`.
5. **Đăng ký điện thoại**: mở app trên điện thoại.
   - iPhone (iOS 16.4 trở lên): Safari > Chia sẻ > Thêm vào MH chính, rồi mở từ icon mới.
   - Android: Chrome > Cài đặt ứng dụng.
   - Bấm "Bật thông báo", vào Cài đặt > "Hiện mã đăng ký", sao chép vào secret `PUSH_SUBSCRIPTIONS`.
6. **Chạy thử**: tab Actions > daily-brief > Run workflow. Tick "dry run" để thử bằng dữ liệu mẫu trước (không gửi push), sau đó chạy thật.

## Nguồn riêng tư (làm sau khi bản cơ bản chạy ổn)

| Nguồn | Secret cần có | Ghi chú |
|---|---|---|
| Google Calendar, Gmail, Sheet | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Tạo OAuth client trong Google Cloud, scope chỉ đọc: `calendar.readonly`, `gmail.readonly`, `spreadsheets.readonly`. Lấy refresh token bằng OAuth Playground. |
| Outlook / M365 | `MS_CLIENT_ID`, `MS_REFRESH_TOKEN` (+ `MS_CLIENT_SECRET`, var `MS_TENANT` nếu cần) | Đăng ký app trong Entra ID với quyền `Calendars.Read`, `Mail.Read`. Tài khoản công ty có thể bị admin chặn, cần kiểm tra trước. |
| Google Sheet checklist | điền `private.sheet` trong `config.json` | Khai đúng tên cột ngày, nội dung, trạng thái và định dạng ngày. |
| Slack | chưa làm | Làm được bằng Slack app + user token, để giai đoạn 2. |
| Zalo | không khả thi | Zalo cá nhân không có API chính thức để đọc tin nhắn. Nên chuyển các nhắc việc quan trọng sang Slack/email. |

Tắt nguồn nào không dùng bằng cách xoá khỏi `private.enabled_sources`.

## Ảnh quote Ngựa ml

Xem `prompts/ngua-ml-character.md`. Tóm tắt: tạo character sheet 1 lần, rồi render hàng loạt từ `prompts/image-prompts.md`, lưu vào `docs/img/quote-XX.png`. Muốn thêm quote: thêm một dòng vào `data/quotes.json` với `id` mới.

## Tối ưu usage

- Mỗi ngày chỉ 2 lần gọi Gemini (tin tức có Google Search, và joke). Quote lấy từ thư viện có sẵn, ảnh render trước nên không tốn gì mỗi sáng.
- Claude không tham gia vào lúc chạy hằng ngày. Chỉ dùng Claude khi bạn cần sửa code hoặc thêm tính năng.
- Joke lỗi thì tự rơi về `data/jokes.json`; tin tức lỗi thì app vẫn hiện quote và joke, không sập cả bản tin.

## Giới hạn cần biết

- **Độ chính xác lịch đấu**: lịch và tin do Gemini tìm qua Google Search, có thể sai hoặc thiếu. Với lịch LCP nên đối chiếu thêm trang chính thức; có thể nâng cấp sang nguồn API lịch thi đấu riêng ở giai đoạn sau.
- **Giờ chạy**: GitHub Actions thường trễ 1-2 tiếng so với cron, nên workflow khởi động lúc 05:00 (dự phòng 06:00), chờ tới 07:30 mới làm bản tin và chờ đúng 08:00 mới gửi push. File `data/last_push.txt` ghi ngày đã gửi để lần chạy dự phòng không gửi trùng. Bấm Run workflow tay thì chạy và gửi ngay.
- **iPhone**: push chỉ hoạt động khi app đã được thêm vào Màn hình chính.
- **Subscription hết hạn**: nếu push báo 404/410, bật lại thông báo trong app và cập nhật secret `PUSH_SUBSCRIPTIONS`.
- Repo public nên quote, tin, joke là công khai.

## Cập nhật 28/11/2026

- `config.json` mục `categories`: mỗi lĩnh vực có `topics`, `sources` (trang ưu tiên) và `rss` (nếu trang có RSS, app đọc thẳng nên chính xác hơn). Số tin mỗi lĩnh vực: `max_per_category`.
- Lịch LCP đọc từ `data/lcp_schedule.csv` (cột date,time,match,stage; ngày dd/mm/yyyy) hoặc từ link CSV của Google Sheet trong `schedule.lcp_csv_url`. Không còn để AI đoán lịch.
- Mỗi lĩnh vực là một lần gọi Gemini (tổng khoảng 6 lần/ngày kèm joke). Nếu gặp lỗi 429 thì đổi `GEMINI_MODEL` sang bản Flash.
- App có tab theo lĩnh vực và trang `collection.html` (Bộ sưu tập quote).

## Cập nhật 09/12/2026

- **Ảnh quote tự động**: mỗi sáng `scripts/daily_image.py` nhờ model chữ viết một prompt riêng cho quote hôm đó (kèm ghi chú nhân vật trong `config.json` mục `image`), rồi gọi model ảnh với ảnh tham chiếu `data/ngua-ml-reference.png`. Ảnh lưu ở `docs/img/daily/NGÀY.jpg`, lịch sử ở `docs/brief/history.json`. Cần biến `GEMINI_IMAGE_MODEL` (model code tạo ảnh) và key có quyền tạo ảnh. Lỗi bước ảnh thì bản tin vẫn chạy, prompt vẫn lưu và hiện trong app ("Prompt ảnh hôm nay") để dùng tay.
- Quote đã có ảnh làm sẵn `docs/img/quote-XX.png` thì dùng luôn, không gọi API.
- **Ngày này năm xưa**: đọc `data/on_this_day.csv` (date,year,title,detail,importance), lấy tối đa 5 mục trùng ngày/tháng hôm nay.
- **Lịch LCP**: file `data/lcp_schedule.csv` để trống chờ lịch từng trận. File VCS_2027.xlsx hiện chỉ có lịch theo giai đoạn và chứa mục nội bộ, không đưa vào repo công khai.


## Cập nhật 10/12/2026
- **Hình minh họa tin**: `scripts/images.py` lấy ảnh og:image của bài gốc (giải mã link Google News bằng `googlenewsdecoder`), chỉ lưu link ảnh. Tin nào không có ảnh sẽ hiện khung màu theo chủ đề. Tin đầu mỗi mục hiển thị ảnh lớn.
- **Lịch riêng mã hoá**: đặt secret `PRIVATE_PASSPHRASE` (mật khẩu dài, tự chọn). Mỗi lần chạy, bản tin ghi `docs/brief/private.enc.json` (AES-256-GCM, khoá từ PBKDF2-SHA256 600k vòng). Trên mỗi máy vào Cài đặt & khoá thông báo, nhập mật khẩu một lần, app tự tải và giải mã lịch, không cần chờ thông báo. Không có secret thì không ghi file.
- **Lịch Google (cả 2 tài khoản)**: secret `GCAL_ICS_PERSONAL` (tài khoản cá nhân) và `GCAL_ICS_WORK` (tài khoản công việc) là "Địa chỉ bí mật ở định dạng iCal" của từng lịch (Google Calendar > Cài đặt > chọn lịch > Tích hợp lịch). Mỗi secret dán được nhiều link, mỗi dòng một link. Sự kiện có tiền tố "[VNG]" (lịch Outlook công ty được chép sang lịch cá nhân mỗi sáng) hiện là "Lịch công việc". Tài khoản VNG không có link iCal, nên `GCAL_ICS_WORK` để trống được. Sự kiện hôm nay và ngày mai (có cả sự kiện lặp lại) hiện trong thẻ "Việc hôm nay của bạn", gộp trùng giữa 2 lịch. Không cần OAuth. Log chỉ ghi số sự kiện, không ghi tên. Link này ai có cũng xem được lịch, nên chỉ dán vào secret, không dán vào repo.
- **Lịch cá nhân**: thêm secret `PERSONAL_EVENTS` (CSV: date,time,title,place,url; ngày dd/mm/yyyy). Sự kiện hôm nay và 2 ngày tới hiện trong thẻ "Việc hôm nay của bạn" kèm địa điểm và nút "Mở bản đồ". Dữ liệu này không lên repo công khai.
- **Ngày này năm xưa**: `data/on_this_day.csv` có thêm cột `url` (link bài gốc), 80 mục từ Google Sheet "LMHT Master".

- **Đọc thẳng từ Google Sheet**: secret `ON_THIS_DAY_CSV_URL` (tab Ngày này năm xưa) và `PERSONAL_EVENTS_URL` (tab Lịch cá nhân) là link CSV từ Google Sheets > Chia sẻ > Xuất bản lên web (chọn đúng tab, định dạng CSV). Link lỗi thì tự dùng file CSV trong repo. Tab Ngày này năm xưa dùng đúng tiêu đề hiện tại (Ngày-tháng, Năm, Tiêu đề, Link, Độ chắc chắn), mục "Thấp" tự bị bỏ.

## Cập nhật 14/12/2026
- **Lịch bóng đá**: `scripts/football.py` lấy lịch từ ESPN (miễn phí, không cần key), mọi giải: Premier League, La Liga, Bundesliga, Ligue 1, Champions League, Europa League, Conference League và các cúp quốc nội.
- Hiện mọi trận của Barca, Chelsea, MU, cộng các trận "đại chiến" khi cả hai đội đều thuộc nhóm Arsenal, Man City, Liverpool, PSG, Bayern, Real Madrid (cùng 3 đội trên).
- Khung giờ: từ 08:00 hôm nay tới 08:00 sáng mai (giờ VN), nên trận đá rạng sáng được báo trước trong bản tin hôm trước (nhãn "Báo trước").
- Đổi danh sách đội hoặc giải trong `config.json` mục `football` (`follow`, `big`, `leagues`; tên đội viết như trên ESPN, ví dụ `"manchester united": "MU"`). Chạy thử: `python scripts/football.py 2026-12-20`.

## Tủ truyện và Điện ảnh phiêu lưu ký (14/12)

- `docs/truyen/`: Tủ truyện manga (chuyển từ artifact trên Claude). Tiến độ đọc lưu trên trình duyệt từng máy. Link đọc Drive/MEGA không nằm trong repo công khai; nếu muốn bật thì thêm file `docs/truyen/links.json`, trang tự đọc.
- `docs/phim/`: Điện ảnh phiêu lưu ký (review phim, nút Thêm phim đã xem tự tìm poster). Dữ liệu ở `docs/phim/movies.json` (chép từ Google Sheet), wishlist gốc ở `docs/phim/wishlist.json`. Phim thêm trên trang chỉ lưu trên máy đó.
- Poster lấy từ ảnh bài Wikipedia, không cần key: workflow `movie-posters` tự chạy khi sửa hai file trên (hoặc bấm Run workflow, tick "force" để lấy lại hết). Sửa trường `wiki` của phim nếu poster sai.
- **Ngày này năm xưa**: đọc tab "Nạp app" (gid trong `on_this_day.gid`) của Google Sheet LMHT Master. App lấy link "Publish to web" trong secret `ON_THIS_DAY_CSV_URL`, đổi gid sang tab "Nạp app" nên link không lộ trong repo. Nếu sau này có token Google (`GOOGLE_REFRESH_TOKEN` quyền `spreadsheets.readonly`), điền `on_this_day.spreadsheet_id` để đọc thẳng qua API. Lỗi thì dùng link gốc rồi tới `data/on_this_day.csv`. Lấy tối đa 5 mục trùng ngày/tháng, bỏ mục "Độ chắc chắn" thấp, ưu tiên cột "Ưu tiên" = 1 và mục về Việt Nam. Ngày không có mục thì ẩn thẻ.

## Lịch thi đấu LoL & TFT (30/12)

- `docs/lich/`: lịch dạng tháng, ô ngày tô màu LoL (xanh) hoặc TFT (cam), trùng ngày thì 1 ô 2 màu, tuần Block giải quốc tế chưa chốt tô sọc. Nút ẩn hiện theo game và theo từng giải (lưu trên máy). Chạm vào ngày để xem tên giải.
- Dữ liệu ở `docs/lich/events.json` (chỉ tên giải và ngày, chép tay từ lịch VCS 2027 và TFT Set 19). Sửa ngày thì sửa file này.
