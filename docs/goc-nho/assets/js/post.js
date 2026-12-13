/* Trang một bài Yapping: ?slug=ten-bai (đọc blog/posts/ten-bai.md) */
(async function () {
  'use strict';

  var rootEl = document.getElementById('post-root');
  var posts = App.sortByDate(await App.json('data/posts.json'));
  var slug = App.param('slug');
  var idx = posts.findIndex(function (p) { return p.slug === slug; });

  function notFound(msg) {
    rootEl.innerHTML = '<div class="page-head"><h1>Không tìm thấy bài này</h1><p class="lead">' + App.esc(msg) + '</p>' +
      '<a class="btn" href="./">Về danh sách bài</a></div>';
  }

  if (idx === -1) { notFound('Đường dẫn có thể bị sai hoặc bài đã bị xóa.'); return; }

  var p = posts[idx];
  var body;
  try {
    body = await App.text('blog/posts/' + encodeURIComponent(p.slug) + '.md');
  } catch (e) {
    notFound('Bài có trong data/posts.json nhưng thiếu file blog/posts/' + p.slug + '.md.');
    return;
  }

  var words = body.trim().split(/\s+/).length;
  var minutes = Math.max(1, Math.round(words / 200));
  document.title = p.title + ' - ' + (window.SITE.name || '');

  var older = posts[idx + 1], newer = posts[idx - 1];
  function link(n, label, cls) {
    return n ? '<a class="' + cls + '" href="post.html?slug=' + encodeURIComponent(n.slug) + '"><small>' + label + '</small><span>' + App.esc(n.title) + '</span></a>' : '';
  }

  rootEl.innerHTML =
    '<article>' +
      '<header class="post-head">' +
        '<a class="back" href="./">Tất cả bài Yapping</a>' +
        '<h1>' + App.esc(p.title) + '</h1>' +
        '<div class="post-meta">' + App.fmtDate(p.date) + ', đọc khoảng ' + minutes + ' phút' +
          ((p.tags && p.tags.length) ? ', thẻ: ' + p.tags.map(App.esc).join(', ') : '') + '</div>' +
      '</header>' +
      '<div class="prose">' + App.md(body) + '</div>' +
    '</article>' +
    '<nav class="pager" aria-label="Bài trước và sau">' + link(older, 'Bài cũ hơn', 'prev') + link(newer, 'Bài mới hơn', 'next') + '</nav>';
})();
