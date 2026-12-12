/* cy12 的数学小组 — 共享交互层：章节折叠 + 搜索 */
(function () {
  'use strict';

  /* ── 章节：默认折叠，点击展开 / 再点收回 ────────────────── */
  var chapterButtons = document.querySelectorAll('.chapter-row');
  Array.prototype.forEach.call(chapterButtons, function (btn) {
    btn.addEventListener('click', function () {
      var panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (!panel) return;
      var opened = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!opened));
      panel.classList.toggle('is-open', !opened);
      // 收起时立刻移出交互与无障碍树，展开动画期间仍保持可访问
      panel.inert = opened;
      panel.setAttribute('aria-hidden', String(opened));
    });
  });

  /* ── 文章底部「回到顶部」──────────────────────────────────── */
  var topButtons = document.querySelectorAll('[data-scroll-top]');
  Array.prototype.forEach.call(topButtons, function (btn) {
    btn.addEventListener('click', function () {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* ── 搜索 ────────────────────────────────────────────────── */
  var searchBtn = document.getElementById('searchBtn');
  var overlay = document.getElementById('searchModal');
  var input = document.getElementById('searchInput');
  var results = document.getElementById('searchResults');

  if (searchBtn && overlay && input && results) {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.article-row'));
    var articles = rows.map(function (row) {
      var titleEl = row.querySelector('.article-title');
      return {
        title: row.getAttribute('data-title') || (titleEl ? titleEl.textContent.trim() : ''),
        summary: row.getAttribute('data-summary') || '',
        tags: row.getAttribute('data-tags') || '',
        chapter: row.getAttribute('data-chapter') || '',
        href: row.getAttribute('href') || ''
      };
    });

    var counter = document.getElementById('articleCount');
    if (counter) counter.textContent = articles.length + ' 篇';

    var activeIndex = -1;
    var lastFocused = null;

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function highlight(text, query) {
      var safe = escapeHtml(text);
      if (!query) return safe;
      var pattern = escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        return safe.replace(new RegExp(pattern, 'gi'), function (m) { return '<mark>' + m + '</mark>'; });
      } catch (e) { return safe; }
    }

    function render(query) {
      var q = query.trim();
      activeIndex = -1;
      if (!q) { results.innerHTML = ''; return; }
      var needle = q.toLowerCase();
      var hits = articles.filter(function (a) {
        return (a.title + ' ' + a.summary + ' ' + a.tags + ' ' + a.chapter).toLowerCase().indexOf(needle) !== -1;
      });
      if (!hits.length) {
        results.innerHTML = '<p class="search-empty">没有匹配的笔记</p>';
        return;
      }
      results.innerHTML = hits.map(function (a) {
        return '<a class="search-hit" href="' + escapeHtml(a.href) + '">' +
          (a.chapter ? '<span class="hit-chapter">' + escapeHtml(a.chapter) + '</span>' : '') +
          '<span class="hit-title">' + highlight(a.title, q) + '</span>' +
          (a.summary ? '<span class="hit-summary">' + escapeHtml(a.summary.slice(0, 70)) + '</span>' : '') +
          '</a>';
      }).join('');
    }

    function hits() { return Array.prototype.slice.call(results.querySelectorAll('.search-hit')); }

    function setActive(index) {
      var list = hits();
      if (!list.length) return;
      if (index < 0) index = list.length - 1;
      if (index >= list.length) index = 0;
      activeIndex = index;
      list.forEach(function (el, i) { el.classList.toggle('is-active', i === activeIndex); });
      list[activeIndex].scrollIntoView({ block: 'nearest' });
    }

    function openSearch() {
      lastFocused = document.activeElement;
      overlay.hidden = false;
      input.value = '';
      render('');
      input.focus();
    }

    function closeSearch() {
      overlay.hidden = true;
      if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    searchBtn.addEventListener('click', openSearch);
    input.addEventListener('input', function () { render(input.value); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeSearch(); });
    results.addEventListener('mousemove', function (e) {
      var hit = e.target.closest ? e.target.closest('.search-hit') : null;
      if (hit) setActive(hits().indexOf(hit));
    });

    document.addEventListener('keydown', function (e) {
      var tag = document.activeElement ? document.activeElement.tagName : '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA';

      if (e.key === '/' && overlay.hidden && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); openSearch(); return;
      }
      if (overlay.hidden) return;

      if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIndex + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIndex - 1); }
      else if (e.key === 'Enter') {
        var list = hits();
        if (!list.length) return;
        e.preventDefault();
        window.location.href = list[activeIndex >= 0 ? activeIndex : 0].getAttribute('href');
      }
    });
  }
})();
