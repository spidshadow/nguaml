"""Lịch bóng đá cho bản tin: lấy từ ESPN (miễn phí, không cần API key).

Hiện trận trong khung [08:00 hôm nay, 08:00 ngày mai) giờ Việt Nam, nên trận đá rạng sáng
(0h-8h) được báo luôn trong bản tin hôm trước, vì bản tin 8h tới sau giờ bóng lăn.

Chọn trận:
  - Mọi trận có đội theo dõi chính (mặc định Barca, Chelsea, MU), ở mọi giải.
  - Trận "đại chiến": cả hai đội đều nằm trong danh sách đội lớn (Arsenal, Man City, Liverpool, PSG, Bayern, Real...).
"""
import sys
from datetime import datetime, time, timedelta, timezone

ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/scoreboard"

# Mã giải của ESPN -> tên hiển thị
DEFAULT_LEAGUES = {
    "eng.1": "Premier League",
    "esp.1": "La Liga",
    "ger.1": "Bundesliga",
    "fra.1": "Ligue 1",
    "uefa.champions": "Champions League",
    "uefa.europa": "Europa League",
    "uefa.europa.conf": "Conference League",
    "eng.fa": "FA Cup",
    "eng.league_cup": "Carabao Cup",
    "eng.charity": "Community Shield",
    "esp.copa_del_rey": "Copa del Rey",
    "esp.super_cup": "Siêu cúp Tây Ban Nha",
    "ger.dfb_pokal": "DFB-Pokal",
    "ger.super_cup": "Siêu cúp Đức",
    "fra.coupe_de_france": "Coupe de France",
    "fra.super_cup": "Siêu cúp Pháp",
    "uefa.super_cup": "Siêu cúp châu Âu",
    "fifa.cwc": "FIFA Club World Cup",
    "club.friendly": "Giao hữu",
}

# Tên đội trên ESPN (viết thường) -> tên ngắn hiển thị
DEFAULT_FOLLOW = {"barcelona": "Barca", "chelsea": "Chelsea", "manchester united": "MU"}
DEFAULT_BIG = {
    "arsenal": "Arsenal",
    "manchester city": "Man City",
    "liverpool": "Liverpool",
    "paris saint-germain": "PSG",
    "bayern munich": "Bayern",
    "real madrid": "Real Madrid",
}

WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]


def log(msg):
    print(f"[football] {msg}", file=sys.stderr)


def _team(comp):
    t = comp.get("team", {})
    names = {(t.get(k) or "").strip().lower() for k in ("displayName", "name", "shortDisplayName")}
    return names - {""}, t.get("shortDisplayName") or t.get("displayName") or "?"


def _label(names, short, follow, big):
    for n in names:
        if n in follow:
            return follow[n], "follow"
        if n in big:
            return big[n], "big"
    return short, None


def get_matches(cfg, now, session=None):
    """Trả về (danh sách trận, lỗi?). now là datetime có múi giờ Việt Nam."""
    import requests

    fc = cfg.get("football", {})
    if fc.get("enabled") is False:
        return [], False
    leagues = fc.get("leagues") or DEFAULT_LEAGUES
    follow = {k.lower(): v for k, v in (fc.get("follow") or DEFAULT_FOLLOW).items()}
    big = {k.lower(): v for k, v in (fc.get("big") or DEFAULT_BIG).items()}
    tz = now.tzinfo
    start = datetime.combine(now.date(), time(8, 0), tz)
    end = start + timedelta(days=1)
    # ESPN lọc ngày theo giờ Mỹ, nên hỏi từng ngày rộng ra một ngày mỗi bên rồi tự lọc theo giờ VN
    first = (start.astimezone(timezone.utc) - timedelta(days=1)).date()
    days = [(first + timedelta(days=i)).strftime("%Y%m%d") for i in range(4)]
    s = session or requests.Session()
    out, seen, ok_leagues = [], set(), 0
    for code, league_name in leagues.items():
        events, ok = [], False
        for day in days:
            try:
                r = s.get(ESPN.format(league=code), params={"dates": day}, timeout=20)
                r.raise_for_status()
                events += r.json().get("events", [])
                ok = True
            except Exception as e:  # noqa: BLE001 - một giải lỗi không làm hỏng cả mục
                log(f"{code} {day} lỗi: {type(e).__name__}: {e}")
                break
        ok_leagues += ok
        for ev in events:
            if ev.get("id") in seen:
                continue
            try:
                ko = datetime.fromisoformat(ev["date"].replace("Z", "+00:00")).astimezone(tz)
                comps = ev["competitions"][0]["competitors"]
            except (KeyError, IndexError, ValueError):
                continue
            if not (start <= ko < end) or len(comps) != 2:
                continue
            comps = sorted(comps, key=lambda c: c.get("homeAway") != "home")  # đội nhà trước
            teams = [_label(*_team(c), follow, big) for c in comps]
            kinds = [k for _, k in teams]
            if "follow" not in kinds and kinds.count("big") < 2:
                continue
            seen.add(ev.get("id"))
            status = ((ev.get("status") or {}).get("type") or {}).get("name", "")
            note = ""
            if ko.date() > now.date():
                note = f"Rạng sáng {WEEKDAYS[ko.weekday()]} {ko:%d/%m}"
            out.append({
                "kickoff": ko.isoformat(timespec="minutes"),
                "time": ko.strftime("%H:%M"),
                "match": f"{teams[0][0]} vs {teams[1][0]}",
                "competition": league_name,
                "note": note,
                "hot": "follow" not in kinds,
                "postponed": status in ("STATUS_POSTPONED", "STATUS_CANCELED"),
            })
    out.sort(key=lambda x: x["kickoff"])
    failed = ok_leagues == 0
    log(f"{ok_leagues}/{len(leagues)} giải đọc được, {len(out)} trận trong khung {start:%d/%m %H:%M} - {end:%d/%m %H:%M}")
    return out, failed


if __name__ == "__main__":
    # Chạy thử: python scripts/football.py  (in ra các trận trong khung của hôm nay)
    import json
    from pathlib import Path
    from zoneinfo import ZoneInfo

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import config_loader

    cfg = config_loader.load_config(Path(__file__).resolve().parent.parent)
    now = datetime.now(ZoneInfo(cfg["timezone"]))
    if len(sys.argv) > 1:  # ngày cụ thể: python scripts/football.py 2026-12-20
        now = datetime.combine(datetime.strptime(sys.argv[1], "%Y-%m-%d").date(), time(7, 30), now.tzinfo)
    print(json.dumps(get_matches(cfg, now), ensure_ascii=False, indent=2))
