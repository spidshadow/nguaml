/* Trang cinema/add.html: tạo đoạn JSON cho một phim mới */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var today = new Date();
  $('watched').value = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');

  $('form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var ref = TMDB.parseRef($('ref').value);
    if (!ref) {
      App.notice('Chưa đọc được link hoặc ID. Hãy dán link dạng themoviedb.org/movie/129 hoặc chỉ số ID.');
      return;
    }

    var entry = { tmdb: ref.tmdb };
    if (ref.type === 'tv') entry.type = 'tv';
    entry.rating = Number($('rating').value);
    entry.watched = $('watched').value;
    if ($('note').value.trim()) entry.note = $('note').value.trim();
    if ($('review').value.trim()) entry.review = $('review').value.trim();

    var text = JSON.stringify(entry, null, 2).split('\n').map(function (l) { return '  ' + l; }).join('\n') + ',';
    $('out').value = text;
    $('result').hidden = false;
    $('copied').textContent = '';

    /* Xem trước poster để chắc là đúng phim */
    var pv = $('preview');
    pv.innerHTML = '';
    if (TMDB.hasKey) {
      var m = await TMDB.resolve({ tmdb: ref.tmdb, type: ref.type });
      if (m.title) {
        pv.innerHTML = '<div class="poster' + (m.poster ? '' : ' is-empty') + '">' + App.posterHTML(m) + '</div>' +
          '<div><strong>' + App.esc(m.title) + '</strong><br>' + App.esc(m.year || '') + '</div>';
      } else {
        pv.textContent = 'Không tìm thấy phim với ID này trên TMDB. Kiểm tra lại link.';
      }
    }
  });

  $('copy').addEventListener('click', async function () {
    var out = $('out');
    try {
      await navigator.clipboard.writeText(out.value);
    } catch (err) {
      out.select();
      document.execCommand('copy');
    }
    $('copied').textContent = 'Đã sao chép.';
  });
})();
