"""Đọc RSS/Atom trực tiếp từ nguồn người dùng chọn. Nội dung feed là dữ liệu không tin cậy."""
import html
import re
import sys
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import requests
from defusedxml import ElementTree as ET

TAG_RE = re.compile(r"<[^>]+>")
IMG_RE = re.compile(r"<img\b[^>]*?\bsrc\s*=\s*[\"']([^\"']+)[\"']", re.I)


def _log(msg):
    print(f"[feeds] {msg}", file=sys.stderr)


def _clean(text, limit=300):
    return html.unescape(TAG_RE.sub(" ", text or "")).strip()[:limit]


def _parse_date(s):
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _local(tag):
    return tag.rsplit("}", 1)[-1]


def _get(url):
    """Google News hay trả 503/429 cho máy chủ GitHub, thử lại 2 lần rồi mới bỏ."""
    import time
    for wait in (5, 15, None):
        r = requests.get(url, timeout=20, headers={"User-Agent": "ban-tin-ngua/1.0"})
        if r.status_code in (429, 500, 502, 503, 504) and wait:
            time.sleep(wait)
            continue
        r.raise_for_status()
        return r


def fetch_one(url, cutoff):
    r = _get(url)
    root = ET.fromstring(r.content)
    host = urlparse(url).netloc.replace("www.", "")
    out = []
    for node in root.iter():
        name = _local(node.tag)
        if name not in ("item", "entry"):
            continue
        f = {}
        img = None
        for ch in node:
            k = _local(ch.tag)
            if k == "link":
                f["link"] = ch.get("href") or (ch.text or "").strip()
            elif k in ("title", "description", "summary", "pubDate", "published", "updated", "source"):
                f[k] = ch.text or ""
            if k in ("thumbnail", "content", "enclosure", "image") and not img:
                kind = (ch.get("type") or ch.get("medium") or "image").lower()
                cand = ch.get("url") or ch.get("href")
                if cand and kind.startswith("image"):
                    img = cand
            if k in ("encoded", "content") and ch.text and not img:
                m = IMG_RE.search(ch.text)
                img = m.group(1) if m else None
        if not img:
            m = IMG_RE.search(f.get("description") or f.get("summary") or "")
            img = m.group(1) if m else None
        when = _parse_date(f.get("pubDate") or f.get("published") or f.get("updated"))
        if when and when < cutoff:
            continue
        if not f.get("title") or not f.get("link", "").startswith("http"):
            continue
        title = _clean(f["title"], 200)
        src_name = (f.get("source") or "").strip() or host
        if f.get("source") and title.endswith(" - " + src_name):  # Google News gắn tên báo cuối tiêu đề
            title = title[: -len(src_name) - 3].strip()
        out.append(
            {
                "title": title,
                "snippet": "" if host == "news.google.com" else _clean(f.get("description") or f.get("summary"), 300),
                "url": f["link"],
                "source": src_name,
                "when": when.isoformat() if when else None,
                "image": img,
            }
        )
    return out


def fetch_all(urls, hours=72, limit=40):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    items = []
    for u in urls:
        try:
            items.extend(fetch_one(u, cutoff))
        except Exception as e:  # noqa: BLE001 - một feed hỏng không được làm sập cả bản tin
            _log(f"{u}: {type(e).__name__}: {e}")
    seen, uniq = set(), []
    for it in sorted(items, key=lambda i: i["when"] or "", reverse=True):
        k = re.sub(r"\W+", "", it["title"].lower())[:60]
        if k in seen:
            continue
        seen.add(k)
        uniq.append(it)
    return uniq[:limit]
