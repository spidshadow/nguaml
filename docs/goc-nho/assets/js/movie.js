/* Trang chi tiết một bộ phim: ?id=129 (phim) hoặc ?id=tv-1396 (phim bộ) */
(async function () {
  'use strict';

  var rootEl = document.getElementById('movie-root');
  var entries = App.sortByWatched(await App.json('data/movies.json'));
  var id = App.param('id');
  var idx = entries.findIndex(function (e) { return App.filmKey(e) === id; });

  if (idx === -1) {
    rootEl.innerHTML = '<div class="page-head"><h1>Không tìm thấy phim này</h1>' +
      '<p class="lead">Đường dẫn có thể bị sai hoặc phim đã bị xóa khỏi danh sách.</p>' +
      '<a class="btn" href="./">Về danh sách phim</a></div>';
    return;
  }

  var entry = entries[idx];
  var m = await TMDB.resolve(entry, { overview: true });
  var title = m.title || 'Phim #' + m.tmdb;
  document.title = title + ' - ' + (window.SITE.name || '');

  var hasScore = m.rating != null && m.rating !== '' && !isNaN(Number(m.rating));
  var facts = [];
  if (m.year) facts.push(['Năm', m.year]);
  if (m.director) facts.push(['Đạo diễn', m.director]);
  if (m.runtime) facts.push(['Thời lượng', m.runtime + ' phút']);
  if (m.genres && m.genres.length) facts.push(['Thể loại', m.genres.join(', ')]);
  if (m.watched) facts.push(['Xem ngày', App.fmtDate(m.watched)]);

  var showOriginal = m.original_title && m.original_title !== title;

  rootEl.innerHTML =
    '<article class="movie">' +
      '<aside><div class="poster' + (m.poster ? '' : ' is-empty') + '">' + App.posterHTML(m) + '</div></aside>' +
      '<div>' +
        '<h1>' + App.esc(title) + '</h1>' +
        (showOriginal ? '<p class="original">' + App.esc(m.original_title) + '</p>' : '') +
        (facts.length
          ? '<dl class="facts">' + facts.map(function (f) {
              return '<div><dt>' + f[0] + '</dt><dd>' + App.esc(f[1]) + '</dd></div>';
            }).join('') + '</dl>'
          : '') +
        (hasScore
          ? '<div class="verdict"><span class="big">' + App.fmtScore(m.rating) + '</span><span class="of">/10</span></div>' +
            '<div class="meter" role="img" aria-label="Điểm ' + App.fmtScore(m.rating) + ' trên 10"><span style="width:' + Math.max(0, Math.min(100, Number(m.rating) * 10)) + '%"></span></div>'
          : '') +
        (m.note ? '<p class="movie-note">' + App.esc(m.note) + '</p>' : '') +
        '<h2>Review</h2>' +
        (m.review
          ? '<div class="prose">' + App.md(m.review) + '</div>'
          : '<p class="empty">Chưa có review cho phim này.</p>') +
        (m.overview
          ? '<details><summary>Nội dung phim</summary><p>' + App.esc(m.overview) + '</p></details>'
          : '') +
        (m.tmdbUrl ? '<p style="margin-top:24px;font-size:.88rem"><a href="' + App.esc(m.tmdbUrl) + '" target="_blank" rel="noopener">Xem trên TMDB</a></p>' : '') +
      '</div>' +
    '</article>' +
    '<nav class="pager" id="pager" aria-label="Phim trước và sau"></nav>';

  /* Phim kế bên: "Mới hơn" là phim xem sau, "Cũ hơn" là phim xem trước */
  var newer = entries[idx - 1], older = entries[idx + 1];
  var neighbors = await Promise.all([newer, older].map(function (e) { return e ? TMDB.resolve(e) : null; }));
  var pager = document.getElementById('pager');
  function link(n, label, cls) {
    return n ? '<a class="' + cls + '" href="movie.html?id=' + encodeURIComponent(App.filmKey(n)) + '"><small>' + label + '</small><span>' +
      App.esc(n.title || 'Phim #' + n.tmdb) + '</span></a>' : '';
  }
  pager.innerHTML = link(neighbors[1], 'Xem trước đó', 'prev') + link(neighbors[0], 'Xem sau đó', 'next');
  if (!pager.innerHTML) pager.hidden = true;
})();
