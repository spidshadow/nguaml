/* Trang Portfolio: đọc data/projects.json */
(async function () {
  'use strict';

  var projects = (await App.json('data/projects.json')).slice().sort(function (a, b) {
    return (Number(b.year) || 0) - (Number(a.year) || 0);
  });
  var worksEl = document.getElementById('works');
  var catsEl = document.getElementById('cats');
  var cat = '';

  function work(p) {
    return '<article class="work">' +
      '<div class="year">' + App.esc(p.year || '') + '</div>' +
      '<div>' +
        '<h3>' + App.esc(p.title) + '</h3>' +
        (p.role ? '<div class="role">' + App.esc(p.role) + '</div>' : '') +
        (p.summary ? '<p>' + App.esc(p.summary) + '</p>' : '') +
        (p.link && /^https?:\/\//i.test(p.link) ? '<a class="btn is-ghost" href="' + App.esc(p.link) + '" target="_blank" rel="noopener">Xem dự án</a>' : '') +
        ((p.tags && p.tags.length) ? '<ul class="tags">' + p.tags.map(function (t) { return '<li>' + App.esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>' +
      '<div class="thumb">' + (p.image ? '<img src="' + App.esc(App.assetUrl(p.image)) + '" alt="Ảnh dự án ' + App.esc(p.title) + '" loading="lazy">' : '') + '</div>' +
    '</article>';
  }

  function renderCats() {
    var names = [];
    projects.forEach(function (p) { if (p.category && names.indexOf(p.category) === -1) names.push(p.category); });
    if (names.length < 2) { catsEl.hidden = true; return; }
    catsEl.hidden = false;
    catsEl.innerHTML = [''].concat(names).map(function (c) {
      return '<button type="button" class="chip" data-c="' + App.esc(c) + '" aria-pressed="' + (cat === c) + '">' + (c ? App.esc(c) : 'Tất cả') + '</button>';
    }).join('');
  }

  function render() {
    renderCats();
    if (!projects.length) {
      worksEl.innerHTML = '<p class="empty">Chưa có dự án nào. Thêm dự án đầu tiên vào data/projects.json.</p>';
      return;
    }
    worksEl.innerHTML = projects.filter(function (p) { return !cat || p.category === cat; }).map(work).join('');
  }

  catsEl.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    cat = b.getAttribute('data-c');
    render();
    App.refocus(catsEl, 'data-c', cat);
  });

  render();
})();
