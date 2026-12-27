"""Nguồn dữ liệu riêng tư: lịch họp, email, task. Dữ liệu này KHÔNG được commit lên repo.

Mỗi nguồn chạy độc lập, lỗi một nguồn không làm hỏng cả bản tin.
Chỉ dùng quyền ĐỌC (readonly). Secret cần có (tuỳ nguồn bạn bật):
  Google : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
  Lịch Google (cách dễ nhất): GCAL_ICS_PERSONAL, GCAL_ICS_WORK = 'Địa chỉ bí mật ở định dạng iCal'
  Outlook: MS_CLIENT_ID, MS_REFRESH_TOKEN, (MS_TENANT mặc định 'common', MS_CLIENT_SECRET nếu app là confidential)
"""
import os
import sys
from datetime import datetime, timedelta

import requests

TIMEOUT = 30


def _log(msg):
    print(f"[private] {msg}", file=sys.stderr)


# ---------- Google ----------
def _google_token():
    r = requests.post(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": os.environ["GOOGLE_CLIENT_ID"],
            "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
            "refresh_token": os.environ["GOOGLE_REFRESH_TOKEN"],
            "grant_type": "refresh_token",
        },
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def google_calendar(tok, day_start, day_end, limit):
    r = requests.get(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        headers={"Authorization": f"Bearer {tok}"},
        params={
            "timeMin": day_start.isoformat(),
            "timeMax": day_end.isoformat(),
            "singleEvents": "true",
            "orderBy": "startTime",
            "maxResults": limit,
        },
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    out = []
    for ev in r.json().get("items", []):
        start = ev.get("start", {})
        if "dateTime" in start:
            t = datetime.fromisoformat(start["dateTime"]).astimezone(day_start.tzinfo).strftime("%H:%M")
        else:
            t = "Cả ngày"
        out.append({"time": t, "title": ev.get("summary", "(không tiêu đề)"), "source": "Google Calendar"})
    return out


def gmail_unread(tok, query, limit):
    h = {"Authorization": f"Bearer {tok}"}
    r = requests.get(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages",
        headers=h,
        params={"q": query, "maxResults": limit},
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    out = []
    for m in r.json().get("messages", []):
        d = requests.get(
            f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{m['id']}",
            headers=h,
            params={"format": "metadata", "metadataHeaders": ["Subject", "From"]},
            timeout=TIMEOUT,
        )
        d.raise_for_status()
        hdr = {x["name"]: x["value"] for x in d.json().get("payload", {}).get("headers", [])}
        sender = hdr.get("From", "").split("<")[0].strip().strip('"')
        out.append({"from": sender, "subject": hdr.get("Subject", "(không tiêu đề)"), "source": "Gmail"})
    return out


def google_sheet_tasks(tok, cfg, today, limit):
    sid = cfg.get("spreadsheet_id")
    if not sid:
        return []
    r = requests.get(
        f"https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/{cfg['range']}",
        headers={"Authorization": f"Bearer {tok}"},
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    rows = r.json().get("values", [])
    if not rows:
        return []
    header = [h.strip() for h in rows[0]]
    try:
        i_date = header.index(cfg["date_column"])
        i_title = header.index(cfg["title_column"])
    except ValueError:
        _log(f"Sheet không có cột '{cfg['date_column']}' hoặc '{cfg['title_column']}'. Header: {header}")
        return []
    i_status = header.index(cfg["status_column"]) if cfg.get("status_column") in header else None
    done = {v.lower() for v in cfg.get("done_values", [])}
    last_day = today + timedelta(days=int(cfg.get("look_ahead_days", 0)))
    out = []
    for row in rows[1:]:
        cell = lambda i: row[i].strip() if i is not None and i < len(row) else ""
        try:
            d = datetime.strptime(cell(i_date), cfg["date_format"]).date()
        except ValueError:
            continue
        if not (today <= d <= last_day):
            continue
        if i_status is not None and cell(i_status).lower() in done:
            continue
        out.append({"title": cell(i_title), "due": d.strftime("%d/%m"), "source": "Google Sheet"})
    return out[:limit]


# ---------- Outlook / Microsoft Graph ----------
def _ms_token():
    tenant = os.environ.get("MS_TENANT", "common")
    data = {
        "client_id": os.environ["MS_CLIENT_ID"],
        "grant_type": "refresh_token",
        "refresh_token": os.environ["MS_REFRESH_TOKEN"],
        "scope": "https://graph.microsoft.com/Calendars.Read https://graph.microsoft.com/Mail.Read offline_access",
    }
    if os.environ.get("MS_CLIENT_SECRET"):
        data["client_secret"] = os.environ["MS_CLIENT_SECRET"]
    r = requests.post(
        f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token", data=data, timeout=TIMEOUT
    )
    r.raise_for_status()
    return r.json()["access_token"]


def outlook_calendar(tok, day_start, day_end, limit):
    r = requests.get(
        "https://graph.microsoft.com/v1.0/me/calendarView",
        headers={"Authorization": f"Bearer {tok}", "Prefer": 'outlook.timezone="Asia/Bangkok"'},
        params={
            "startDateTime": day_start.isoformat(),
            "endDateTime": day_end.isoformat(),
            "$orderby": "start/dateTime",
            "$top": limit,
            "$select": "subject,start,isAllDay",
        },
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    out = []
    for ev in r.json().get("value", []):
        t = "Cả ngày" if ev.get("isAllDay") else ev["start"]["dateTime"][11:16]
        out.append({"time": t, "title": ev.get("subject", "(không tiêu đề)"), "source": "Outlook"})
    return out


def outlook_mail(tok, limit):
    r = requests.get(
        "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages",
        headers={"Authorization": f"Bearer {tok}"},
        params={
            "$filter": "isRead eq false",
            "$top": limit,
            "$select": "subject,from,receivedDateTime",
            "$orderby": "receivedDateTime desc",
        },
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    out = []
    for m in r.json().get("value", []):
        sender = m.get("from", {}).get("emailAddress", {}).get("name", "")
        out.append({"from": sender, "subject": m.get("subject", "(không tiêu đề)"), "source": "Outlook"})
    return out


# ---------- Lịch cá nhân tự nhập (secret PERSONAL_EVENTS, không lên repo công khai) ----------
def personal_events(now, days_ahead=2):
    """Đọc CSV (cột: date,time,title,place,url) từ secret PERSONAL_EVENTS hoặc file .private/events.csv.
    Trả về sự kiện hôm nay và trong vài ngày tới, ví dụ: 11/12/2026,15:00,Họp SM DVA,DOSE Coffee,https://..."""
    import csv
    import io
    from pathlib import Path

    text = os.environ.get("PERSONAL_EVENTS", "").strip()
    url = os.environ.get("PERSONAL_EVENTS_URL", "").strip()
    if url.startswith("https://"):  # Google Sheet 'Publish to web' dạng CSV, ưu tiên hơn secret dán tay
        try:
            r = requests.get(url, timeout=30)
            r.raise_for_status()
            got = r.content.decode("utf-8-sig")
            if got.lstrip().startswith("<"):
                raise ValueError("link trả về trang web chứ không phải CSV")
            text = got.strip()
        except Exception as e:  # noqa: BLE001
            _log(f"lịch cá nhân từ Google Sheet lỗi ({type(e).__name__}: {e}), dùng secret PERSONAL_EVENTS nếu có")
    local = Path(__file__).resolve().parent.parent / ".private/events.csv"
    if not text and local.exists():
        text = local.read_text(encoding="utf-8-sig")
    if not text:
        return []
    alias = {"date": "date", "ngày": "date", "ngay": "date", "time": "time", "giờ": "time", "gio": "time",
             "title": "title", "nội dung": "title", "noi dung": "title", "place": "place", "địa điểm": "place",
             "dia diem": "place", "url": "url", "link": "url", "ghi chú": "note"}
    out = []
    for row in csv.DictReader(io.StringIO(text)):
        r = {alias.get(k.strip().lower(), k.strip().lower()): (v or "").strip() for k, v in row.items() if k}
        d = None
        for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
            try:
                d = datetime.strptime(r.get("date", ""), fmt).date()
                break
            except ValueError:
                continue
        if not d or not r.get("title"):
            continue
        delta = (d - now.date()).days
        if delta < 0 or delta > days_ahead:
            continue
        hhmm = r.get("time", "") or "Cả ngày"
        if delta == 0:
            label, sort = hhmm, hhmm
        elif delta == 1:
            label, sort = f"Mai {hhmm}", "~" + d.isoformat() + hhmm
        else:
            label, sort = f"{d:%d/%m} {hhmm}", "~" + d.isoformat() + hhmm
        url = r.get("url", "")
        out.append({"time": label, "title": r["title"], "source": "Lịch cá nhân", "place": r.get("place", ""),
                    "url": url if url.startswith("https://") else "", "sort": sort})
    return out


# ---------- Google Calendar qua "Địa chỉ bí mật ở định dạng iCal" (không cần OAuth) ----------
ICS_SECRETS = (("GCAL_ICS_PERSONAL", "Lịch cá nhân"), ("GCAL_ICS_WORK", "Lịch công việc"))


def ics_events(now, days_ahead=1):
    """Đọc lịch từ link .ics bí mật (secret GCAL_ICS_PERSONAL, GCAL_ICS_WORK; mỗi secret có thể nhiều link,
    mỗi dòng một link). Trả về sự kiện hôm nay và ngày mai (giờ VN), đã gộp trùng giữa các lịch.
    Trả về (events, errors). Không in tên sự kiện ra log vì log Actions của repo công khai ai cũng xem được."""
    import icalendar
    import recurring_ical_events

    tz = now.tzinfo
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=days_ahead + 1)
    out, errors, seen = [], [], set()
    for env, label in ICS_SECRETS:
        urls = [u.strip() for u in os.environ.get(env, "").split() if u.strip()]
        for i, url in enumerate(urls, 1):
            name = f"{env}#{i}"
            if not url.startswith("https://") or "/ical/" not in url:
                _log(f"{name}: không phải link iCal của Google Calendar, bỏ qua")
                errors.append(name)
                continue
            try:
                r = requests.get(url, timeout=TIMEOUT)
                r.raise_for_status()
                if not r.content.lstrip().startswith(b"BEGIN:VCALENDAR"):
                    raise ValueError("link không trả về lịch (có thể admin chặn hoặc link đã bị đặt lại)")
                cal = icalendar.Calendar.from_ical(r.content)
                n = w = 0
                for ev in recurring_ical_events.of(cal).between(start, end):
                    if str(ev.get("STATUS", "")).upper() == "CANCELLED":
                        continue
                    title = str(ev.get("SUMMARY", "") or "(không tiêu đề)").strip()
                    src = label
                    if title.upper().startswith("[VNG]"):  # lịch Outlook VNG được chép sang lịch cá nhân mỗi sáng
                        title, src = title[5:].strip() or "(không tiêu đề)", "Lịch công việc"
                    dt = ev.decoded("DTSTART")
                    if isinstance(dt, datetime):
                        if dt.tzinfo is None:
                            dt = dt.replace(tzinfo=tz)
                        dt = dt.astimezone(tz)
                        d, hhmm = dt.date(), dt.strftime("%H:%M")
                    else:  # sự kiện cả ngày; nhiều ngày thì hiện ở ngày đầu nằm trong khung
                        d, hhmm = max(dt, start.date()), "Cả ngày"
                    delta = (d - start.date()).days
                    if delta < 0 or delta > days_ahead:
                        continue
                    key = (d, hhmm, title.lower())
                    if key in seen:
                        continue
                    seen.add(key)
                    sort = hhmm if delta == 0 else "~" + d.isoformat() + hhmm
                    shown = hhmm if delta == 0 else f"Mai {hhmm}"
                    place = str(ev.get("LOCATION", "") or "").strip()
                    out.append({"time": shown, "title": title, "source": src, "place": place[:120],
                                "url": "", "sort": sort})
                    n += 1
                    w += src == "Lịch công việc"
                _log(f"{name}: đọc được lịch, {n} sự kiện hôm nay và mai ({w} lịch công việc)")
            except Exception as e:  # noqa: BLE001
                _log(f"{name}: lỗi {type(e).__name__}: {str(e)[:120]}")
                errors.append(name)
    return out, errors


# ---------- Tổng hợp ----------
def collect(cfg, now):
    """cfg = config['private'], now = datetime có timezone. Trả về dict meetings/emails/tasks."""
    enabled = set(cfg.get("enabled_sources", []))
    limit = int(cfg.get("max_items_each", 5))
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1)
    result = {"meetings": [], "emails": [], "tasks": [], "errors": []}

    def run(name, fn, bucket):
        if name not in enabled:
            return
        try:
            result[bucket].extend(fn())
        except KeyError as e:
            _log(f"{name}: thiếu secret {e}, bỏ qua")
        except Exception as e:  # noqa: BLE001 - muốn nuốt mọi lỗi nguồn riêng lẻ
            _log(f"{name}: lỗi {type(e).__name__}: {e}")
            result["errors"].append(name)

    gtok = None
    if enabled & {"google_calendar", "gmail", "google_sheet"} and os.environ.get("GOOGLE_REFRESH_TOKEN"):
        try:
            gtok = _google_token()
        except Exception as e:  # noqa: BLE001
            _log(f"google token: {e}")
            result["errors"].append("google_token")
    if gtok:
        run("google_calendar", lambda: google_calendar(gtok, day_start, day_end, limit), "meetings")
        run("gmail", lambda: gmail_unread(gtok, cfg.get("gmail_query", "is:unread newer_than:1d"), limit), "emails")
        run("google_sheet", lambda: google_sheet_tasks(gtok, cfg.get("sheet", {}), now.date(), limit), "tasks")

    mtok = None
    if enabled & {"outlook_calendar", "outlook_mail"} and os.environ.get("MS_REFRESH_TOKEN"):
        try:
            mtok = _ms_token()
        except Exception as e:  # noqa: BLE001
            _log(f"ms token: {e}")
            result["errors"].append("ms_token")
    if mtok:
        run("outlook_calendar", lambda: outlook_calendar(mtok, day_start, day_end, limit), "meetings")
        run("outlook_mail", lambda: outlook_mail(mtok, limit), "emails")

    try:
        evs, errs = ics_events(now)
        result["meetings"].extend(evs)
        result["errors"].extend(errs)
    except Exception as e:  # noqa: BLE001
        _log(f"ics_events: lỗi {type(e).__name__}: {e}")
        result["errors"].append("ics_events")

    try:
        result["meetings"].extend(personal_events(now))
    except Exception as e:  # noqa: BLE001
        _log(f"personal_events: lỗi {type(e).__name__}: {e}")
        result["errors"].append("personal_events")

    # Bỏ các sự kiện SpiD không muốn thấy trong lịch hằng ngày (config private.hide_events, khớp chữ trong tên hoặc địa điểm).
    hide = [w.lower() for w in cfg.get("hide_events", []) if w.strip()]
    if hide:
        result["meetings"] = [m for m in result["meetings"]
                              if not any(w in (m.get("title", "") + " " + m.get("place", "")).lower() for w in hide)]
    result["meetings"].sort(key=lambda m: (m["time"] == "Cả ngày", m.get("sort", m["time"])))
    for m in result["meetings"]:
        m.pop("sort", None)
    return result


# ---------- File lịch riêng đã mã hoá (để app tự tải, không phụ thuộc thông báo) ----------
def write_encrypted(private, date_iso, path):
    """Mã hoá AES-256-GCM, khoá lấy từ secret PRIVATE_PASSPHRASE qua PBKDF2-SHA256 600k vòng.
    Trình duyệt giải mã bằng WebCrypto với mật khẩu nhập 1 lần trên mỗi máy. Không có secret thì không ghi."""
    import base64
    import json
    from pathlib import Path

    pw = os.environ.get("PRIVATE_PASSPHRASE", "")
    if not pw:
        return False
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

    salt, iv, it = os.urandom(16), os.urandom(12), 600000
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=it).derive(pw.encode("utf-8"))
    body = {"date": date_iso, **{k: private.get(k, []) for k in ("meetings", "emails", "tasks")}}
    ct = AESGCM(key).encrypt(iv, json.dumps(body, ensure_ascii=False).encode("utf-8"), None)
    b64 = lambda b: base64.b64encode(b).decode()
    Path(path).write_text(json.dumps({"v": 1, "iter": it, "salt": b64(salt), "iv": b64(iv), "ct": b64(ct)}), encoding="utf-8")
    return True
