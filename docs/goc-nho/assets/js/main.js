/* ==========================================================
   main.js - hàm dùng chung + header/footer cho mọi trang.
   Không cần sửa file này trừ khi muốn đổi menu (xem biến NAV).
   ========================================================== */
(function () {
  'use strict';

  var S = window.SITE || {};
  var root = document.body.getAttribute('data-root') || './';
  var section = document.body.getAttribute('data-section') || '';

  /* ---------- Menu: [đường dẫn, tên hiển thị, mã mục, là mục phụ?] ---------- */
  var NAV = [
    ['cinema/', 'Điện ảnh', 'cinema', false],
    ['portfolio/', 'Portfolio', 'portfolio', false],
    ['blog/', 'Yapping', 'blog', true]
  ];

  /* ---------- Tiện ích ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function param(name) { return new URLSearchParams(location.search).get(name); }
  function avg(arr) { return arr.length ? arr.reduce(function (a, b) { return a + b; }, 0) / arr.length : 0; }
  function fmtScore(v) {
    var n = Math.round(Number(v) * 10) / 10;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }
  function fmtDate(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }
  function filmKey(e) { return (e.type === 'tv' ? 'tv-' : '') + e.tmdb; }
  function sortByWatched(list) {
    return list.slice().sort(function (a, b) {
      return String(b.watched || '').localeCompare(String(a.watched || ''));
    });
  }
  function sortByDate(list) {
    return list.slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  }
  /* Sau khi vẽ lại nhóm nút, đưa con trỏ bàn phím về đúng nút vừa bấm */
  function refocus(box, attr, val) {
    var b = Array.prototype.find.call(box.querySelectorAll('[' + attr + ']'), function (x) { return x.getAttribute(attr) === val; });
    if (b) b.focus();
  }
  function assetUrl(p) { return /^(https?:)?\/\//.test(p) ? p : root + p; }

  /* ---------- Thông báo cho chủ site (hiện đầu trang) ---------- */
  var shown = {};
  function notice(msg) {
    if (shown[msg]) return;
    shown[msg] = true;
    var main = document.getElementById('main');
    if (!main) return;
    var d = document.createElement('div');
    d.className = 'wrap';
    d.innerHTML = '<p class="notice" role="status">' + esc(msg) + '</p>';
    main.insertBefore(d, main.firstChild);
  }

  /* ---------- Tải dữ liệu ---------- */
  async function getText(path) {
    var r = await fetch(root + path, { cache: 'no-cache' });
    if (!r.ok) { var e = new Error(String(r.status)); e.status = r.status; throw e; }
    return r.text();
  }
  async function json(path) {
    try {
      return JSON.parse(await getText(path));
    } catch (e) {
      console.error(path, e);
      if (e instanceof SyntaxError) {
        notice('File ' + path + ' bị lỗi cú pháp. Thường là thiếu hoặc thừa dấu phẩy, hoặc thiếu dấu nháy kép.');
      } else if (location.protocol === 'file:') {
        notice('Trình duyệt chặn đọc dữ liệu khi mở file trực tiếp. Hãy chạy bằng local server (VS Code Live Server) hoặc deploy lên hosting.');
      } else {
        notice('Không tải được ' + path + '. Kiểm tra lại tên file và đường dẫn.');
      }
      return [];
    }
  }

  /* ---------- Markdown mini (đủ dùng cho review và blog) ---------- */
  function safeUrl(u) {
    return /^(https?:\/\/|mailto:|\/|\.{1,2}\/|#|[\w-][\w\-./%]*$)/i.test(u) && !/^\s*(javascript|data|vbscript):/i.test(u);
  }
  function inline(s) {
    var codes = [];
    s = esc(s).replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, u) {
      return safeUrl(u) ? '<img src="' + u + '" alt="' + alt + '" loading="lazy">' : m;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, u) {
      if (!safeUrl(u)) return m;
      return '<a href="' + u + '"' + (/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + codes[i] + '</code>'; });
  }
  function md(src) {
    var lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [], i = 0, m;
    var special = /^(#{1,3}\s|```|>|\s*[-*]\s+|\s*\d+[.)]\s+)/;
    while (i < lines.length) {
      var l = lines[i];
      if (/^```/.test(l)) {
        var code = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
        continue;
      }
      if (/^\s*$/.test(l)) { i++; continue; }
      if ((m = l.match(/^(#{1,3})\s+(.*)$/))) {
        var lv = m[1].length + 1;
        out.push('<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>');
        i++; continue;
      }
      if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) {
        var q = [];
        while (i < lines.length && /^>/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + md(q.join('\n')) + '</blockquote>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(l)) {
        var ul = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { ul.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; }
        out.push('<ul>' + ul.join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(l)) {
        var ol = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { ol.push('<li>' + inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); i++; }
        out.push('<ol>' + ol.join('') + '</ol>');
        continue;
      }
      var p = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && (p.length === 0 || !special.test(lines[i]))) {
        p.push(inline(lines[i])); i++;
      }
      out.push('<p>' + p.join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  /* ---------- Mẫu HTML dùng lại ---------- */
  function posterHTML(m) {
    return m.poster
      ? '<img src="' + esc(m.poster) + '" alt="Poster ' + esc(m.title || '') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="500" height="750">'
      : '<span class="poster-fallback">' + esc(m.title || 'Phim #' + m.tmdb) + '</span>';
  }
  function filmCard(m) {
    var title = m.title || 'Phim #' + m.tmdb;
    return '<a class="film" href="' + root + 'cinema/movie.html?id=' + encodeURIComponent(filmKey(m)) + '">' +
      '<div class="poster' + (m.poster ? '' : ' is-empty') + '">' + posterHTML(m) +
      '<span class="score-stub" aria-label="Điểm ' + fmtScore(m.rating) + ' trên 10">' + fmtScore(m.rating) + '</span></div>' +
      '<div class="film-title">' + esc(title) + '</div>' +
      '<div class="film-meta">' + esc(m.year || '') + '</div></a>';
  }
  function postRow(p) {
    return '<a class="post-row" href="' + root + 'blog/post.html?slug=' + encodeURIComponent(p.slug) + '">' +
      '<time datetime="' + esc(p.date) + '">' + fmtDate(p.date) + '</time>' +
      '<div><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt || '') + '</p></div></a>';
  }

  /* ---------- Header + Footer ---------- */
  function buildChrome() {
    var h = document.getElementById('site-header');
    var f = document.getElementById('site-footer');
    if (h) {
      h.className = 'site-header';
      h.innerHTML =
        '<a class="skip" href="#main">Bỏ qua phần điều hướng</a>' +
        '<div class="wrap bar"><a class="brand" href="' + root + '">' + esc(S.name || 'Góc nhỏ') + '</a>' +
        '<nav class="site-nav" aria-label="Điều hướng chính"><ul>' +
        NAV.map(function (n) {
          return '<li' + (n[3] ? ' class="sub"' : '') + '><a href="' + root + n[0] + '"' +
            (n[2] === section ? ' aria-current="page"' : '') + '>' + esc(n[1]) + '</a></li>';
        }).join('') + '</ul></nav></div>';
    }
    if (f) {
      f.className = 'site-footer';
      f.innerHTML = '<div class="wrap"><p>' + esc(S.name || 'Góc nhỏ') + ', ' + new Date().getFullYear() + '.</p>' +
        '<p>' + (!/^([a-f0-9]{32}|eyJ.*)$/i.test(String(S.tmdbKey || '').trim()) ? 'Poster phim lấy từ Wikipedia.' :
          'Dữ liệu phim từ TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.') + '</p></div>';
    }
  }

  window.App = {
    root: root, esc: esc, param: param, avg: avg,
    fmtScore: fmtScore, fmtDate: fmtDate, filmKey: filmKey,
    sortByWatched: sortByWatched, sortByDate: sortByDate, assetUrl: assetUrl,
    notice: notice, json: json, refocus: refocus, text: getText, md: md,
    posterHTML: posterHTML, filmCard: filmCard, postRow: postRow
  };

  buildChrome();
})();
