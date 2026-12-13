/* ==========================================================
   tmdb.js - lấy poster, năm, thể loại, đạo diễn từ TMDB.
   Dữ liệu được nhớ trong trình duyệt 7 ngày nên lần sau tải rất nhanh.
   Trường nào bạn tự điền trong data/movies.json sẽ được ưu tiên hơn TMDB.
   ========================================================== */
(function () {
  'use strict';

  var S = window.SITE || {};
  var KEY = String(S.tmdbKey || '').trim();
  var IS_V3 = /^[a-f0-9]{32}$/i.test(KEY);
  var IS_V4 = /^eyJ/.test(KEY);
  var HAS_KEY = IS_V3 || IS_V4;
  var LANG = S.tmdbLanguage || 'vi-VN';
  var API = 'https://api.themoviedb.org/3';
  var IMG = 'https://image.tmdb.org/t/p/';
  var TTL = 7 * 24 * 60 * 60 * 1000;
  var failed = false;

  function cget(k) {
    try {
      var r = JSON.parse(localStorage.getItem(k));
      if (r && Date.now() - r.t < TTL) return r.v;
    } catch (e) { /* bỏ qua */ }
    return null;
  }
  function cset(k, v) {
    try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* bỏ qua */ }
  }

  async function api(path, params) {
    var u = new URL(API + path);
    var p = Object.assign({ language: LANG }, params || {});
    if (IS_V3) p.api_key = KEY;
    Object.keys(p).forEach(function (k) { u.searchParams.set(k, p[k]); });
    var r = await fetch(u.toString(), { headers: IS_V4 ? { Authorization: 'Bearer ' + KEY } : {} });
    if (!r.ok) { var e = new Error('TMDB ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }

  function normalize(raw, type) {
    var crew = (raw.credits && raw.credits.crew) || [];
    var cast = (raw.credits && raw.credits.cast) || [];
    var directors = type === 'tv'
      ? (raw.created_by || []).map(function (p) { return p.name; })
      : crew.filter(function (c) { return c.job === 'Director'; }).map(function (c) { return c.name; });
    return {
      title: raw.title || raw.name || '',
      original_title: raw.original_title || raw.original_name || '',
      year: String(raw.release_date || raw.first_air_date || '').slice(0, 4),
      runtime: raw.runtime || (raw.episode_run_time && raw.episode_run_time[0]) || null,
      genres: (raw.genres || []).map(function (g) { return g.name; }),
      poster: raw.poster_path ? IMG + 'w500' + raw.poster_path : '',
      overview: raw.overview || '',
      tagline: raw.tagline || '',
      director: directors.join(', '),
      cast: cast.slice(0, 5).map(function (c) { return c.name; }),
      tmdbUrl: 'https://www.themoviedb.org/' + type + '/' + raw.id
    };
  }

  /* Lấy dữ liệu TMDB cho một phim. opts.overview = true: thử thêm bản tiếng Anh nếu thiếu tóm tắt. */
  async function meta(entry, opts) {
    if (!HAS_KEY || !entry.tmdb) return {};
    var type = entry.type === 'tv' ? 'tv' : 'movie';
    var k = 'tmdb2:' + type + ':' + entry.tmdb + ':' + LANG;
    var v = cget(k);
    if (!v) {
      try {
        v = normalize(await api('/' + type + '/' + entry.tmdb, { append_to_response: 'credits' }), type);
        cset(k, v);
      } catch (e) {
        failed = true;
        console.warn('Không lấy được TMDB cho', type, entry.tmdb, e);
        return {};
      }
    }
    if (opts && opts.overview && !v.overview && !v.enChecked) {
      try {
        var en = await api('/' + type + '/' + entry.tmdb, { language: 'en-US' });
        v.overview = en.overview || '';
      } catch (e) { /* bỏ qua */ }
      v.enChecked = true;
      cset(k, v);
    }
    return v;
  }

  /* Poster dự phòng từ Wikipedia (không cần key): dùng khi chưa có TMDB key hoặc TMDB không có ảnh.
     Tìm theo tên + năm, hoặc theo trường "wiki" (tên bài Wikipedia, thêm "vi:" nếu là bài tiếng Việt). */
  var WTTL = 30 * 24 * 60 * 60 * 1000;
  var wikiBusy = {};
  function wikiPoster(m) {
    var title = String(m.wiki || m.title || '').trim();
    if (!title) return Promise.resolve('');
    var k = 'wiki1:' + title + '|' + (m.wiki ? '' : (m.year || ''));
    try {
      var r = JSON.parse(localStorage.getItem(k));
      if (r && Date.now() - r.t < WTTL) return Promise.resolve(r.v);
    } catch (e) { /* bỏ qua */ }
    if (wikiBusy[k]) return wikiBusy[k];
    var lang = /^vi:/.test(title) ? 'vi' : 'en';
    var p = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*',
      prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '500', pilicense: 'any', redirects: '1' });
    if (m.wiki) p.set('titles', title.replace(/^vi:/, ''));
    else { p.set('generator', 'search'); p.set('gsrlimit', '4'); p.set('gsrsearch', title + ' ' + (m.year || '') + ' film'); }
    wikiBusy[k] = fetch('https://' + lang + '.wikipedia.org/w/api.php?' + p.toString())
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var pages = ((d.query || {}).pages || []).slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
        var hit = pages.find(function (x) {
          return x.thumbnail && (m.wiki || /\b(film|movie|series|phim)\b/i.test(x.description || ''));
        });
        var v = hit ? hit.thumbnail.source : '';
        try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* bỏ qua */ }
        return v;
      })
      .catch(function () { return ''; });
    return wikiBusy[k];
  }

  /* Gộp dữ liệu TMDB với dữ liệu bạn tự nhập (dữ liệu tự nhập thắng). */
  async function resolve(entry, opts) {
    var m = await meta(entry, opts);
    var own = {};
    Object.keys(entry).forEach(function (k) {
      if (entry[k] !== '' && entry[k] != null) own[k] = entry[k];
    });
    var out = Object.assign({}, m, own);
    if (!out.poster) {
      out.poster = await wikiPoster(out);
      if (out.poster) out.posterFrom = 'wiki';
    }
    return out;
  }

  async function resolveAll(entries, opts) {
    opts = opts || {};
    var limit = opts.limit || 8;
    var out = new Array(entries.length);
    var next = 0;
    async function worker() {
      while (next < entries.length) {
        var i = next++;
        out[i] = await resolve(entries[i]);
        if (opts.onEach) opts.onEach(out[i], i);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, entries.length) }, worker));
    return out;
  }

  /* Đọc link TMDB hoặc số ID: "https://www.themoviedb.org/movie/129-spirited-away" hoặc "129" */
  function parseRef(input) {
    var s = String(input || '').trim();
    var m = s.match(/themoviedb\.org\/(movie|tv)\/(\d+)/i);
    if (m) return { type: m[1].toLowerCase(), tmdb: Number(m[2]) };
    if (/^\d+$/.test(s)) return { type: 'movie', tmdb: Number(s) };
    return null;
  }

  window.TMDB = {
    hasKey: HAS_KEY,
    failed: function () { return failed; },
    resolve: resolve,
    resolveAll: resolveAll,
    parseRef: parseRef
  };

  if (!HAS_KEY) console.warn('Chưa có TMDB API key hợp lệ trong assets/js/config.js');
})();
