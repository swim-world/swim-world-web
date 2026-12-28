/* ═══════════════════════════════════════════════════════════════════
   js/app.js — 어푸어푸 풀장 UI 로직 (8개 탭 + 꾸미기 + 채팅)
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var NF = new Intl.NumberFormat('ko-KR');

  var CFG = window.SWIM_CONFIG || {};
  var APP_NAME = CFG.APP_NAME || '어푸어푸 풀장';
  var POOLS = Array.isArray(window.FSK_POOLS) ? window.FSK_POOLS : [];
  var POOL_BY_SLUG = new Map();
  var POOL_BY_LABEL = new Map();
  function poolLabel(p) { return p.name + ' (' + p.city + ')'; }
  POOLS.forEach(function (p) {
    POOL_BY_SLUG.set(p.slug, p);
    var l = poolLabel(p);
    if (!POOL_BY_LABEL.has(l)) POOL_BY_LABEL.set(l, p);
  });

  var SIDO_ORDER = ['서울', '경기', '인천', '강원', '대전', '세종', '충북', '충남', '대구', '경북', '부산', '울산', '경남', '광주', '전북', '전남', '제주'];

  /* ─────────────── 앱 상태 ─────────────── */
  var mode = 'local';
  var clientId = '';
  var profile = null;
  var world = null;
  var bus = null;
  var currentTab = 'pool';
  var onlineCount = 1;
  var reviews = [], items = [], qna = [], logs = [], tips = [], market = [];

  var poolFilter = { sido: '전체', q: '', shown: 24 };

  var REVIEW_TAG_GROUPS = [
    { key: 'water', label: '수질', opts: ['깨끗해요', '보통이에요', '아쉬워요'] },
    { key: 'crowd', label: '혼잡도', opts: ['한적해요', '적당해요', '붐벼요'] },
    { key: 'temp', label: '수온', opts: ['따뜻해요', '적당해요', '차가워요'] }
  ];
  var reviewState = { selectedPool: null, rating: 5, tags: { water: '', crowd: '', temp: '' }, ratingFilter: '전체', filterQ: '' };
  var itemState = { cat: '전체', sort: 'new', rating: 5 };
  var qnaState = { cat: '전체', open: {} };
  var tipState = { cat: '전체', bookmarkOnly: false };
  var marketState = { cat: '전체', q: '', onSaleOnly: true };
  var tipsLoadSeq = 0, marketLoadSeq = 0;
  var ITEM_CATS = ['수영복', '수모', '수경', '오리발/장비', '케어'];
  var QNA_CATS = ['호흡', '자세', '초급반', '장비', '매너'];
  var TIP_CATS = ['영법·자세', '호흡', '장비관리', '자유수영 매너', '다이어트·체력', '대회·기록'];
  var MARKET_CATS = ['수영복', '수모', '수경', '오리발·장비', '가방·기타'];
  var MARKET_CONDS = ['새상품', '거의 새것', '사용감 있음'];
  var MARKET_STATUSES = ['판매중', '예약중', '거래완료'];

  /* ─────────────── 유틸 ─────────────── */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }
  function fmtMinutes(m) {
    m = Math.max(0, parseInt(m, 10) || 0);
    if (!m) return '0분';
    var h = Math.floor(m / 60), r = m % 60;
    return h ? (r ? h + '시간 ' + r + '분' : h + '시간') : r + '분';
  }
  function paceText(dist, min) {
    if (!dist || !min) return '';
    var s = Math.round(min * 60 / dist * 100);
    return "페이스 " + Math.floor(s / 60) + "'" + pad2(s % 60) + '"/100m';
  }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }
  function catClass(cat) {
    return ({ '호흡': 'cat-blue', '자세': 'cat-green', '초급반': 'cat-gold', '장비': 'cat-coral', '매너': 'cat-purple',
      '수영복': 'cat-blue', '수모': 'cat-gold', '수경': 'cat-green', '오리발/장비': 'cat-coral', '케어': 'cat-pink',
      '영법·자세': 'cat-blue', '장비관리': 'cat-coral', '자유수영 매너': 'cat-purple', '다이어트·체력': 'cat-green', '대회·기록': 'cat-gold',
      '오리발·장비': 'cat-coral', '가방·기타': 'cat-pink' })[cat] || 'cat-blue';
  }
  function starsHTML(n) {
    n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    var s = '';
    for (var i = 1; i <= 5; i++) s += (i <= n) ? '★' : '<span class="off">★</span>';
    return '<span class="stars" aria-label="별점 ' + n + '점 (5점 만점)">' + s + '</span>';
  }

  var toastTimer = 0;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
  }

  function openModal(el) { el.hidden = false; document.body.classList.add('modal-open'); }
  function closeModal(el) {
    el.hidden = true;
    if ($$('.modal').every(function (m) { return m.hidden; })) document.body.classList.remove('modal-open');
  }
  function bindModals() {
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (!e.target.closest('[data-close]')) return;
        if (m.id === 'creatorModal') { closeCreator(); return; }
        closeModal(m);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      $$('.modal').forEach(function (m) {
        if (m.hidden) return;
        if (m.id === 'creatorModal') { closeCreator(); return; }
        closeModal(m);
      });
      var pop = $('#emotePop'); if (pop) pop.hidden = true;
    });
  }

  function buildStarPicker(container, initial, onChange) {
    var value = initial;
    function render() {
      container.innerHTML = '';
      for (var i = 1; i <= 5; i++) {
        (function (i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'star-btn' + (i <= value ? ' is-on' : '');
          b.textContent = '★';
          b.setAttribute('aria-label', i + '점');
          b.setAttribute('aria-pressed', i === value ? 'true' : 'false');
          b.addEventListener('click', function () { value = i; render(); onChange(value); });
          container.appendChild(b);
        })(i);
      }
    }
    render();
    return { get: function () { return value; }, set: function (v) { value = v; render(); } };
  }

  /* ═══════════════════════════════════════════════════════════════════
     탭 네비게이션
     ═══════════════════════════════════════════════════════════════════ */
  function initTabs() {
    $$('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
    });
  }
  function switchTab(tab) {
    currentTab = tab;
    $$('.tab-btn').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && b.scrollIntoView) { try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    });
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + tab); });
    if (world) world.setActive(tab === 'pool');
    var pop = $('#emotePop'); if (pop) pop.hidden = true;
    var v = $('#view-' + tab);
    if (v) v.scrollTop = 0;
    if (tab === 'pools') { renderPools(); }
    if (tab === 'reviews') { loadReviews(); }
    if (tab === 'items') { loadItems(); }
    if (tab === 'qna') { loadQna(); }
    if (tab === 'log') { loadLogs(); }
    if (tab === 'tips') { loadTips(); }
    if (tab === 'market') { loadMarket(); }
  }

  /* ═══════════════════════════════════════════════════════════════════
     2. 전국 자유수영 리스트 (pools-data.js · 794곳)
     ═══════════════════════════════════════════════════════════════════ */
  var sidoCounts = {};
  function initPools() {
    POOLS.forEach(function (p) { sidoCounts[p.sido] = (sidoCounts[p.sido] || 0) + 1; });

    $('#poolTotal').textContent = NF.format(POOLS.length);

    // 상단 요약 통계
    var c50 = POOLS.filter(function (p) { return p.length === '50m'; }).length;
    var cFin = POOLS.filter(function (p) { return p.fins === '가능' || p.fins === '일부가능'; }).length;
    var cWeek = POOLS.filter(function (p) { return p.weekendOpen; }).length;
    $('#poolStats').innerHTML =
      '<span class="pill pill-blue">🏊 50m 풀 ' + c50 + '곳</span>' +
      '<span class="pill pill-green">🦶 오리발 가능 ' + cFin + '곳</span>' +
      '<span class="pill pill-gold">📅 주말 가능 ' + cWeek + '곳</span>';

    // 시·도 칩
    var chips = $('#sidoChips');
    var html = '<button type="button" class="fchip" data-sido="전체" aria-pressed="true">전체 ' + POOLS.length + '</button>';
    SIDO_ORDER.forEach(function (sido) {
      if (!sidoCounts[sido]) return;
      html += '<button type="button" class="fchip" data-sido="' + esc(sido) + '" aria-pressed="false">' + esc(sido) + ' ' + sidoCounts[sido] + '</button>';
    });
    chips.innerHTML = html;
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sido]'); if (!b) return;
      poolFilter.sido = b.getAttribute('data-sido');
      poolFilter.shown = 24;
      renderPools();
    });

    var search = $('#poolSearch');
    search.addEventListener('input', function () {
      poolFilter.q = search.value.trim();
      poolFilter.shown = 24;
      $('#poolSearchClear').hidden = !poolFilter.q;
      renderPools();
    });
    $('#poolSearchClear').addEventListener('click', function () {
      search.value = ''; poolFilter.q = ''; poolFilter.shown = 24;
      $('#poolSearchClear').hidden = true; renderPools(); search.focus();
    });
    $('#poolReset').addEventListener('click', function () {
      poolFilter = { sido: '전체', q: '', shown: 24 };
      search.value = ''; $('#poolSearchClear').hidden = true;
      renderPools();
    });
    $('#poolMore').addEventListener('click', function () {
      poolFilter.shown += 24; renderPools();
    });

    var list = $('#poolList');
    list.addEventListener('click', function (e) {
      var card = e.target.closest('.pool-card'); if (!card) return;
      var slug = card.getAttribute('data-slug');
      if (e.target.closest('[data-act="review"]')) { goReviewForPool(slug); return; }
      openPoolDetail(slug);
    });
    list.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('.pool-card');
      if (card && e.target === card) { e.preventDefault(); openPoolDetail(card.getAttribute('data-slug')); }
    });

    $('#poolModalBody').addEventListener('click', function (e) {
      var b = e.target.closest('[data-detail-review]');
      if (b) goReviewForPool(b.getAttribute('data-detail-review'));
    });

    renderPools();
  }

  function reviewCountBySlug() {
    var m = {};
    reviews.forEach(function (r) { if (r.poolSlug) m[r.poolSlug] = (m[r.poolSlug] || 0) + 1; });
    return m;
  }

  function filteredPools() {
    var list = POOLS;
    if (poolFilter.sido !== '전체') list = list.filter(function (p) { return p.sido === poolFilter.sido; });
    if (poolFilter.q) {
      var nq = norm(poolFilter.q);
      list = list.filter(function (p) {
        return norm([p.name, p.city, p.sido, p.sigungu, p.address, p.length, p.fee, p.note].join(' ')).indexOf(nq) >= 0;
      });
    }
    return list;
  }

  function weekdayText(p) {
    return String(p.weekday || '평일 자유수영 시간표 확인 필요').replace(/^평일\s+/, '');
  }

  function poolCardHTML(p, counts) {
    var closed = p.status === 'closed';
    var lenCls = p.length === '50m' ? 'pill-blue' : (p.length === '25m' ? 'pill-gold' : 'pill-gray');
    var finsCls = (p.fins === '가능') ? 'pill-green' : (p.fins === '불가' ? 'pill-red' : (p.fins === '일부가능' ? 'pill-gold' : 'pill-gray'));
    var weekday = closed ? (p.statusNote || '현재 휴장 중') : weekdayText(p);
    var rc = counts ? (counts[p.slug] || 0) : 0;
    return '' +
      '<article class="pool-card px-card" data-slug="' + esc(p.slug) + '" role="button" tabindex="0" aria-label="' + esc(p.name) + ' 상세 보기">' +
        '<div class="pool-card-top">' +
          '<div><h3>' + esc(p.name) + '</h3><p class="pool-city">' + esc(p.city) + ' · ' + esc(p.region || p.sido) + '</p></div>' +
          '<span class="pill ' + lenCls + '">' + esc(p.length || '규격?') + '</span>' +
        '</div>' +
        '<div class="pool-tags">' +
          '<span class="pill">💰 ' + esc(p.fee || '요금 확인') + '</span>' +
          '<span class="pill ' + finsCls + '">🦶 오리발 ' + esc(p.fins || '확인필요') + '</span>' +
          (closed ? '<span class="pill pill-red">휴장 중</span>' : (p.weekendOpen ? '<span class="pill pill-green">주말 가능</span>' : '<span class="pill pill-gray">주말 없음</span>')) +
        '</div>' +
        '<p class="pool-time"><b>평일</b>' + esc(weekday) + '</p>' +
        '<div class="pool-card-actions">' +
          '<button type="button" class="px-btn px-btn--sm px-btn--blue" data-act="detail">상세 보기</button>' +
          '<button type="button" class="px-btn px-btn--sm px-btn--coral" data-act="review">⭐ 리뷰 보기·쓰기</button>' +
          (rc ? '<span class="pool-review-count">리뷰 ' + rc + '개</span>' : '') +
        '</div>' +
      '</article>';
  }

  function renderPools() {
    if (!$('#poolList')) return;
    var list = filteredPools();
    var counts = reviewCountBySlug();
    var shown = list.slice(0, poolFilter.shown);

    $$('#sidoChips [data-sido]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-sido') === poolFilter.sido ? 'true' : 'false');
    });

    var label = (poolFilter.sido !== '전체' ? poolFilter.sido + ' ' : '') + (poolFilter.q ? '"' + poolFilter.q + '" ' : '');
    $('#poolResultCount').innerHTML = label + '수영장 <b>' + NF.format(list.length) + '</b>곳 · 전체 ' + NF.format(POOLS.length) + '곳';
    $('#poolReset').hidden = !(poolFilter.sido !== '전체' || poolFilter.q);

    if (!list.length) {
      $('#poolList').innerHTML = '<div class="empty" style="grid-column:1/-1"><span class="empty-ico" aria-hidden="true">🔍</span>조건에 맞는 수영장이 없어요.<br>검색어를 바꾸거나 시·도 필터를 풀어보세요!</div>';
      $('#poolMore').hidden = true;
      return;
    }
    $('#poolList').innerHTML = shown.map(function (p) { return poolCardHTML(p, counts); }).join('');
    var more = $('#poolMore');
    if (list.length > poolFilter.shown) {
      more.hidden = false;
      more.textContent = '수영장 더 보기 (' + shown.length + ' / ' + NF.format(list.length) + '곳)';
    } else more.hidden = true;
  }

  function detailRow(label, value) {
    return '<div class="detail-row"><span>' + esc(label) + '</span><p>' + value + '</p></div>';
  }
  function openPoolDetail(slug) {
    var p = POOL_BY_SLUG.get(slug); if (!p) return;
    var closed = p.status === 'closed';
    var mapUrl = 'https://map.kakao.com/?q=' + encodeURIComponent(p.name + ' ' + (p.address || ''));
    var rows = '';
    rows += detailRow('평일', esc(closed ? (p.statusNote || '현재 휴장 중') : weekdayText(p)));
    rows += detailRow('토요일', esc(p.sat || '자유수영 없음'));
    rows += detailRow('일요일', esc(p.sun || '자유수영 없음'));
    if (p.holiday) rows += detailRow('공휴일', esc(p.holiday));
    rows += detailRow('요금', esc(p.fee || '확인 필요'));
    rows += detailRow('오리발', esc((p.fins || '확인필요') + (p.finsNote ? ' · ' + p.finsNote : '')));
    rows += detailRow('휴관일', esc(p.closed || '공식 안내 확인 필요'));
    rows += detailRow('주소', esc(p.address || '공식 안내 확인 필요'));
    if (p.tel) rows += detailRow('전화', '<a href="tel:' + esc(p.tel.replace(/[^0-9+]/g, '')) + '">' + esc(p.tel) + '</a>');
    var spec = [p.lanes, p.depth ? '수심 ' + p.depth : '', p.length].filter(Boolean).join(' · ');
    if (spec) rows += detailRow('규격', esc(spec));
    if (p.note) rows += detailRow('꿀팁', esc(p.note));
    if (p.varyWeeks) rows += detailRow('참고', '주차별 운영 패턴이 있는 시간대가 있어요.');

    var pills = '<span class="pill ' + (p.length === '50m' ? 'pill-blue' : 'pill-gold') + '">' + esc(p.length || '규격?') + '</span>' +
      '<span class="pill">🦶 오리발 ' + esc(p.fins || '확인필요') + '</span>' +
      (closed ? '<span class="pill pill-red">휴장 중</span>' : (p.weekendOpen ? '<span class="pill pill-green">주말 가능</span>' : '<span class="pill pill-gray">주말 없음</span>'));

    var links = '';
    links += '<button type="button" class="px-btn px-btn--coral" data-detail-review="' + esc(p.slug) + '">⭐ 이 수영장 리뷰 보기 / 쓰기</button>';
    links += '<a class="px-btn px-btn--blue" href="' + mapUrl + '" target="_blank" rel="noopener">🗺️ 지도에서 보기</a>';
    if (p.url && /^https?:\/\//i.test(p.url)) links += '<a class="px-btn px-btn--ghost" href="' + esc(p.url) + '" target="_blank" rel="noopener">🔗 공식 안내</a>';
    if (p.src && /^https?:\/\//i.test(p.src)) links += '<a class="px-btn px-btn--ghost" href="' + esc(p.src) + '" target="_blank" rel="noopener">📄 자유수영 시간표 원본</a>';

    $('#poolModalBody').innerHTML =
      '<div class="detail-head">' +
        '<div class="detail-pills">' + pills + '</div>' +
        '<h2 id="poolModalTitle">' + esc(p.name) + '</h2>' +
        '<p class="detail-city">' + esc(p.city) + ' · ' + esc(p.region || p.sido) + '</p>' +
      '</div>' +
      '<div class="detail-grid">' + rows + '</div>' +
      '<div class="detail-actions">' + links + '</div>' +
      '<p class="detail-note">2026년 12월 기준 공개 안내를 정리한 정보예요. 시간·요금·오리발 규정은 바뀔 수 있으니 방문 전 전화로 한 번 더 확인해 주세요!</p>';
    openModal($('#poolModal'));
  }

  /* ═══════════════════════════════════════════════════════════════════
     3. 개인 수영 기록
     ═══════════════════════════════════════════════════════════════════ */
  function initLog() {
    $('#logDate').value = todayStr();
    $('#logForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var date = $('#logDate').value || todayStr();
      var poolName = $('#logPool').value.trim();
      var distanceM = parseInt($('#logDist').value, 10) || 0;
      var durationMin = parseInt($('#logMin').value, 10) || 0;
      var stroke = $('#logStroke').value;
      var memo = $('#logMemo').value.trim();
      if (!poolName) { toast('수영장 이름을 적어 주세요!'); $('#logPool').focus(); return; }
      if (distanceM <= 0 && durationMin <= 0) { toast('거리나 시간을 하나 이상 입력해 주세요!'); $('#logDist').focus(); return; }
      try {
        var item = await SwimStore.addSwimLog({ date: date, poolName: poolName, distanceM: distanceM, durationMin: durationMin, stroke: stroke, memo: memo });
        logs.push(item);
        sortLogs();
        renderLogs();
        $('#logDist').value = ''; $('#logMin').value = ''; $('#logMemo').value = '';
        toast('수영 기록을 저장했어요! 🏊');
      } catch (err) {
        console.error(err);
        toast('저장에 실패했어요. 잠시 후 다시 시도해 주세요.');
      }
    });
    $('#logList').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-del-log]'); if (!b) return;
      var id = b.getAttribute('data-del-log');
      try {
        await SwimStore.deleteSwimLog(id);
        logs = logs.filter(function (l) { return l.id !== id; });
        renderLogs();
        toast('기록을 삭제했어요');
      } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
    });
  }
  function sortLogs() {
    logs.sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }
  async function loadLogs() {
    try { logs = await SwimStore.listSwimLogs(); } catch (e) { console.error(e); logs = []; }
    sortLogs();
    renderLogs();
  }
  function renderLogs() {
    var totalDist = 0, totalMin = 0, monthDist = 0, monthCount = 0;
    var ym = todayStr().slice(0, 7);
    logs.forEach(function (l) {
      var d = Number(l.distanceM) || 0, m = Number(l.durationMin) || 0;
      totalDist += d; totalMin += m;
      if (String(l.date || '').slice(0, 7) === ym) { monthCount++; monthDist += d; }
    });
    $('#logTotalDist').textContent = NF.format(totalDist) + ' m';
    $('#logTotalKm').textContent = (totalDist / 1000).toFixed(2) + ' km';
    $('#logMonthCount').textContent = monthCount + '회';
    $('#logMonthDist').textContent = '이번 달 ' + NF.format(monthDist) + ' m';
    $('#logTotalMin').textContent = fmtMinutes(totalMin);
    $('#logTotalCount').textContent = '총 ' + logs.length + '회';
    $('#logListCount').textContent = logs.length + '건';

    if (!logs.length) {
      $('#logList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">📒</span>아직 기록이 없어요.<br>오늘 수영한 거리와 시간을 첫 기록으로 남겨 볼까요? 🏊</div>';
      return;
    }
    $('#logList').innerHTML = logs.map(function (l) {
      var parts = String(l.date || '').split('-');
      var mmdd = parts.length === 3 ? parts[1] + '.' + parts[2] : String(l.date || '');
      var year = parts.length === 3 ? parts[0] : '';
      var pace = paceText(Number(l.distanceM) || 0, Number(l.durationMin) || 0);
      return '' +
        '<article class="log-card px-card">' +
          '<div class="log-date"><b>' + esc(mmdd) + '</b><span>' + esc(year) + '</span></div>' +
          '<div class="log-main">' +
            '<h4>' + esc(l.poolName || '수영장') + '</h4>' +
            '<div class="log-pills">' +
              '<span class="pill pill-blue">🏊 ' + NF.format(Number(l.distanceM) || 0) + ' m</span>' +
              '<span class="pill pill-gold">⏱️ ' + esc(fmtMinutes(l.durationMin)) + '</span>' +
              '<span class="pill pill-green">' + esc(l.stroke || '자유형') + '</span>' +
            '</div>' +
            (l.memo ? '<p class="log-memo">' + esc(l.memo) + '</p>' : '') +
            (pace ? '<p class="log-pace">' + esc(pace) + '</p>' : '') +
          '</div>' +
          '<button type="button" class="icon-btn" data-del-log="' + esc(l.id) + '" aria-label="이 기록 삭제">🗑</button>' +
        '</article>';
    }).join('');
  }

  /* ═══════════════════════════════════════════════════════════════════
     4. 수영장 리뷰
     ═══════════════════════════════════════════════════════════════════ */
  var reviewStarPicker = null;

  function initReviews() {
    reviewStarPicker = buildStarPicker($('#reviewStars'), 5, function (v) { reviewState.rating = v; });

    // 태그 그룹 (수질 / 혼잡도 / 수온)
    $('#reviewTags').innerHTML = REVIEW_TAG_GROUPS.map(function (g) {
      return '<div class="tag-group" data-group-wrap="' + g.key + '">' +
        '<span class="field-label">' + esc(g.label) + '</span>' +
        g.opts.map(function (o) {
          return '<button type="button" class="tag-pick" data-group="' + g.key + '" data-val="' + esc(o) + '" aria-pressed="false">' + esc(o) + '</button>';
        }).join('') +
      '</div>';
    }).join('');
    $('#reviewTags').addEventListener('click', function (e) {
      var b = e.target.closest('.tag-pick'); if (!b) return;
      var g = b.getAttribute('data-group'), v = b.getAttribute('data-val');
      reviewState.tags[g] = (reviewState.tags[g] === v) ? '' : v;
      $$('#reviewTags .tag-pick').forEach(function (x) {
        var gg = x.getAttribute('data-group'), vv = x.getAttribute('data-val');
        x.setAttribute('aria-pressed', reviewState.tags[gg] === vv ? 'true' : 'false');
      });
    });

    // 수영장 검색 + 추천 드롭다운
    var poolInput = $('#reviewPool');
    var suggest = $('#poolSuggest');
    function showSuggest() {
      var q = norm(poolInput.value);
      var base = POOLS;
      var matches;
      if (!q) matches = POOLS.slice(0, 8);
      else {
        var exact = POOL_BY_LABEL.get(poolInput.value.trim());
        if (exact) matches = [exact];
        else matches = POOLS.filter(function (p) { return norm(p.name + p.city).indexOf(q) >= 0; }).slice(0, 8);
        // 이름으로 시작하는 곳을 먼저
        matches.sort(function (a, b) { return (norm(a.name).indexOf(q) === 0 ? 0 : 1) - (norm(b.name).indexOf(q) === 0 ? 0 : 1); });
      }
      if (!matches.length) {
        suggest.innerHTML = '<div class="sug-none">검색 결과가 없어요. 이름을 조금 다르게 적어 보세요!</div>';
      } else {
        suggest.innerHTML = matches.map(function (p, i) {
          return '<button type="button" data-idx="' + i + '"><span>' + esc(p.name) + '</span><span class="sug-city">' + esc(p.city) + ' · ' + esc(p.length) + '</span></button>';
        }).join('');
        suggest._matches = matches;
      }
      suggest.hidden = false;
    }
    function hideSuggest() { suggest.hidden = true; }
    poolInput.addEventListener('focus', function () { showSuggest(); });
    poolInput.addEventListener('input', function () {
      var val = poolInput.value.trim();
      var exact = POOL_BY_LABEL.get(val);
      if (!exact) {
        var byName = POOLS.filter(function (p) { return p.name === val; });
        if (byName.length === 1) exact = byName[0];
      }
      if (exact) selectReviewPool(exact, false); else clearReviewPool();
      showSuggest();
    });
    poolInput.addEventListener('blur', function () { setTimeout(hideSuggest, 160); });
    suggest.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('button[data-idx]'); if (!b) return;
      e.preventDefault();
      var p = (suggest._matches || [])[Number(b.getAttribute('data-idx'))];
      if (p) selectReviewPool(p, true);
      hideSuggest();
    });
    poolInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !suggest.hidden && suggest._matches && suggest._matches.length && !reviewState.selectedPool) {
        e.preventDefault();
        var p = suggest._matches[0];
        selectReviewPool(p, true); hideSuggest();
      }
    });

    // 별점 필터
    renderReviewFilterChips();
    $('#reviewFilter').addEventListener('input', function () {
      reviewState.filterQ = $('#reviewFilter').value.trim();
      renderReviews();
    });

    $('#reviewForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var p = reviewState.selectedPool;
      if (!p) {
        var val = poolInput.value.trim();
        if (val) { var ex = POOL_BY_LABEL.get(val) || POOLS.filter(function (x) { return x.name === val; })[0]; if (ex) { p = ex; selectReviewPool(ex, false); } }
      }
      if (!p) { toast('목록에서 리뷰할 수영장을 골라 주세요!'); poolInput.focus(); return; }
      var text = $('#reviewText').value.trim();
      if (!text) { toast('한 줄 후기를 적어 주세요!'); $('#reviewText').focus(); return; }
      try {
        var item = await SwimStore.addPoolReview({
          poolSlug: p.slug, poolName: p.name, city: p.city, nickname: profile.nickname,
          rating: reviewState.rating, water: reviewState.tags.water, crowd: reviewState.tags.crowd, temp: reviewState.tags.temp, text: text
        });
        reviews.unshift(item);
        reviews.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
        $('#reviewText').value = '';
        reviewState.tags = { water: '', crowd: '', temp: '' };
        $$('#reviewTags .tag-pick').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        renderReviews();
        renderPools();
        toast('리뷰가 등록됐어요! ⭐');
      } catch (err) {
        console.error(err);
        toast('리뷰 등록에 실패했어요. Supabase 설정을 확인해 주세요.');
      }
    });

    $('#reviewList').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-del-review]'); if (!b) return;
      var id = b.getAttribute('data-del-review');
      try {
        await SwimStore.deletePoolReview(id);
        reviews = reviews.filter(function (r) { return r.id !== id; });
        renderReviews(); renderPools();
        toast('리뷰를 삭제했어요');
      } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
    });
  }

  function selectReviewPool(p, refilter) {
    reviewState.selectedPool = p;
    $('#reviewPool').value = poolLabel(p);
    var info = $('#reviewPoolInfo');
    info.hidden = false;
    info.innerHTML = '🎯 <b>' + esc(p.name) + '</b> · ' + esc(p.city) + ' · ' + esc(p.length || '규격?') + ' · ' + esc(p.fee || '요금 확인') +
      '<br>수질 · 혼잡도 · 수온 태그와 별점을 골라 후기를 남겨 주세요!';
    if (refilter) {
      $('#reviewFilter').value = p.name;
      reviewState.filterQ = p.name;
      reviewState.ratingFilter = '전체';
      renderReviewFilterChips();
      renderReviews();
    }
  }
  function clearReviewPool() {
    reviewState.selectedPool = null;
    $('#reviewPoolInfo').hidden = true;
  }

  var RATING_FILTERS = [
    { key: '전체', label: '전체' },
    { key: '4+', label: '⭐ 4점 이상' },
    { key: '3-', label: '⭐ 3점 이하' },
    { key: 'mine', label: '🙋 내가 쓴 리뷰' }
  ];
  function renderReviewFilterChips() {
    $('#reviewRatingFilter').innerHTML = RATING_FILTERS.map(function (f) {
      return '<button type="button" class="fchip" data-rf="' + esc(f.key) + '" aria-pressed="' + (reviewState.ratingFilter === f.key ? 'true' : 'false') + '">' + f.label + '</button>';
    }).join('');
  }
  $('#reviewRatingFilter').addEventListener('click', function (e) {
    var b = e.target.closest('[data-rf]'); if (!b) return;
    reviewState.ratingFilter = b.getAttribute('data-rf');
    renderReviewFilterChips();
    renderReviews();
  });

  async function loadReviews() {
    try { reviews = await SwimStore.listPoolReviews(); } catch (e) { console.error(e); reviews = []; }
    reviews.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    renderReviews();
    renderPools();
  }

  function renderReviews() {
    var q = norm(reviewState.filterQ);
    var list = reviews.filter(function (r) {
      if (q && norm([r.poolName, r.city, r.nickname, r.text].join(' ')).indexOf(q) < 0) return false;
      if (reviewState.ratingFilter === '4+' && (Number(r.rating) || 0) < 4) return false;
      if (reviewState.ratingFilter === '3-' && (Number(r.rating) || 0) >= 4) return false;
      if (reviewState.ratingFilter === 'mine' && !r.mine) return false;
      return true;
    });
    var summary = $('#reviewSummary');
    if (reviews.length) {
      var avg = list.reduce(function (a, r) { return a + (Number(r.rating) || 0); }, 0) / (list.length || 1);
      summary.innerHTML = '리뷰 <b>' + list.length + '</b>건' + (list.length ? ' · 평균 <b>★ ' + avg.toFixed(1) + '</b>' : '') +
        ' <span class="sample-badge">예시</span> 배지는 앱 체험용 샘플이에요';
    } else summary.innerHTML = '';

    if (!list.length) {
      $('#reviewList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">⭐</span>' +
        (reviewState.filterQ || reviewState.ratingFilter !== '전체' ? '조건에 맞는 리뷰가 없어요.<br>검색어나 필터를 바꿔 보세요!' : '아직 리뷰가 없어요.<br>첫 번째 수영장 리뷰를 남겨 주세요!') + '</div>';
      return;
    }
    $('#reviewList').innerHTML = list.map(function (r) {
      var tags = '';
      if (r.water) tags += '<span class="pill pill-blue">💧 ' + esc(r.water) + '</span>';
      if (r.crowd) tags += '<span class="pill pill-gold">👥 ' + esc(r.crowd) + '</span>';
      if (r.temp) tags += '<span class="pill pill-red">♨️ ' + esc(r.temp) + '</span>';
      return '' +
        '<article class="review-card px-card">' +
          '<div class="review-head">' +
            '<div><h4>' + esc(r.poolName) + (r.sample ? ' <span class="sample-badge">예시</span>' : '') + '</h4>' +
            '<p class="meta">' + esc(r.city || '') + (r.city ? ' · ' : '') + esc(r.nickname || '수영러') + ' · ' + esc(fmtDate(r.createdAt)) + '</p></div>' +
            starsHTML(r.rating) +
          '</div>' +
          (tags ? '<div class="review-tags">' + tags + '</div>' : '') +
          '<p class="review-text">' + esc(r.text) + '</p>' +
          (r.mine ? '<div class="card-foot"><span class="pill pill-green">내가 쓴 리뷰</span><button type="button" class="link-btn" data-del-review="' + esc(r.id) + '">🗑 삭제</button></div>' : '') +
        '</article>';
    }).join('');
  }

  function goReviewForPool(slug) {
    var p = POOL_BY_SLUG.get(slug); if (!p) return;
    closeModal($('#poolModal'));
    switchTab('reviews');
    selectReviewPool(p, true);
    var form = $('#reviewForm');
    setTimeout(function () {
      try { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { form.scrollIntoView(); }
      try { $('#reviewText').focus({ preventScroll: true }); } catch (e) {}
    }, 60);
    toast('🎯 ' + p.name + ' 리뷰를 남겨 주세요!');
  }

  /* ═══════════════════════════════════════════════════════════════════
     5. 수영 아이템 추천·후기
     ═══════════════════════════════════════════════════════════════════ */
  function initItems() {
    buildStarPicker($('#itemStars'), 5, function (v) { itemState.rating = v; });
    renderItemCatChips();

    $('#itemCatFilter').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ic]'); if (!b) return;
      itemState.cat = b.getAttribute('data-ic');
      renderItemCatChips(); renderItems();
    });
    $('#itemSort').addEventListener('change', function () { itemState.sort = $('#itemSort').value; renderItems(); });

    $('#itemForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var product = $('#itemName').value.trim();
      var brand = $('#itemBrand').value.trim();
      var category = $('#itemCat').value;
      var priceRange = $('#itemPrice').value;
      var pros = $('#itemPros').value.trim();
      var cons = $('#itemCons').value.trim();
      if (!product) { toast('제품명을 적어 주세요!'); $('#itemName').focus(); return; }
      if (!pros && !cons) { toast('추천하는 점이나 아쉬운 점을 하나 이상 적어 주세요!'); $('#itemPros').focus(); return; }
      try {
        var item = await SwimStore.addItemReview({
          category: category, brand: brand, product: product, priceRange: priceRange, rating: itemState.rating,
          pros: pros, cons: cons, nickname: profile.nickname
        });
        items.unshift(item);
        items.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
        $('#itemName').value = ''; $('#itemBrand').value = ''; $('#itemPros').value = ''; $('#itemCons').value = '';
        itemState.cat = '전체'; renderItemCatChips(); renderItems();
        toast('아이템 후기가 등록됐어요! 🛍️');
      } catch (err) {
        console.error(err);
        toast('후기 등록에 실패했어요. Supabase 설정을 확인해 주세요.');
      }
    });

    $('#itemList').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-del-item]'); if (!b) return;
      var id = b.getAttribute('data-del-item');
      try {
        await SwimStore.deleteItemReview(id);
        items = items.filter(function (it) { return it.id !== id; });
        renderItemCatChips(); renderItems();
        toast('후기를 삭제했어요');
      } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
    });
  }

  function renderItemCatChips() {
    var counts = { '전체': items.length };
    items.forEach(function (it) { counts[it.category] = (counts[it.category] || 0) + 1; });
    var cats = ['전체'].concat(ITEM_CATS);
    $('#itemCatFilter').innerHTML = cats.map(function (c) {
      return '<button type="button" class="fchip" data-ic="' + esc(c) + '" aria-pressed="' + (itemState.cat === c ? 'true' : 'false') + '">' + esc(c) + ' ' + (counts[c] || 0) + '</button>';
    }).join('');
  }

  async function loadItems() {
    try { items = await SwimStore.listItemReviews(); } catch (e) { console.error(e); items = []; }
    items.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    renderItemCatChips();
    renderItems();
  }

  function renderItems() {
    var list = items.filter(function (it) { return itemState.cat === '전체' || it.category === itemState.cat; });
    if (itemState.sort === 'rating') {
      list = list.slice().sort(function (a, b) {
        return (Number(b.rating) || 0) - (Number(a.rating) || 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
    }
    $('#itemCount').textContent = list.length + '건';
    if (!list.length) {
      $('#itemList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">🛍️</span>' +
        (itemState.cat !== '전체' ? '이 카테고리에는 아직 후기가 없어요.<br>첫 후기를 남겨 주세요!' : '아직 아이템 후기가 없어요.<br>애용하는 수영템을 소개해 주세요!') + '</div>';
      return;
    }
    $('#itemList').innerHTML = list.map(function (it) {
      return '' +
        '<article class="item-card px-card">' +
          '<div class="item-head">' +
            '<span class="cat-badge ' + catClass(it.category) + '">' + esc(it.category) + '</span>' +
            (it.sample ? '<span class="sample-badge">예시</span>' : '') +
            starsHTML(it.rating) +
          '</div>' +
          '<h4>' + (it.brand ? '<span class="brand">' + esc(it.brand) + '</span>' : '') + esc(it.product) + '</h4>' +
          '<div class="item-meta">' +
            (it.priceRange ? '<span class="pill">💰 ' + esc(it.priceRange) + '</span>' : '') +
            '<span>' + esc(it.nickname || '수영러') + ' · ' + esc(fmtDate(it.createdAt)) + '</span>' +
          '</div>' +
          '<div class="pros-cons">' +
            (it.pros ? '<p class="pros"><b>👍 추천</b>' + esc(it.pros) + '</p>' : '') +
            (it.cons ? '<p class="cons"><b>🤔 아쉬움</b>' + esc(it.cons) + '</p>' : '') +
          '</div>' +
          (it.mine ? '<div class="card-foot"><span class="pill pill-green">내가 쓴 후기</span><button type="button" class="link-btn" data-del-item="' + esc(it.id) + '">🗑 삭제</button></div>' : '') +
        '</article>';
    }).join('');
  }

  /* ═══════════════════════════════════════════════════════════════════
     6. 수영 고민 Q&A
     ═══════════════════════════════════════════════════════════════════ */
  function initQna() {
    renderQnaCatChips();
    $('#qnaCatFilter').addEventListener('click', function (e) {
      var b = e.target.closest('[data-qc]'); if (!b) return;
      qnaState.cat = b.getAttribute('data-qc');
      renderQnaCatChips(); renderQna();
    });
    $('#qnaOpenForm').addEventListener('click', function () {
      var wrap = $('#qnaFormWrap');
      wrap.hidden = !wrap.hidden;
      if (!wrap.hidden) {
        try { wrap.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
        setTimeout(function () { try { $('#qnaTitle').focus({ preventScroll: true }); } catch (e) {} }, 120);
      }
    });
    $('#qnaFormCancel').addEventListener('click', function () { $('#qnaFormWrap').hidden = true; });

    $('#qnaFormWrap').addEventListener('submit', async function (e) {
      e.preventDefault();
      var title = $('#qnaTitle').value.trim();
      var body = $('#qnaBody').value.trim();
      var category = $('#qnaCat').value;
      if (!title) { toast('질문 제목을 적어 주세요!'); $('#qnaTitle').focus(); return; }
      try {
        var post = await SwimStore.addQna({ category: category, title: title, body: body, nickname: profile.nickname });
        qna.unshift(post);
        $('#qnaTitle').value = ''; $('#qnaBody').value = '';
        $('#qnaFormWrap').hidden = true;
        qnaState.cat = '전체'; qnaState.open[post.id] = true;
        renderQnaCatChips(); renderQna();
        toast('질문을 올렸어요! 💬');
      } catch (err) {
        console.error(err);
        toast('질문 등록에 실패했어요. Supabase 설정을 확인해 주세요.');
      }
    });

    var list = $('#qnaList');
    list.addEventListener('click', async function (e) {
      var voteBtn = e.target.closest('[data-vote]');
      if (voteBtn) {
        var card = voteBtn.closest('.qna-card');
        var postId = card.getAttribute('data-id');
        var kind = voteBtn.getAttribute('data-vote');
        voteBtn.disabled = true;
        try {
          var res = await SwimStore.toggleQnaVote(postId, kind);
          var post = null;
          for (var i = 0; i < qna.length; i++) if (qna[i].id === postId) post = qna[i];
          if (post) {
            post.empathy = res.empathy; post.helpful = res.helpful;
            post.myVotes = post.myVotes || {};
            post.myVotes[kind] = res.active;
            if (res.active) toast(kind === 'empathy' ? '공감을 눌렀어요 💗' : '도움됐어요를 눌렀어요 💡');
          }
          renderQna();
        } catch (err) { console.error(err); voteBtn.disabled = false; toast('잠시 후 다시 시도해 주세요.'); }
        return;
      }
      var tg = e.target.closest('[data-toggle-replies]');
      if (tg) {
        var id = tg.getAttribute('data-toggle-replies');
        qnaState.open[id] = !qnaState.open[id];
        renderQna();
        return;
      }
      var del = e.target.closest('[data-del-qna]');
      if (del) {
        var did = del.getAttribute('data-del-qna');
        try {
          await SwimStore.deleteQna(did);
          qna = qna.filter(function (q) { return q.id !== did; });
          renderQnaCatChips(); renderQna();
          toast('질문을 삭제했어요');
        } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
      }
    });
    list.addEventListener('submit', async function (e) {
      var form = e.target.closest('.reply-form'); if (!form) return;
      e.preventDefault();
      var postId = form.getAttribute('data-reply-form');
      var input = form.querySelector('input');
      var text = input.value.trim();
      if (!text) { toast('답변 내용을 적어 주세요!'); input.focus(); return; }
      var btn = form.querySelector('button'); if (btn) btn.disabled = true;
      try {
        var reply = await SwimStore.addReply(postId, text);
        var post = null;
        for (var i = 0; i < qna.length; i++) if (qna[i].id === postId) post = qna[i];
        if (post) { post.replies = post.replies || []; post.replies.push(reply); qnaState.open[postId] = true; }
        renderQna();
        toast('답변을 달았어요! 💬');
      } catch (err) { console.error(err); if (btn) btn.disabled = false; toast('답변 등록에 실패했어요.'); }
    });
  }

  function renderQnaCatChips() {
    var counts = {};
    qna.forEach(function (q) { counts[q.category] = (counts[q.category] || 0) + 1; });
    var cats = ['전체'].concat(QNA_CATS);
    $('#qnaCatFilter').innerHTML = cats.map(function (c) {
      var n = c === '전체' ? qna.length : (counts[c] || 0);
      return '<button type="button" class="fchip" data-qc="' + esc(c) + '" aria-pressed="' + (qnaState.cat === c ? 'true' : 'false') + '">' + esc(c) + ' ' + n + '</button>';
    }).join('');
  }

  async function loadQna() {
    try { qna = await SwimStore.listQna(); } catch (e) { console.error(e); qna = []; }
    qna.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    renderQnaCatChips();
    renderQna();
  }

  function replyHTML(r) {
    return '<div class="reply">' +
      '<div class="reply-head"><b>' + esc(r.nickname || '수영러') + '</b>' + (r.sample ? '<span class="sample-badge">예시</span>' : '') +
      '<span class="meta">' + esc(fmtDate(r.createdAt)) + '</span></div>' +
      '<p>' + esc(r.body) + '</p>' +
    '</div>';
  }

  function renderQna() {
    var list = qna.filter(function (q) { return qnaState.cat === '전체' || q.category === qnaState.cat; });
    $('#qnaCount').textContent = list.length + '개';
    if (!list.length) {
      $('#qnaList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">💬</span>' +
        (qnaState.cat !== '전체' ? '이 카테고리에는 아직 질문이 없어요.<br>첫 질문을 올려 볼까요?' : '아직 질문이 없어요.<br>수영 고민을 편하게 물어봐요!') + '</div>';
      return;
    }
    $('#qnaList').innerHTML = list.map(function (q) {
      var replies = q.replies || [];
      var open = !!qnaState.open[q.id];
      var my = q.myVotes || {};
      var repliesHTML = '';
      if (open) {
        repliesHTML = '<div class="replies">' +
          (replies.length ? replies.map(replyHTML).join('') : '<p class="reply-empty">아직 답변이 없어요. 첫 답변을 남겨 주세요!</p>') +
          '<form class="reply-form" data-reply-form="' + esc(q.id) + '" autocomplete="off">' +
            '<input type="text" maxlength="300" placeholder="따뜻한 답변을 남겨 보세요" aria-label="답변 내용">' +
            '<button type="submit" class="px-btn px-btn--sm px-btn--blue">답변 달기</button>' +
          '</form>' +
        '</div>';
      }
      return '' +
        '<article class="qna-card px-card" data-id="' + esc(q.id) + '">' +
          '<div class="qna-top">' +
            '<span class="cat-badge ' + catClass(q.category) + '">' + esc(q.category) + '</span>' +
            (q.sample ? '<span class="sample-badge">예시</span>' : '') +
            '<span class="meta">' + esc(q.nickname || '수영러') + ' · ' + esc(fmtDate(q.createdAt)) + '</span>' +
          '</div>' +
          '<h4>' + esc(q.title) + '</h4>' +
          (q.body ? '<p class="qna-body">' + esc(q.body) + '</p>' : '') +
          '<div class="qna-actions">' +
            '<button type="button" class="vote-btn' + (my.empathy ? ' is-on' : '') + '" data-vote="empathy" aria-pressed="' + (my.empathy ? 'true' : 'false') + '">💗 공감 <b>' + (q.empathy || 0) + '</b></button>' +
            '<button type="button" class="vote-btn' + (my.helpful ? ' is-on' : '') + '" data-vote="helpful" aria-pressed="' + (my.helpful ? 'true' : 'false') + '">💡 도움됐어요 <b>' + (q.helpful || 0) + '</b></button>' +
            '<button type="button" class="reply-toggle" data-toggle-replies="' + esc(q.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">💬 답변 ' + replies.length + (open ? ' ▲' : ' ▼') + '</button>' +
            (q.mine ? '<button type="button" class="link-btn" data-del-qna="' + esc(q.id) + '">🗑 삭제</button>' : '') +
          '</div>' +
          repliesHTML +
        '</article>';
    }).join('');
  }

  /* ═══════════════════════════════════════════════════════════════════
     7. 💡 수영 팁
     ═══════════════════════════════════════════════════════════════════ */
  function initTips() {
    renderTipCatChips();
    $('#tipCatFilter').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tc]'); if (!b) return;
      tipState.cat = b.getAttribute('data-tc');
      renderTipCatChips(); renderTips();
    });
    $('#tipBookmarkOnly').addEventListener('click', function () {
      tipState.bookmarkOnly = !tipState.bookmarkOnly;
      $('#tipBookmarkOnly').setAttribute('aria-pressed', tipState.bookmarkOnly ? 'true' : 'false');
      renderTips();
    });
    $('#tipForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var title = $('#tipTitle').value.trim();
      var body = $('#tipBody').value.trim();
      var category = $('#tipCat').value;
      if (!title) { toast('팁 제목을 적어 주세요!'); $('#tipTitle').focus(); return; }
      if (!body) { toast('팁 내용을 적어 주세요!'); $('#tipBody').focus(); return; }
      try {
        var tip = await SwimStore.addTip({ category: category, title: title, body: body, nickname: profile.nickname });
        tipsLoadSeq++; // 탭 진입 직후 늦게 도착하는 이전 목록 응답이 새 글을 덮어쓰지 않게
        tips.unshift(tip);
        tips.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
        $('#tipTitle').value = ''; $('#tipBody').value = '';
        tipState.cat = '전체'; renderTipCatChips(); renderTips();
        toast('수영 팁을 올렸어요! 💡');
      } catch (err) {
        console.error(err);
        toast('팁 등록에 실패했어요. Supabase 설정을 확인해 주세요.');
      }
    });
    $('#tipList').addEventListener('click', async function (e) {
      var voteBtn = e.target.closest('[data-tip-vote]');
      if (voteBtn) {
        var card = voteBtn.closest('.tip-card');
        var tipId = card.getAttribute('data-id');
        var kind = voteBtn.getAttribute('data-tip-vote');
        var cur = null;
        for (var k = 0; k < tips.length; k++) if (tips[k].id === tipId) cur = tips[k];
        if (cur && cur.sample && mode === 'supabase') { toast('예시 팁은 체험용이라 투표할 수 없어요'); return; }
        voteBtn.disabled = true;
        try {
          var res = await SwimStore.toggleTipVote(tipId, kind);
          var tip = null;
          for (var i = 0; i < tips.length; i++) if (tips[i].id === tipId) tip = tips[i];
          if (tip) {
            tip.likes = res.likes; tip.bookmarks = res.bookmarks;
            tip.myVotes = tip.myVotes || {};
            tip.myVotes[kind] = res.active;
            if (res.active) toast(kind === 'like' ? '도움이 됐어요를 눌렀어요 👍' : '북마크에 저장했어요 🔖');
          }
          renderTips();
        } catch (err) { console.error(err); voteBtn.disabled = false; toast('잠시 후 다시 시도해 주세요.'); }
        return;
      }
      var del = e.target.closest('[data-del-tip]');
      if (del) {
        var did = del.getAttribute('data-del-tip');
        try {
          await SwimStore.deleteTip(did);
          tips = tips.filter(function (t) { return t.id !== did; });
          renderTipCatChips(); renderTips();
          toast('팁을 삭제했어요');
        } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
      }
    });
  }

  function renderTipCatChips() {
    var counts = {};
    tips.forEach(function (t) { counts[t.category] = (counts[t.category] || 0) + 1; });
    var cats = ['전체'].concat(TIP_CATS);
    $('#tipCatFilter').innerHTML = cats.map(function (c) {
      var n = c === '전체' ? tips.length : (counts[c] || 0);
      return '<button type="button" class="fchip" data-tc="' + esc(c) + '" aria-pressed="' + (tipState.cat === c ? 'true' : 'false') + '">' + esc(c) + ' ' + n + '</button>';
    }).join('');
  }

  async function loadTips() {
    var seq = ++tipsLoadSeq;
    var data;
    try { data = await SwimStore.listTips(); } catch (e) { console.error(e); data = []; }
    if (seq !== tipsLoadSeq) return;
    tips = data;
    tips.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    renderTipCatChips();
    renderTips();
  }

  function renderTips() {
    var list = tips.filter(function (t) {
      if (tipState.cat !== '전체' && t.category !== tipState.cat) return false;
      if (tipState.bookmarkOnly && !(t.myVotes && t.myVotes.bookmark)) return false;
      return true;
    });
    $('#tipCount').textContent = list.length + '개';
    if (!list.length) {
      var emptyMsg = tipState.bookmarkOnly
        ? '북마크한 팁이 아직 없어요.<br>마음에 드는 팁에 🔖 북마크를 눌러 보세요!'
        : (tipState.cat !== '전체' ? '이 태그에는 아직 팁이 없어요.<br>첫 팁을 남겨 주세요!' : '아직 수영 팁이 없어요.<br>나만의 꿀팁을 나눠 주세요!');
      $('#tipList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">💡</span>' + emptyMsg + '</div>';
      return;
    }
    $('#tipList').innerHTML = list.map(function (t) {
      var my = t.myVotes || {};
      return '' +
        '<article class="tip-card px-card" data-id="' + esc(t.id) + '">' +
          '<div class="tip-top">' +
            '<span class="cat-badge ' + catClass(t.category) + '">' + esc(t.category) + '</span>' +
            (t.sample ? '<span class="sample-badge">예시</span>' : '') +
            '<span class="meta">' + esc(t.nickname || '수영러') + ' · ' + esc(fmtDate(t.createdAt)) + '</span>' +
          '</div>' +
          '<h4>' + (my.bookmark ? '🔖 ' : '') + esc(t.title) + '</h4>' +
          '<p class="tip-body">' + esc(t.body) + '</p>' +
          '<div class="qna-actions tip-actions">' +
            '<button type="button" class="vote-btn' + (my.like ? ' is-on' : '') + '" data-tip-vote="like" aria-pressed="' + (my.like ? 'true' : 'false') + '">👍 도움이 됐어요 <b>' + (t.likes || 0) + '</b></button>' +
            '<button type="button" class="vote-btn' + (my.bookmark ? ' is-on' : '') + '" data-tip-vote="bookmark" aria-pressed="' + (my.bookmark ? 'true' : 'false') + '">🔖 북마크 <b>' + (t.bookmarks || 0) + '</b></button>' +
            (t.mine ? '<button type="button" class="link-btn" data-del-tip="' + esc(t.id) + '">🗑 삭제</button>' : '') +
          '</div>' +
        '</article>';
    }).join('');
  }

  /* ═══════════════════════════════════════════════════════════════════
     8. 🏷️ 수영 중고 판매
     ═══════════════════════════════════════════════════════════════════ */
  function priceText(p) {
    p = Math.max(0, parseInt(p, 10) || 0);
    return p === 0 ? '나눔 🎁' : NF.format(p) + '원';
  }
  function statusPillClass(s) {
    return s === '판매중' ? 'pill-green' : (s === '예약중' ? 'pill-gold' : 'pill-gray');
  }
  function contactHTML(contact) {
    var c = String(contact || '').trim();
    if (!c) return '';
    if (/^https?:\/\//i.test(c)) {
      return '<a class="market-link" href="' + esc(c) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(c) + '</a>';
    }
    return '<span>' + esc(c) + '</span>';
  }

  function initMarket() {
    renderMarketCatChips();
    $('#marketCatFilter').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mc]'); if (!b) return;
      marketState.cat = b.getAttribute('data-mc');
      renderMarketCatChips(); renderMarket();
    });
    $('#marketOnSaleOnly').addEventListener('click', function () {
      marketState.onSaleOnly = !marketState.onSaleOnly;
      $('#marketOnSaleOnly').setAttribute('aria-pressed', marketState.onSaleOnly ? 'true' : 'false');
      renderMarket();
    });
    $('#marketSearch').addEventListener('input', function () {
      marketState.q = this.value.trim();
      renderMarket();
    });
    $('#marketForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var title = $('#marketTitle').value.trim();
      var priceRaw = $('#marketPrice').value.trim();
      if (!title) { toast('상품 제목을 적어 주세요!'); $('#marketTitle').focus(); return; }
      if (priceRaw === '' || isNaN(parseInt(priceRaw, 10))) { toast('가격을 숫자로 적어 주세요! (나눔은 0)'); $('#marketPrice').focus(); return; }
      try {
        var post = await SwimStore.addMarket({
          title: title, category: $('#marketCat').value, condition: $('#marketCond').value, status: $('#marketStatus').value,
          price: priceRaw, tradeMethod: $('#marketTrade').value, region: $('#marketRegion').value.trim(),
          contact: $('#marketContact').value.trim(), description: $('#marketDesc').value.trim(), nickname: profile.nickname
        });
        marketLoadSeq++;
        market.unshift(post);
        market.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
        $('#marketTitle').value = ''; $('#marketPrice').value = ''; $('#marketRegion').value = ''; $('#marketContact').value = ''; $('#marketDesc').value = '';
        $('#marketStatus').value = '판매중'; $('#marketCond').value = '거의 새것';
        marketState.cat = '전체'; marketState.q = ''; $('#marketSearch').value = '';
        renderMarketCatChips(); renderMarket();
        toast('판매 글을 올렸어요! 🏷️');
      } catch (err) {
        console.error(err);
        toast('판매 글 등록에 실패했어요. Supabase 설정을 확인해 주세요.');
      }
    });
    $('#marketList').addEventListener('change', async function (e) {
      var sel = e.target.closest('[data-market-status]'); if (!sel) return;
      var id = sel.getAttribute('data-market-status');
      var status = sel.value;
      sel.disabled = true;
      try {
        var updated = await SwimStore.updateMarketStatus(id, status);
        for (var i = 0; i < market.length; i++) if (market[i].id === id) { market[i].status = updated.status; market[i].updatedAt = updated.updatedAt; }
        renderMarketCatChips(); renderMarket();
        toast('판매 상태를 "' + status + '"(으)로 바꿨어요');
      } catch (err) { console.error(err); sel.disabled = false; toast('상태 변경에 실패했어요.'); }
    });
    $('#marketList').addEventListener('click', async function (e) {
      var del = e.target.closest('[data-del-market]'); if (!del) return;
      var id = del.getAttribute('data-del-market');
      try {
        await SwimStore.deleteMarket(id);
        market = market.filter(function (p) { return p.id !== id; });
        renderMarketCatChips(); renderMarket();
        toast('상품을 삭제했어요');
      } catch (err) { console.error(err); toast('삭제에 실패했어요.'); }
    });
  }

  function renderMarketCatChips() {
    var counts = {};
    market.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    var cats = ['전체'].concat(MARKET_CATS);
    $('#marketCatFilter').innerHTML = cats.map(function (c) {
      var n = c === '전체' ? market.length : (counts[c] || 0);
      return '<button type="button" class="fchip" data-mc="' + esc(c) + '" aria-pressed="' + (marketState.cat === c ? 'true' : 'false') + '">' + esc(c) + ' ' + n + '</button>';
    }).join('');
  }

  async function loadMarket() {
    var seq = ++marketLoadSeq;
    var data;
    try { data = await SwimStore.listMarket(); } catch (e) { console.error(e); data = []; }
    if (seq !== marketLoadSeq) return;
    market = data;
    market.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    renderMarketCatChips();
    renderMarket();
  }

  function renderMarket() {
    var q = norm(marketState.q);
    var list = market.filter(function (p) {
      if (marketState.onSaleOnly && p.status !== '판매중') return false;
      if (marketState.cat !== '전체' && p.category !== marketState.cat) return false;
      if (q && norm([p.title, p.description, p.region, p.category].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
    $('#marketCount').textContent = list.length + '개';
    $('#marketResultCount').textContent = (marketState.onSaleOnly ? '판매중만 · ' : '전체 · ') + list.length + '개';
    if (!list.length) {
      var msg = marketState.onSaleOnly ? '판매중인 상품이 없어요.<br>"판매중만 보기"를 끄면 예약중·거래완료 상품도 볼 수 있어요.' : '아직 등록된 상품이 없어요.<br>첫 판매 글을 올려 보세요!';
      if (q) msg = '검색 결과가 없어요.<br>다른 검색어로 찾아보세요.';
      $('#marketList').innerHTML = '<div class="empty"><span class="empty-ico" aria-hidden="true">🏷️</span>' + msg + '</div>';
      return;
    }
    $('#marketList').innerHTML = list.map(function (p) {
      var statusSel = '';
      if (p.mine) {
        statusSel = '<label class="market-status-field">판매 상태 ' +
          '<select data-market-status="' + esc(p.id) + '" aria-label="판매 상태 변경">' +
          MARKET_STATUSES.map(function (s) { return '<option value="' + esc(s) + '"' + (p.status === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select></label>' +
          '<button type="button" class="link-btn" data-del-market="' + esc(p.id) + '">🗑 삭제</button>';
      }
      return '' +
        '<article class="market-card px-card" data-id="' + esc(p.id) + '">' +
          '<div class="market-top">' +
            '<span class="cat-badge ' + catClass(p.category) + '">' + esc(p.category) + '</span>' +
            '<span class="pill ' + statusPillClass(p.status) + ' status-pill">' + esc(p.status) + '</span>' +
            '<span class="pill pill-gray">' + esc(p.condition) + '</span>' +
            (p.sample ? '<span class="sample-badge">예시</span>' : '') +
            '<span class="meta">' + esc(p.nickname || '수영러') + ' · ' + esc(fmtDate(p.createdAt)) + '</span>' +
          '</div>' +
          '<div class="market-main">' +
            '<h4>' + esc(p.title) + '</h4>' +
            '<b class="market-price">' + esc(priceText(p.price)) + '</b>' +
          '</div>' +
          '<div class="market-pills">' +
            '<span class="pill pill-blue">🤝 ' + esc(p.tradeMethod || '직거래') + '</span>' +
            (p.region ? '<span class="pill pill-gold">📍 ' + esc(p.region) + '</span>' : '') +
          '</div>' +
          (p.description ? '<p class="market-desc">' + esc(p.description) + '</p>' : '') +
          (p.contact ? '<p class="market-contact">📮 <b>연락</b> ' + contactHTML(p.contact) + '</p>' : '') +
          (p.mine ? '<div class="market-foot">' +
            '<span class="pill pill-green">내가 올린 글</span>' +
            statusSel +
          '</div>' : '') +
        '</article>';
    }).join('');
  }

  /* ═══════════════════════════════════════════════════════════════════
     풀장: 채팅 · 이모트 · 핫바 · 월드 연결
     ═══════════════════════════════════════════════════════════════════ */
  var chatLines = [];
  function addChatLine(info) {
    chatLines.push(info);
    if (chatLines.length > 80) chatLines.shift();
    var feed = $('#chatFeed');
    if (!feed) return;
    var el = document.createElement('div');
    var kind = info.kind || 'npc';
    el.className = 'chat-line ' + (kind === 'me' ? 'is-me' : kind === 'npc' ? 'is-npc' : kind === 'system' ? 'is-system' : 'is-remote');
    var time = fmtTime(new Date());
    var html = '<span class="chat-time">' + esc(time) + '</span>';
    if (kind === 'npc') html += '<span class="chat-tag">데모</span><b>' + esc(info.name) + '</b>';
    else if (kind === 'me') html += '<b>나</b>';
    else if (kind === 'remote') html += '<b>' + esc(info.name) + '</b>';
    html += (info.emote ? '<span style="font-size:16px">' + esc(info.text) + '</span>' : esc(info.text));
    el.innerHTML = html;
    feed.appendChild(el);
    while (feed.children.length > 80) feed.removeChild(feed.firstChild);
    feed.scrollTop = feed.scrollHeight;
  }

  function doEmote(emoji) {
    if (!world) return;
    world.emote(emoji);
    addChatLine({ kind: 'me', name: '나', text: emoji, emote: true });
    if (bus) bus.send('emote', { id: clientId, nickname: profile.nickname, emoji: emoji });
    world.react('emote', emoji);
    var pop = $('#emotePop'); if (pop) pop.hidden = true;
  }

  function initChat() {
    $('#chatForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#chatInput');
      var text = input.value.trim().slice(0, 60);
      if (!text) { input.focus(); return; }
      world.say(text);
      addChatLine({ kind: 'me', name: '나', text: text });
      if (bus) bus.send('chat', { id: clientId, nickname: profile.nickname, text: text });
      world.react('chat', text);
      input.value = '';
      input.focus();
    });
    ['#emotePop', '#chatQuick'].forEach(function (sel) {
      var wrap = $(sel);
      if (!wrap) return;
      wrap.addEventListener('click', function (e) {
        var b = e.target.closest('[data-emote]'); if (!b) return;
        doEmote(b.getAttribute('data-emote'));
      });
    });

    // 핫바
    $('#hotbar').addEventListener('click', function (e) {
      var b = e.target.closest('.hot-slot'); if (!b) return;
      var act = b.getAttribute('data-hot');
      if (act === 'tube') {
        var patch;
        if (profile.tube === 'none') patch = { tube: 'duck', tubeOn: true };
        else patch = { tubeOn: !profile.tubeOn };
        applyProfile(patch);
        toast(patch.tubeOn ? '튜브 장착! 물에 들어가면 둥둥 떠요 🛟' : '튜브를 풀었어요');
      } else if (act === 'towel') {
        applyProfile({ towelOn: !profile.towelOn });
        toast(!profile.towelOn ? '수건을 둘렀어요 🧺' : '수건을 벗었어요');
      } else if (act === 'goggles') {
        applyProfile({ gogglesOn: !profile.gogglesOn });
        toast(profile.gogglesOn ? '수경을 썼어요 🥽' : '수경을 벗었어요');
      } else if (act === 'drink') {
        applyProfile({ drinkOn: !profile.drinkOn });
        toast(profile.drinkOn ? '시원한 음료 한 캔! 🥤' : '음료를 내려놨어요');
      } else if (act === 'emote') {
        var pop = $('#emotePop'); pop.hidden = !pop.hidden;
      } else if (act === 'customize') {
        openCustomize();
      } else if (act === 'record') {
        switchTab('log');
        toast('수영 기록 탭으로 왔어요! 📒');
      }
    });
  }

  function initWorld() {
    world = SwimWorld.create({
      canvas: $('#worldCanvas'),
      bubbleLayer: $('#poolBubbles'),
      dpadEl: $('#dpad'),
      profile: profile,
      isActive: function () { return currentTab === 'pool'; },
      isRemote: function () { return mode === 'supabase'; },
      getClientId: function () { return clientId; },
      onState: function (label) { var el = $('#hudState'); if (el) el.textContent = label; },
      onNpcChat: function (m) { addChatLine({ kind: 'npc', name: m.name, text: m.text }); },
      onMoveSend: function (p) { if (bus) bus.send('move', p); },
      onInteract: function () { var pop = $('#emotePop'); if (pop) pop.hidden = true; }
    });
    world.start();

    bus = SwimStore.world.subscribe({
      onMove: function (p) { world.receiveMove(p); },
      onChat: function (p) {
        world.receiveChat(p);
        addChatLine({ kind: 'remote', name: p.nickname || '수영러', text: p.text || '' });
      },
      onEmote: function (p) {
        world.receiveEmote(p);
        addChatLine({ kind: 'remote', name: p.nickname || '수영러', text: p.emoji || '✨', emote: true });
      },
      onPresence: function (n) { onlineCount = n; updateOnline(); }
    });
  }

  async function applyProfile(patch) {
    try {
      profile = await SwimStore.saveProfile(Object.assign({}, profile, patch));
    } catch (e) { console.error(e); }
    if (world) world.setProfile(profile);
    if (bus && bus.track) bus.track({ nickname: profile.nickname, profile: world ? world.getProfileSnapshot() : null });
    if (world && world.sendMoveNow) world.sendMoveNow();
    updateProfileUI();
    updateHotbar();
  }

  function updateProfileUI() {
    var nick = profile ? profile.nickname : '수영러';
    $('#hudNick').textContent = nick;
    drawMiniAvatar();
  }
  function drawMiniAvatar() {
    var cv = $('#miniAvatar'); if (!cv || !cv.getContext) return;
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#FBE9C4'; g.fillRect(0, 0, cv.width, cv.height);
    if (window.SwimSprites && SwimSprites.drawPortrait) {
      SwimSprites.drawPortrait(g, 0, 0, cv.width, cv.height, profile);
      return;
    }
    var spr = (window.SwimSprites && SwimSprites.spriteFor) ? SwimSprites.spriteFor('stand', profile) : null;
    if (spr) g.drawImage(spr, 3, 0, 14, 14, 0, 0, cv.width, cv.height);
  }
  function updateHotbar() {
    var tubeOn = !!(profile.tubeOn && profile.tube !== 'none');
    var ht = $('#hotTube');
    ht.classList.toggle('is-on', tubeOn); ht.setAttribute('aria-pressed', tubeOn ? 'true' : 'false');
    var hw = $('#hotTowel');
    hw.classList.toggle('is-on', !!profile.towelOn); hw.setAttribute('aria-pressed', profile.towelOn ? 'true' : 'false');
    var hg = $('#hotGoggles');
    hg.classList.toggle('is-on', !!profile.gogglesOn); hg.setAttribute('aria-pressed', profile.gogglesOn ? 'true' : 'false');
    var hd = $('#hotDrink');
    if (hd) { hd.classList.toggle('is-on', !!profile.drinkOn); hd.setAttribute('aria-pressed', profile.drinkOn ? 'true' : 'false'); }
  }
  function updateOnline() {
    if (mode === 'supabase') {
      $('#topOnline').textContent = '👥 접속 ' + onlineCount + '명';
      $('#worldOnline').textContent = String(onlineCount);
      $('#worldOnlineNote').textContent = '실시간 접속';
      $('#topOnline').title = '지금 풀장에 접속한 사람 수 (실시간)';
    } else {
      $('#topOnline').textContent = '👥 접속 1명 · NPC 6';
      $('#worldOnline').textContent = '1';
      $('#worldOnlineNote').textContent = '+NPC 6 (데모)';
      $('#topOnline').title = '로컬 데모 모드: 나 1명 + 예시 NPC 6명';
    }
  }

  function applyModeUI() {
    var chip = $('#modeChip');
    var note = SwimStore.getNote ? SwimStore.getNote() : '';
    if (mode === 'supabase') {
      chip.innerHTML = '<span class="chip-long">🌐 실시간 연결됨</span><span class="chip-short">🌐 실시간</span>';
      chip.classList.add('is-live');
      chip.title = 'Supabase Realtime + DB에 연결되어 실제 접속자와 함께해요';
      $('#demoRibbon').hidden = true;
      $('#chatMode').textContent = '실시간';
      $('#chatMode').classList.add('is-live');
      addChatLine({ kind: 'system', text: '🌐 실시간 풀장에 접속했어요! 다른 수영인에게 인사해 보세요 👋' });
    } else {
      $('#chatMode').textContent = '로컬 데모';
      addChatLine({ kind: 'system', text: '🧪 로컬 데모 모드예요. NPC 6명은 예시 캐릭터이고, 실제 접속자와 만나려면 DEPLOY.md대로 Supabase를 연결해 주세요!' });
      if (note) addChatLine({ kind: 'system', text: '⚠️ ' + note });
    }
    addChatLine({ kind: 'system', text: '💡 캔버스를 클릭/탭하거나 WASD·방향키로 움직이고, 핫바에서 튜브·수건·수경·꾸미기를 바꿔 보세요!' });
  }

  function startClock() {
    function tick() {
      var now = new Date();
      var hh = now.getHours();
      var ico = (hh >= 6 && hh < 18) ? '☀️' : '🌙';
      var t = fmtTime(now);
      $('#topClock').textContent = '🕗 ' + t;
      $('#worldClock').textContent = t;
      $('#worldClockIcon').textContent = ico;
    }
    tick();
    setInterval(tick, 15000);
  }

  /* ═══════════════════════════════════════════════════════════════════
     내 수영 캐릭터 만들기 (첫 접속 온보딩 + 꾸미기)
     ═══════════════════════════════════════════════════════════════════ */
  var SKINS = [
    { v: '#FCE0C4', n: '밝은 피부' }, { v: '#F3C9A3', n: '웜 피부' }, { v: '#DFA57B', n: '태닝 피부' }, { v: '#B77A55', n: '딥 피부' }
  ];
  var HAIR_COLORS = [
    { v: '#3B2A20', n: '흑갈' }, { v: '#6B4226', n: '초코' }, { v: '#E8C25A', n: '금발' },
    { v: '#8B4A2B', n: '체스트넛' }, { v: '#D2692E', n: '오렌지' }, { v: '#24201E', n: '흑발' }
  ];
  var CAP_COLORS = ['#E2635C', '#F4C95D', '#66C9A8', '#5BB8E8', '#B79BE8', '#F29BB5', '#3B5B92', '#7C5028', '#F5EFE2', '#3A3A3A'];
  var SUIT_COLORS = ['#45A9D3', '#E2635C', '#5FA9A6', '#F4C95D', '#B79BE8', '#F29BB5', '#3B5B92', '#3F8F5A', '#E88B3C', '#3A3A3A'];
  var GOGGLES_COLORS = ['#5BB8E8', '#F29BB5', '#F4C95D', '#66C9A8', '#B79BE8', '#F5EFE2'];
  var SUIT_TYPE_OPTS = [{ v: 'onepiece', n: '원피스' }, { v: 'twopiece', n: '투피스' }, { v: 'shorts', n: '반바지' }, { v: 'rashguard', n: '래시가드' }];
  var TUBE_OPTS = [{ v: 'none', n: '없음', i: '∅' }, { v: 'duck', n: '핑크 오리', i: '🦆' }, { v: 'yellowduck', n: '노란 오리 튜브', i: '🐤' }, { v: 'donut', n: '노란 도넛', i: '🍩' }, { v: 'flamingo', n: '플라밍고', i: '🦩' }];
  var HAIR_STYLE_OPTS = [{ v: 'short', n: '짧은 머리' }, { v: 'bob', n: '단발' }, { v: 'long', n: '긴 머리' }, { v: 'pony', n: '포니테일' }];
  var draft = null;
  var creatorMode = 'edit';         // 'onboarding' | 'edit'
  var creatorRaf = 0;

  function renderSwatches(container, colors, field, withNames) {
    container.innerHTML = colors.map(function (c) {
      var v = (typeof c === 'string') ? c : c.v;
      var n = (typeof c === 'string') ? '' : c.n;
      return '<button type="button" class="swatch" data-field="' + field + '" data-val="' + esc(v) + '" aria-label="' + esc(n || v) + '" title="' + esc(n || v) + '" style="background:' + esc(v) + '"></button>';
    }).join('');
  }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function refreshCreatorUI() {
    if (!draft) return;
    $$('#creatorModal .swatch').forEach(function (b) {
      b.classList.toggle('is-sel', draft[b.getAttribute('data-field')] === b.getAttribute('data-val'));
    });
    $$('#segSuitType button').forEach(function (b) { b.classList.toggle('is-sel', draft.suitType === b.getAttribute('data-val')); });
    $$('#segHairStyle button').forEach(function (b) { b.classList.toggle('is-sel', draft.hairStyle === b.getAttribute('data-val')); });
    $$('#tubeOptions button').forEach(function (b) { b.classList.toggle('is-sel', draft.tube === b.getAttribute('data-val')); });
    $$('#segCapOn button').forEach(function (b) { b.classList.toggle('is-sel', (draft.capOn !== false) === (b.getAttribute('data-val') === 'on')); });
    $$('#segGogglesOn button').forEach(function (b) { b.classList.toggle('is-sel', (draft.gogglesOn !== false) === (b.getAttribute('data-val') === 'on')); });
    // v3.1: 수모 쓰기 ON 이면 헤어스타일·헤어 색은 수모 안에 들어가므로 흐리게 안내해요
    var capped = draft.capOn !== false;
    ['grpHairStyle', 'grpHairColor'].forEach(function (id) {
      var grp = $('#' + id); if (grp) grp.classList.toggle('is-capped', capped);
    });
    var capNote = $('#capHairNote'); if (capNote) capNote.hidden = !capped;
    var nickEl = $('#creatorNick');
    if (nickEl && document.activeElement !== nickEl) nickEl.value = draft.nickname || '';
  }

  function drawCreatorFrame(ts) {
    if (!draft) { creatorRaf = 0; return; }
    var t = (ts || 0) / 1000;
    if (window.SwimWorld && SwimWorld.drawCreatorPreview) SwimWorld.drawCreatorPreview($('#creatorCanvas'), draft, t);
    creatorRaf = requestAnimationFrame(drawCreatorFrame);
  }
  function startCreatorPreview() {
    if (creatorRaf || !$('#creatorCanvas')) return;
    creatorRaf = requestAnimationFrame(drawCreatorFrame);
  }
  function stopCreatorPreview() {
    if (creatorRaf) cancelAnimationFrame(creatorRaf);
    creatorRaf = 0;
  }

  function initCustomize() {
    renderSwatches($('#swSkin'), SKINS, 'skin', true);
    renderSwatches($('#swHairColor'), HAIR_COLORS, 'hairColor', true);
    renderSwatches($('#swCap'), CAP_COLORS, 'cap');
    renderSwatches($('#swSuit'), SUIT_COLORS, 'suit');
    renderSwatches($('#swGoggles'), GOGGLES_COLORS, 'goggles');
    $('#segSuitType').innerHTML = SUIT_TYPE_OPTS.map(function (o) {
      return '<button type="button" data-val="' + o.v + '">' + o.n + '</button>';
    }).join('');
    $('#segHairStyle').innerHTML = HAIR_STYLE_OPTS.map(function (o) {
      return '<button type="button" data-val="' + o.v + '">' + o.n + '</button>';
    }).join('');
    $('#tubeOptions').innerHTML = TUBE_OPTS.map(function (o) {
      return '<button type="button" data-val="' + o.v + '">' + o.i + ' ' + o.n + '</button>';
    }).join('');

    $('#creatorModal').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) return;   // data-close 는 bindModals 에서 처리 (온보딩에선 무시)
      if (!draft) return;
      var sw = e.target.closest('.swatch');
      if (sw) {
        draft[sw.getAttribute('data-field')] = sw.getAttribute('data-val');
        refreshCreatorUI();
        return;
      }
      var seg = e.target.closest('#segSuitType button');
      if (seg) { draft.suitType = seg.getAttribute('data-val'); refreshCreatorUI(); return; }
      var hs = e.target.closest('#segHairStyle button');
      if (hs) { draft.hairStyle = hs.getAttribute('data-val'); refreshCreatorUI(); return; }
      var co = e.target.closest('#segCapOn button');
      if (co) { draft.capOn = co.getAttribute('data-val') === 'on'; refreshCreatorUI(); return; }
      var gg = e.target.closest('#segGogglesOn button');
      if (gg) { draft.gogglesOn = gg.getAttribute('data-val') === 'on'; refreshCreatorUI(); return; }
      var tb = e.target.closest('#tubeOptions button');
      if (tb) {
        var v = tb.getAttribute('data-val');
        draft.tube = v; draft.tubeOn = (v !== 'none');
        refreshCreatorUI();
      }
    });
    $('#creatorNick').addEventListener('input', function () {
      if (!draft) return;
      draft.nickname = $('#creatorNick').value;
    });
    $('#creatorRandom').addEventListener('click', function () {
      if (!draft) return;
      draft.skin = pickOne(SKINS).v;
      draft.hairColor = pickOne(HAIR_COLORS).v;
      draft.hairStyle = pickOne(HAIR_STYLE_OPTS).v;
      draft.capOn = Math.random() < 0.55;
      draft.cap = pickOne(CAP_COLORS);
      draft.suit = pickOne(SUIT_COLORS);
      draft.goggles = pickOne(GOGGLES_COLORS);
      draft.gogglesOn = Math.random() < 0.72;
      draft.suitType = pickOne(SUIT_TYPE_OPTS).v;
      draft.tube = pickOne(TUBE_OPTS).v;
      draft.tubeOn = draft.tube !== 'none';
      refreshCreatorUI();
      toast('🎲 랜덤으로 뽑았어요!');
    });
    $('#creatorEnter').addEventListener('click', saveCreator);
    $('#topCustomize').addEventListener('click', function () { openCustomize(false); });
  }

  function openCustomize(onboarding) {
    draft = Object.assign({}, profile);
    if (onboarding) {
      creatorMode = 'onboarding';
      if (!profile.nickname || profile.nickname === '어푸수달') draft.nickname = '';
      $('#creatorTitle').textContent = '내 도트 캐릭터 만들기';
      $('#creatorSub').textContent = '나만의 수영 캐릭터를 만들고 어푸어푸 풀장으로 입장해요!';
      $('#creatorEnter').textContent = '이 캐릭터로 입장하기!';
      $('#creatorClose').hidden = true;
      $('#creatorCancel').hidden = true;
    } else {
      creatorMode = 'edit';
      $('#creatorTitle').textContent = '🎨 내 캐릭터 꾸미기';
      $('#creatorSub').textContent = '바꾸면 4가지 포즈 미리보기에 바로 반영돼요!';
      $('#creatorEnter').textContent = '저장하고 풀장으로!';
      $('#creatorClose').hidden = false;
      $('#creatorCancel').hidden = false;
    }
    refreshCreatorUI();
    var fieldsEl = $('#creatorFields'); if (fieldsEl) fieldsEl.scrollTop = 0;
    var pop = $('#emotePop'); if (pop) pop.hidden = true;
    openModal($('#creatorModal'));
    startCreatorPreview();
  }
  function closeCreator() {
    if (creatorMode === 'onboarding') return;   // 첫 입장 전에는 닫지 않아요
    stopCreatorPreview();
    closeModal($('#creatorModal'));
  }
  async function saveCreator() {
    if (!draft) return;
    var nickEl = $('#creatorNick');
    if (nickEl && nickEl.value != null) draft.nickname = nickEl.value;
    var nick = String(draft.nickname || '').trim().slice(0, 12);
    if (!nick) { toast('닉네임을 한 글자 이상 적어 주세요!'); if (nickEl) nickEl.focus(); return; }
    draft.nickname = nick;
    draft.hasCharacter = true;
    var wasOnboarding = creatorMode === 'onboarding';
    await applyProfile(Object.assign({}, draft, { hasCharacter: true }));
    stopCreatorPreview();
    closeModal($('#creatorModal'));
    if (wasOnboarding) {
      toast('🌸 풀장에 입장했어요! ' + nick + '님, 어푸어푸~ 🏊');
      if (world && world.emote) world.emote('👋');
    } else {
      toast('캐릭터를 저장했어요! ✨');
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
     시작!
     ═══════════════════════════════════════════════════════════════════ */
  async function init() {
    document.title = APP_NAME + ' · 도트 수영 오픈월드';
    $$('[data-app-name]').forEach(function (el) { el.textContent = APP_NAME; });
    bindModals();

    var res;
    try { res = await SwimStore.init(); } catch (e) { console.error(e); res = { mode: 'local', clientId: 'local' }; }
    mode = res.mode || 'local';
    clientId = res.clientId || 'local';
    profile = SwimStore.getProfile();

    // 수영장 이름 자동완성 (기록·리뷰 입력란 공용)
    $('#poolDatalist').innerHTML = POOLS.map(function (p) {
      return '<option value="' + esc(poolLabel(p)) + '"></option>';
    }).join('');

    initTabs();
    initPools();
    initLog();
    initReviews();
    initItems();
    initQna();
    initTips();
    initMarket();
    initChat();
    initCustomize();
    initWorld();
    applyModeUI();
    updateProfileUI();
    if (window.SwimSprites && SwimSprites.ready) SwimSprites.ready(drawMiniAvatar);
    updateHotbar();
    updateOnline();
    startClock();

    // 첫 접속: 아직 캐릭터를 만들지 않았으면 「내 도트 캐릭터 만들기」를 먼저 보여줘요
    if (!profile.hasCharacter) openCustomize(true);

    await Promise.all([loadReviews(), loadItems(), loadQna(), loadLogs(), loadTips(), loadMarket()]);
    renderPools();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
