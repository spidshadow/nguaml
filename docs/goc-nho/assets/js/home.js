/* Trang chủ */
(async function () {
  'use strict';

  var results = await Promise.all([
    App.json('data/movies.json'),
    App.json('data/projects.json'),
    App.json('data/posts.json')
  ]);
  var movies = results[0], projects = results[1], posts = results[2];

  function setText(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }

  /* Số liệu trên các dòng mục chính */
  var scores = movies.map(function (m) { return Number(m.rating); }).filter(function (n) { return !isNaN(n); });
  setText('meta-cinema', movies.length
    ? movies.length + ' phim, điểm trung bình ' + App.fmtScore(App.avg(scores))
    : 'Chưa có phim nào');
  setText('meta-portfolio', projects.length ? projects.length + ' dự án' : 'Chưa có dự án nào');
  setText('meta-blog', posts.length ? posts.length + ' bài' : 'Chưa có bài nào');

  /* Yapping mới nhất */
  if (posts.length) {
    document.getElementById('posts-section').hidden = false;
    document.getElementById('home-posts').innerHTML = App.sortByDate(posts).slice(0, 3).map(App.postRow).join('');
  }

  /* Phim mới xem + tem thư */
  if (!movies.length) return;
  if (!TMDB.hasKey && window.SITE.showSetupHints !== false) {
    App.notice('Chưa có TMDB API key nên poster lấy tạm từ Wikipedia. Muốn đủ thông tin phim thì dán key vào assets/js/config.js.');
  }

  var latest = App.sortByWatched(movies).slice(0, 6);
  var resolved = await TMDB.resolveAll(latest);

  document.getElementById('recent-section').hidden = false;
  document.getElementById('recent').innerHTML = resolved.map(App.filmCard).join('');

  var first = resolved[0];
  var stamp = document.getElementById('stamp');
  stamp.href = 'cinema/movie.html?id=' + encodeURIComponent(App.filmKey(first));
  stamp.innerHTML =
    (first.poster
      ? '<div class="poster">' + App.posterHTML(first) + '</div>'
      : '<span class="stamp-count">' + movies.length + '</span>') +
    '<span class="stamp-cap">Vừa xem<b>' + App.esc(first.title || 'Phim #' + first.tmdb) + '</b></span>';
  stamp.hidden = false;
})();
