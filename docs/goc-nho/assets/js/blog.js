/* Trang danh sách bài Yapping: đọc data/posts.json */
(async function () {
  'use strict';

  var posts = App.sortByDate(await App.json('data/posts.json'));
  var listEl = document.getElementById('list');
  var tagsEl = document.getElementById('tags');
  var tag = '';

  function renderTags() {
    var names = [];
    posts.forEach(function (p) { (p.tags || []).forEach(function (t) { if (names.indexOf(t) === -1) names.push(t); }); });
    if (names.length < 2) { tagsEl.hidden = true; return; }
    tagsEl.hidden = false;
    tagsEl.innerHTML = [''].concat(names).map(function (t) {
      return '<button type="button" class="chip" data-t="' + App.esc(t) + '" aria-pressed="' + (tag === t) + '">' + (t ? App.esc(t) : 'Tất cả') + '</button>';
    }).join('');
  }

  function render() {
    renderTags();
    if (!posts.length) {
      listEl.innerHTML = '<p class="empty">Chưa có bài nào. Viết bài đầu tiên: tạo file .md trong blog/posts/ rồi khai báo trong data/posts.json.</p>';
      return;
    }
    var shown = posts.filter(function (p) { return !tag || (p.tags || []).indexOf(tag) > -1; });
    listEl.innerHTML = shown.map(App.postRow).join('');
  }

  tagsEl.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    tag = b.getAttribute('data-t');
    render();
    App.refocus(tagsEl, 'data-t', tag);
  });

  render();
})();
