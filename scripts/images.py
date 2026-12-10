"""Lấy ảnh minh họa cho từng tin. Chỉ lưu LINK ảnh (không tải ảnh về repo).

Thứ tự thử cho mỗi tin chưa có ảnh:
1. Ảnh nằm sẵn trong RSS (feeds.py đã lấy).
2. Nếu link là link Google News thì giải mã ra link bài gốc (thư viện googlenewsdecoder, không bắt buộc).
3. Mở bài gốc, đọc thẻ og:image / twitter:image.
Không được ảnh thì để trống, giao diện sẽ hiện khung màu theo chủ đề.
Lỗi ở bất kỳ bước nào cũng chỉ bỏ qua tin đó, không làm hỏng bản tin.
"""
import html
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin, urlparse

import requests

UA = "Mozilla/5.0 (compatible; ban-tin-ngua/1.0)"
META_RE = re.compile(r"<meta\s[^>]*>", re.I)
ATTR_RE = re.compile(r'([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')')
BAD_HINTS = ("logo", "favicon", "placeholder", "default-og", "news.google", "gstatic.com", "lh3.googleusercontent.com")


def _log(msg):
    print(f"[images] {msg}", file=sys.stderr)


def _valid(u):
    if not u:
        return None
    u = html.unescape(u).strip()
    if u.startswith("//"):
        u = "https:" + u
    if u.startswith("http://"):  # app chạy HTTPS, ảnh http sẽ bị chặn nên đổi sang https
        u = "https://" + u[len("http://"):]
    if not u.startswith("https://") or len(u) > 600:
        return None
    if any(h in u.lower() for h in BAD_HINTS):
        return None
    return u


def decode_google_links(urls):
    """Giải mã link news.google.com thành link bài gốc. Trả về dict {link_goc: link_that}."""
    todo = [u for u in urls if urlparse(u).netloc == "news.google.com"]
    if not todo:
        return {}
    try:
        from googlenewsdecoder import gnewsdecoder
    except ImportError:
        _log("chưa cài googlenewsdecoder, bỏ qua bước giải mã link Google News")
        return {}
    out = {}
    try:
        res = gnewsdecoder(todo, interval=1, timeout=10)
    except Exception as e:  # noqa: BLE001
        _log(f"giải mã link lỗi: {type(e).__name__}: {e}")
        return {}
    if isinstance(res, dict):
        res = [res]
    for src, r in zip(todo, res):
        ok = r.get("success", r.get("status"))
        if ok and r.get("decoded_url", "").startswith("http"):
            out[src] = r["decoded_url"]
    _log(f"giải mã được {len(out)}/{len(todo)} link Google News")
    return out


def og_image(page_url, timeout=8):
    r = requests.get(page_url, timeout=timeout, headers={"User-Agent": UA, "Accept-Language": "vi,en;q=0.8"}, stream=True)
    try:
        r.raise_for_status()
        head = b""
        for chunk in r.iter_content(16384):
            head += chunk
            if len(head) > 262144 or b"</head>" in head.lower():
                break
        text = head.decode(r.encoding or "utf-8", errors="ignore")
    finally:
        r.close()
    found = {}
    for tag in META_RE.findall(text):
        attrs = {m.group(1).lower(): (m.group(3) if m.group(3) is not None else m.group(4)) for m in ATTR_RE.finditer(tag)}
        key = (attrs.get("property") or attrs.get("name") or "").lower()
        if key in ("og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src") and attrs.get("content"):
            found.setdefault(key, attrs["content"])
    for key in ("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"):
        if key in found:
            return _valid(urljoin(page_url, found[key]))
    return None


def enrich(categories, budget_s=90, workers=6):
    """Gắn it['image'] cho các tin chưa có. categories = list dạng {'items': [...]}."""
    items = [it for c in categories for it in c.get("items", []) if it.get("url")]
    for it in items:
        it["image"] = _valid(it.get("image"))
    need = [it for it in items if not it["image"]]
    if not need:
        return
    start = time.time()
    real = decode_google_links([it["url"] for it in need])

    def work(it):
        page = real.get(it["url"], it["url"])
        if urlparse(page).netloc == "news.google.com":
            return None  # chưa giải mã được thì không có ảnh thật để lấy
        return og_image(page)

    ex = ThreadPoolExecutor(max_workers=workers)
    futs = {ex.submit(work, it): it for it in need}
    done = 0
    try:
        for f in as_completed(futs, timeout=max(5, budget_s - (time.time() - start))):
            try:
                futs[f]["image"] = f.result()
            except Exception as e:  # noqa: BLE001
                _log(f"{type(e).__name__}: {str(e)[:80]}")
            done += 1
    except Exception:  # noqa: BLE001 - hết ngân sách thời gian thì dừng, tin nào chưa có ảnh để trống
        _log("hết thời gian chờ, bỏ qua các tin còn lại")
    ex.shutdown(wait=False, cancel_futures=True)
    got = sum(1 for it in items if it.get("image"))
    _log(f"có ảnh cho {got}/{len(items)} tin")
