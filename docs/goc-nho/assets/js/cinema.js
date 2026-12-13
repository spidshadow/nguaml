/* Trang danh sách phim: tìm kiếm, lọc thể loại, sắp xếp */
(async function () {
  'use strict';

  var entries = await App.json('data/movies.json');
  var grid = document.getElementById('grid');
  var tally = document.getElementById('tally');
  var chipsEl = document.getElementById('genres');
  var qEl = document.getElementById('q');
  var sortEl = document.getElementById('sort');

  var items = entries.map(function (e) { return Object.assign({}, e); });
  var state = { q: '', sort: 'recent', genre: '' };
  var pending = false;

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; render(); });
  }

  /* Bỏ dấu để gõ "tinh yeu" vẫn ra "Tình yêu" */
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  }
  function byWatched(a, b) { return String(b.watched || '').localeCompare(String(a.watched || '')); }

  var SORTS = {
    recent: byWatched,
    score: function (a, b) { return (b.rating - a.rating) || byWatched(a, b); },
    low: function (a, b) { return (a.rating - b.rating) || byWatched(a, b); },
    year: function (a, b) { return (Number(b.year) || 0) - (Number(a.year) || 0) || byWatched(a, b); },
    az: function (a, b) { return String(a.title || '').localeCompare(String(b.title || ''), 'vi'); }
  };

  function visible() {
    var q = norm(state.q);
    return items.filter(function (m) {
      if (state.genre && (m.genres || []).indexOf(state.genre) === -1) return false;
      if (!q) return true;
      return norm([m.title, m.original_title, m.director].concat(m.genres || []).join(' ')).indexOf(q) > -1;
    }).sort(SORTS[state.sort]);
  }

  function renderTally() {
    var rated = items.filter(function (m) { return m.rating != null && m.rating !== '' && !isNaN(Number(m.rating)); });
    if (!rated.length) { tally.textContent = ''; return; }
    var best = rated.slice().sort(SORTS.score)[0];
    tally.innerHTML = 'Đã xem <strong>' + items.length + '</strong> phim, điểm trung bình <strong>' +
      App.fmtScore(App.avg(rated.map(function (m) { return Number(m.rating); }))) +
      '</strong>, cao nhất là <strong>' + App.esc(best.title || 'Phim #' + best.tmdb) + '</strong> (' + App.fmtScore(best.rating) + ').';
  }

  var chipSig = null;
  function renderChips() {
    var count = {};
    items.forEach(function (m) { (m.genres || []).forEach(function (g) { count[g] = (count[g] || 0) + 1; }); });
    var names = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b, 'vi'); });
    if (!names.length) { chipsEl.hidden = true; return; }
    chipsEl.hidden = false;
    /* Chỉ vẽ lại nút khi danh sách thể loại đổi, để không làm mất chỗ đang bấm bằng bàn phím */
    var sig = names.map(function (g) { return g + count[g]; }).join('|') + '#' + state.genre;
    if (sig === chipSig) return;
    chipSig = sig;
    chipsEl.innerHTML = [''].concat(names).map(function (g) {
      return '<button type="button" class="chip" data-g="' + App.esc(g) + '" aria-pressed="' + (state.genre === g) + '">' +
        (g ? App.esc(g) + ' (' + count[g] + ')' : 'Tất cả') + '</button>';
    }).join('');
  }

  function render() {
    renderTally();
    renderChips();
    if (!items.length) {
      grid.innerHTML = '<p class="empty">Chưa có phim nào. Thêm phim đầu tiên vào data/movies.json, hoặc dùng trang cinema/add.html để tạo đoạn JSON nhanh.</p>';
      return;
    }
    var list = visible();
    grid.innerHTML = list.length
      ? list.map(App.filmCard).join('')
      : '<p class="empty">Không có phim nào khớp. Thử bỏ bớt bộ lọc hoặc đổi từ khóa.</p>';
  }

  qEl.addEventListener('input', function () { state.q = qEl.value; render(); });
  sortEl.addEventListener('change', function () { state.sort = sortEl.value; render(); });
  chipsEl.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    state.genre = b.getAttribute('data-g');
    render();
    App.refocus(chipsEl, 'data-g', state.genre);
  });

  render();

  if (!entries.length) return;
  if (!TMDB.hasKey && window.SITE.showSetupHints !== false) {
    App.notice('Chưa có TMDB API key nên poster lấy tạm từ Wikipedia, năm và thể loại lấy từ data/movies.json. Muốn đủ thông tin thì dán key vào assets/js/config.js.');
  }
  await TMDB.resolveAll(entries, {
    onEach: function (m, i) { items[i] = m; schedule(); }
  });
  if (TMDB.hasKey && TMDB.failed() && window.SITE.showSetupHints !== false) {
    App.notice('Có phim chưa lấy được dữ liệu từ TMDB. Kiểm tra lại API key hoặc ID phim trong data/movies.json.');
  }
})();
