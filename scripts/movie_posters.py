"""Gắn poster phim cho docs/phim/movies.json và docs/phim/wishlist.json.

Nguồn: ảnh đại diện bài Wikipedia (API công khai, không cần key).
Mỗi phim có trường "wiki" (tên bài, "vi:" để lấy bài tiếng Việt). Phim chưa có
"wiki" hoặc bài không có ảnh thì tìm theo tên + năm. Phim đã có poster thì giữ nguyên,
trừ khi chạy với --force.
"""
import json, re, sys, time, urllib.error, urllib.parse, urllib.request

UA = "nguaml-poster-script/1.0 (personal movie list; GitHub Actions)"
FILES = ["docs/phim/movies.json", "docs/phim/wishlist.json", "docs/phim/goiy.json"]
FORCE = "--force" in sys.argv
FILM = re.compile(r"\b(film|movie)\b", re.I)
YEAR = 0  # năm của phim đang tìm


def api(lang, **params):
    params.update(format="json", formatversion="2", redirects="1", maxlag="5")
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for i in range(5):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                time.sleep(1)  # nhẹ tay với Wikipedia
                return json.load(r)
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get("Retry-After") or 0) or 15 * (i + 1)
            print("  lỗi", lang, e.code, "- chờ", wait, "giây")
            time.sleep(min(wait, 90))
        except Exception as e:  # noqa: BLE001
            print("  lỗi", lang, e)
            time.sleep(5 * (i + 1))
    return {}


def batch_images(lang, titles):
    """Một lần gọi lấy ảnh cho tối đa 50 bài. Trả về {tên gốc: (ảnh, link, mô tả)}."""
    out = {}
    for k in range(0, len(titles), 50):
        chunk = titles[k:k + 50]
        d = api(lang, action="query", titles="|".join(chunk), prop="pageimages|description",
                piprop="thumbnail", pithumbsize="500", pilicense="any", pilimit="50")
        q = d.get("query", {})
        alias = {}
        for key in ("normalized", "redirects"):
            for r in q.get(key, []):
                alias[r["from"]] = r["to"]
        found = {}
        for pg in q.get("pages", []):
            t = pg.get("thumbnail", {}).get("source")
            if t and not pg.get("missing"):
                found[pg["title"]] = (t, f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(pg["title"].replace(" ", "_")), pg.get("description", ""))
        for orig in chunk:
            t = orig
            for _ in range(3):
                t = alias.get(t, t)
            if t in found:
                out[orig] = found[t]
    return out


def page_image(lang, title):
    d = api(lang, action="query", titles=title, prop="pageimages|description", piprop="thumbnail", pithumbsize="500", pilicense="any")
    for p in d.get("query", {}).get("pages", []):
        if p.get("missing"):
            continue
        t = p.get("thumbnail", {}).get("source")
        if t:
            return t, f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(p["title"].replace(" ", "_")), p.get("description", "")
    return None


def search_image(lang, query, need_film=True):
    d = api(lang, action="query", list="search", srsearch=query, srlimit="3")
    for hit in d.get("query", {}).get("search", []):
        got = page_image(lang, hit["title"])
        if not got:
            continue
        # chỉ nhận bài về một bộ phim ("2003 film"), không nhận bài về đạo diễn, diễn viên, hãng phim
        if need_film and not FILM.search(got[2] or ""):
            continue
        # năm trong mô tả phải khớp năm của phim (lệch 1 năm vẫn nhận), tránh nhận nhầm bài về hãng phim, bản làm lại...
        if YEAR and not any(str(y) in (got[2] or "") for y in (YEAR - 1, YEAR, YEAR + 1)):
            continue
        return got
    return None


def find(item):
    w = (item.get("wiki") or "").strip()
    if w:
        lang, title = (w[:2], w[3:]) if re.match(r"^(vi|zh|ja):", w) else ("en", w)
        got = page_image(lang, title)
        if got:
            return got
    q = f'{item["title"]} {item.get("year", "")}'.strip()
    return search_image("en", q + " film") or search_image("vi", q + " phim")


def runtime_of(lang, title):
    """Thời lượng (phút) và số tập (phim bộ) từ Wikidata của bài Wikipedia."""
    d = api(lang, action="query", titles=title, prop="pageprops", ppprop="wikibase_item")
    pages = d.get("query", {}).get("pages", [])
    q = pages and pages[0].get("pageprops", {}).get("wikibase_item")
    if not q:
        return {}
    url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode(dict(action="wbgetentities", ids=q, props="claims", format="json"))
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=20) as r:
            time.sleep(1)
            cl = json.load(r)["entities"][q]["claims"]
    except Exception as e:  # noqa: BLE001
        print("  lỗi wikidata", e)
        return {}
    out = {}
    for c in cl.get("P2047", []):
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        try:
            amt = float(v.get("amount", "0"))
        except (ValueError, AttributeError):
            continue
        unit = v.get("unit", "")
        if unit.endswith("/Q25235"):  # giờ
            amt *= 60
        elif unit.endswith("/Q11574"):  # giây
            amt /= 60
        if 5 <= amt <= 600:
            out["runtime"] = int(round(amt))
            break
    for c in cl.get("P1113", []):
        try:
            n = int(float(c["mainsnak"]["datavalue"]["value"]["amount"]))
        except (KeyError, ValueError, TypeError):
            continue
        if n > 1:
            out["episodes"] = n
            break
    return out


def add_runtime(data):
    """Gắn thời lượng (và số tập với phim bộ) cho phim gợi ý chưa có."""
    for it in data.get("items", []):
        if (it.get("runtime") and not FORCE) or not it.get("wiki"):
            continue
        w = it["wiki"].strip()
        lang, title = (w[:2], w[3:]) if re.match(r"^(vi|zh|ja):", w) else ("en", w)
        info = runtime_of(lang, title)
        if info:
            it.update(info)
            print("thời lượng", it["title"], info)


def main():
    docs = []
    for path in FILES:
        data = json.load(open(path, encoding="utf-8"))
        items = data.get("movies") or data.get("items") or []
        docs.append((path, data, [it for it in items if not it.get("poster_manual") and (FORCE or not it.get("poster"))]))
    todo = [it for _, _, items in docs for it in items]
    # 1) gom theo trường "wiki": vài lần gọi cho cả danh sách
    by_lang = {"en": [], "vi": [], "zh": [], "ja": []}
    for it in todo:
        w = (it.get("wiki") or "").strip()
        if w:
            lang, title = (w[:2], w[3:]) if re.match(r"^(vi|zh|ja):", w) else ("en", w)
            by_lang[lang].append(title)
    got = {lang: batch_images(lang, sorted(set(t))) for lang, t in by_lang.items() if t}
    for it in todo:
        w = (it.get("wiki") or "").strip()
        hit = None
        if w:
            lang, title = (w[:2], w[3:]) if re.match(r"^(vi|zh|ja):", w) else ("en", w)
            hit = got.get(lang, {}).get(title)
        if not hit and not w:  # 2) phim chưa có bài: tìm theo tên (có "wiki" rồi thì không đoán)
            global YEAR
            YEAR = int(it["year"]) if str(it.get("year", "")).isdigit() else 0
            q = f'{it["title"]} {it.get("year", "")}'.strip()
            hit = search_image("en", q + " film") if YEAR else None
        if hit:
            it["poster"], it["poster_page"] = hit[0], hit[1]
            print("ok ", it["title"], "->", hit[1])
        else:
            it.pop("poster", None)
            print("--  không thấy poster:", it["title"])
    for path, data, _ in docs:
        if path.endswith("goiy.json"):
            add_runtime(data)
    for path, data, _ in docs:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")


if __name__ == "__main__":
    main()
