"""Gắn poster phim cho docs/phim/movies.json và docs/phim/wishlist.json.

Nguồn: ảnh đại diện bài Wikipedia (API công khai, không cần key).
Mỗi phim có trường "wiki" (tên bài, "vi:" để lấy bài tiếng Việt). Phim chưa có
"wiki" hoặc bài không có ảnh thì tìm theo tên + năm. Phim đã có poster thì giữ nguyên,
trừ khi chạy với --force.
"""
import json, re, sys, time, urllib.parse, urllib.request

UA = "nguaml-poster-script/1.0 (personal movie list; GitHub Actions)"
FILES = ["docs/phim/movies.json", "docs/phim/wishlist.json"]
FORCE = "--force" in sys.argv
FILM = re.compile(r"\b(film|movie|phim)\b", re.I)


def api(lang, **params):
    params.update(format="json", formatversion="2", redirects="1")
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print("  lỗi", lang, e)
            time.sleep(2 * (i + 1))
    return {}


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
        return got
    return None


def find(item):
    w = (item.get("wiki") or "").strip()
    if w:
        lang, title = ("vi", w[3:]) if w.startswith("vi:") else ("en", w)
        got = page_image(lang, title)
        if got:
            return got
    q = f'{item["title"]} {item.get("year", "")}'.strip()
    return search_image("en", q + " film") or search_image("vi", q + " phim")


def main():
    for path in FILES:
        data = json.load(open(path, encoding="utf-8"))
        items = data.get("movies") or data.get("items") or []
        for it in items:
            if it.get("poster") and not FORCE:
                continue
            got = find(it)
            if got:
                it["poster"], it["poster_page"] = got[0], got[1]
                print("ok ", it["title"], "->", got[1])
            else:
                it.pop("poster", None)
                print("--  không thấy poster:", it["title"])
            time.sleep(0.3)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")


if __name__ == "__main__":
    main()
