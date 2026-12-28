/* ═══════════════════════════════════════════════════════════════════
   js/store.js — 데이터 어댑터 (로컬 데모 ↔ Supabase)
   ──────────────────────────────────────────────────────────────────
   window.SwimStore 하나로 앱 전체가 데이터를 주고받습니다.
   · config.js 의 SUPABASE_URL / SUPABASE_ANON_KEY 가 비어 있으면
     localStorage 기반 "로컬 데모 모드"로 동작해요.
   · 두 값을 채우면 Supabase(익명 로그인 + DB + Realtime Broadcast)로
     자동 전환됩니다. 앱 코드는 모드를 신경 쓰지 않아요.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CFG = window.SWIM_CONFIG || {};
  var LS_PREFIX = 'apool:v1:';
  var K = {
    profile: 'profile', prefs: 'prefs', reviews: 'poolReviews', items: 'items',
    qna: 'qna', logs: 'logs', votes: 'votes', tips: 'tips', tipVotes: 'tipVotes', market: 'market',
    seeded: 'seeded:v1', clientId: 'clientId'
  };
  var TIP_CATS = ['영법·자세', '호흡', '장비관리', '자유수영 매너', '다이어트·체력', '대회·기록'];
  var MARKET_CATS = ['수영복', '수모', '수경', '오리발·장비', '가방·기타'];
  var MARKET_CONDS = ['새상품', '거의 새것', '사용감 있음'];
  var MARKET_STATUSES = ['판매중', '예약중', '거래완료'];
  var MARKET_TRADES = ['직거래', '택배', '둘 다'];
  var SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';

  var SUPA_URL = String(CFG.SUPABASE_URL || '').trim();
  var SUPA_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var REMOTE_WANTED = /^https?:\/\//i.test(SUPA_URL) && SUPA_KEY.length > 20;
  var CHANNEL = CFG.WORLD_CHANNEL || 'apool-world';

  var mode = 'local';
  var sb = null;
  var myUid = null;
  var clientId = null;
  var profile = null;
  var note = '';
  var memStore = {}; // localStorage가 막힌 환경(사생활 모드 등)용 메모리 백업

  /* ─────────────── 공통 유틸 ─────────────── */
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function nowISO() { return new Date().toISOString(); }
  function byCreatedDesc(a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); }
  function lsGet(k) {
    try { var v = localStorage.getItem(LS_PREFIX + k); return v == null ? (memStore[k] == null ? null : memStore[k]) : v; }
    catch (e) { return memStore[k] == null ? null : memStore[k]; }
  }
  function lsSet(k, v) {
    memStore[k] = v;
    try { localStorage.setItem(LS_PREFIX + k, v); } catch (e) { /* ignore */ }
  }
  function readJSON(k, fallback) {
    var raw = lsGet(k);
    if (raw == null) return fallback;
    try { var v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function writeJSON(k, v) { lsSet(k, JSON.stringify(v)); }
  function warn(e) {
    note = e && e.message ? e.message : String(e);
    console.warn('[SwimStore]', e);
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Supabase 스크립트를 불러오지 못했어요 (CDN 차단/오프라인)')); };
      document.head.appendChild(s);
    });
  }
  function isHex(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c); }
  function clip(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }

  /* ─────────────── 기본 프로필 ─────────────── */
  var DEFAULT_PROFILE = {
    nickname: '어푸수달',
    skin: '#FCE0C4', cap: '#E2635C', suit: '#45A9D3', suitType: 'onepiece',
    goggles: '#5BB8E8', tube: 'duck',
    tubeOn: false, gogglesOn: true, towelOn: false, drinkOn: false,
    capOn: true, hairStyle: 'bob', hairColor: '#5B3A1E', hasCharacter: false
  };
  var TUBES = ['none', 'duck', 'yellowduck', 'donut', 'flamingo'];
  // v3.2: DB profiles.tube check 제약('none','duck','donut','flamingo')에는 yellowduck 이 없어서
  // 실제 값은 avatar JSON(또는 cap 인코딩)에 저장하고, DB 컬럼에는 호환되는 'duck'을 보내요.
  function dbTube(t) { return t === 'yellowduck' ? 'duck' : (TUBES.indexOf(t) >= 0 ? t : 'duck'); }
  var SUIT_TYPES = ['onepiece', 'twopiece', 'shorts', 'rashguard'];
  var HAIR_STYLES = ['short', 'bob', 'long', 'pony'];
  // DB의 suit_type check 제약('onepiece','twopiece','rashguard')에 맞춘 값
  function dbSuitType(st) { return st === 'shorts' ? 'onepiece' : (SUIT_TYPES.indexOf(st) >= 0 ? st : 'onepiece'); }

  function normalizeProfile(p) {
    p = p || {};
    var out = Object.assign({}, DEFAULT_PROFILE, p);
    out.nickname = clip(out.nickname, 12) || DEFAULT_PROFILE.nickname;
    if (!isHex(out.skin)) out.skin = DEFAULT_PROFILE.skin;
    if (!isHex(out.cap)) out.cap = DEFAULT_PROFILE.cap;
    if (!isHex(out.suit)) out.suit = DEFAULT_PROFILE.suit;
    if (!isHex(out.goggles)) out.goggles = DEFAULT_PROFILE.goggles;
    if (SUIT_TYPES.indexOf(out.suitType) < 0) out.suitType = 'onepiece';
    if (TUBES.indexOf(out.tube) < 0) out.tube = 'duck';
    if (HAIR_STYLES.indexOf(out.hairStyle) < 0) out.hairStyle = 'bob';
    if (!isHex(out.hairColor)) out.hairColor = DEFAULT_PROFILE.hairColor;
    out.capOn = out.capOn !== false;
    out.hasCharacter = !!out.hasCharacter;
    out.tubeOn = !!out.tubeOn && out.tube !== 'none';
    out.gogglesOn = !!out.gogglesOn;
    out.towelOn = !!out.towelOn;
    out.drinkOn = !!out.drinkOn;
    return out;
  }
  function getPrefs() {
    var p = readJSON(K.prefs, {});
    return p && typeof p === 'object' ? p : {};
  }
  function savePrefs() {
    writeJSON(K.prefs, {
      nickname: profile.nickname, skin: profile.skin, cap: profile.cap, suit: profile.suit,
      suitType: profile.suitType, goggles: profile.goggles, tube: profile.tube,
      tubeOn: profile.tubeOn, gogglesOn: profile.gogglesOn, towelOn: profile.towelOn, drinkOn: profile.drinkOn,
      capOn: profile.capOn, hairStyle: profile.hairStyle, hairColor: profile.hairColor, hasCharacter: profile.hasCharacter
    });
  }
  function loadProfileLocal() {
    return normalizeProfile(readJSON(K.profile, null) || Object.assign({}, DEFAULT_PROFILE, getPrefs()));
  }
  function saveProfileLocal(p) { writeJSON(K.profile, p); savePrefs(); }

  /* ─────────────── Supabase avatar JSON 호환 ───────────────
     profiles 테이블에 avatar jsonb 컬럼이 있으면 거기에 v3 커스텀 필드를 넣고,
     없으면(구버전 DB) cap 필드에 hex~base64(JSON) 형태로 안전하게 끼워 넣어요. */
  var avatarSupported = null;   // null = 아직 모름, true/false
  var AVATAR_FIELDS = ['capOn', 'hairStyle', 'hairColor', 'suitType', 'hasCharacter', 'gogglesOn', 'tube', 'tubeOn'];
  function pickAvatarExtra(p) {
    var o = { v: 3 };
    AVATAR_FIELDS.forEach(function (k) { o[k] = p[k]; });
    return o;
  }
  function encodeExtra(hex, obj) {
    try {
      var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
      return String(hex) + '~' + b64;
    } catch (e) { return hex; }
  }
  function decodeExtra(str) {
    str = String(str == null ? '' : str);
    var i = str.indexOf('~');
    if (i < 0) return { hex: str, extra: null };
    var extra = null;
    try { extra = JSON.parse(decodeURIComponent(escape(atob(str.slice(i + 1))))); } catch (e) { extra = null; }
    return { hex: str.slice(0, i), extra: extra };
  }
  function isMissingAvatarError(err) {
    var msg = String((err && (err.message || err.details || err.hint)) || err || '');
    return /avatar/i.test(msg) && /column|schema|does not exist/i.test(msg);
  }

  function mapRemoteProfile(r, localPrefs) {
    var capDec = decodeExtra(r.cap);
    var av = r.avatar;
    if (typeof av === 'string') { try { av = JSON.parse(av); } catch (e) { av = null; } }
    if (!av || typeof av !== 'object') av = capDec.extra || {};
    var avObj = (av && typeof av === 'object') ? av : {};
    var hasAv = (r.avatar != null) || !!capDec.extra;
    return normalizeProfile({
      nickname: r.nickname || DEFAULT_PROFILE.nickname,
      skin: r.skin, cap: capDec.hex, suit: r.suit, suitType: avObj.suitType || r.suit_type, goggles: r.goggles, tube: avObj.tube || r.tube,
      tubeOn: avObj.tubeOn != null ? avObj.tubeOn : localPrefs.tubeOn,
      gogglesOn: avObj.gogglesOn != null ? avObj.gogglesOn : (localPrefs.gogglesOn !== false),
      towelOn: !!localPrefs.towelOn, drinkOn: !!localPrefs.drinkOn,
      capOn: avObj.capOn != null ? avObj.capOn : true,
      hairStyle: avObj.hairStyle, hairColor: avObj.hairColor,
      hasCharacter: !!(avObj.hasCharacter || hasAv)
    });
  }
  async function upsertProfileRemote() {
    if (!sb || !myUid) return;
    var extra = pickAvatarExtra(profile);
    var row = {
      id: myUid, nickname: profile.nickname, skin: profile.skin, cap: profile.cap, suit: profile.suit,
      suit_type: dbSuitType(profile.suitType), goggles: profile.goggles, tube: dbTube(profile.tube), updated_at: nowISO()
    };
    if (avatarSupported !== false) {
      var withAvatar = Object.assign({}, row, { avatar: extra });
      var res = await sb.from('profiles').upsert(withAvatar, { onConflict: 'id' });
      if (res.error && isMissingAvatarError(res.error)) {
        avatarSupported = false;
      } else {
        if (!res.error) { avatarSupported = true; return; }
        throw res.error;
      }
    }
    // 폴백: avatar 컬럼이 없는 DB에는 cap 필드에 hex~base64(JSON)로 끼워 넣기
    row.cap = encodeExtra(profile.cap, extra);
    var res2 = await sb.from('profiles').upsert(row, { onConflict: 'id' });
    if (res2.error) throw res2.error;
  }
  async function detectAvatarColumn(existingRow) {
    if (existingRow) { avatarSupported = Object.prototype.hasOwnProperty.call(existingRow, 'avatar'); return; }
    try {
      var res = await sb.from('profiles').select('avatar').limit(1);
      avatarSupported = !res.error;
    } catch (e) { avatarSupported = false; }
  }

  /* ─────────────── 예시(샘플) 데이터 ─────────────── */
  function seedPoolReviews() {
    return [
      { id: 's-pr-1', poolSlug: 'duryu', poolName: '두류수영장', city: '대구 달서구', nickname: '달서수달', rating: 5, water: '깨끗해요', crowd: '적당해요', temp: '적당해요',
        text: '50m 레인이 길어서 힘껏 헤엄치기 좋아요! 오전 자유수영 시간이 알차고 물도 맑아요.', createdAt: '2026-12-22T09:10:00+09:00', sample: true, mine: false },
      { id: 's-pr-2', poolSlug: 'saebonri', poolName: '새본리수영장', city: '대구 달서구', nickname: '본리햄찌', rating: 4, water: '깨끗해요', crowd: '한적해요', temp: '따뜻해요',
        text: '수온이 따뜻해서 겨울에 가기 좋아요. 주차장이 좁은 게 조금 아쉬워요.', createdAt: '2026-12-23T19:30:00+09:00', sample: true, mine: false },
      { id: 's-pr-3', poolSlug: 'p71', poolName: '강남스포츠문화센터', city: '서울 강남구', nickname: '강남물개', rating: 4, water: '보통이에요', crowd: '붐벼요', temp: '적당해요',
        text: '시설은 정말 깔끔해요! 점심시간엔 레인 대기가 길어서 여유 있게 가는 걸 추천해요.', createdAt: '2026-12-24T12:40:00+09:00', sample: true, mine: false },
      { id: 's-pr-4', poolSlug: 'dalgubeol', poolName: '달구벌재활스포츠센터', city: '대구 달서구', nickname: '재활수영러', rating: 5, water: '깨끗해요', crowd: '한적해요', temp: '따뜻해요',
        text: '가격도 착하고 물도 따뜻해요. 초보 강습 듣기 딱 좋은 수영장이에요.', createdAt: '2026-12-25T10:05:00+09:00', sample: true, mine: false }
    ];
  }

  function seedItems() {
    return [
      { id: 's-it-1', category: '수영복', brand: '아레나', product: '3부 실내 수영복 (여성)', priceRange: '3~5만원', rating: 5,
        pros: '어깨끈이 안정적이고 엉덩이 라인이 편해요. 주 3회 입어도 늘어짐이 적어요.',
        cons: '젖은 뒤 마르는 시간이 조금 길어요.', nickname: '물개수달', createdAt: '2026-12-20T18:20:00+09:00', sample: true, mine: false },
      { id: 's-it-2', category: '수모', brand: '스피도', product: '실리콘 수모', priceRange: '1만원 미만', rating: 4,
        pros: '머리카락이 잘 안 젖고 헤엄쳐도 잘 안 밀려요.',
        cons: '처음 쓸 때 조금 빡빡하게 느껴져요.', nickname: '몽글오리', createdAt: '2026-12-21T08:15:00+09:00', sample: true, mine: false },
      { id: 's-it-3', category: '수경', brand: '아레나', product: '코브라 코어 수경', priceRange: '3~5만원', rating: 5,
        pros: '김서림이 적고 시야가 넓어요. 레인 끝까지 또렷하게 보여요!',
        cons: '코 패드가 살짝 단단해서 오래 쓰면 자국이 남아요.', nickname: '접영요정', createdAt: '2026-12-22T21:05:00+09:00', sample: true, mine: false },
      { id: 's-it-4', category: '오리발/장비', brand: '아레나', product: '숏핀 훈련용 오리발', priceRange: '1~3만원', rating: 4,
        pros: '초급반 발차기 연습에 딱이에요. 발목이 덜 무거워요.',
        cons: '발볼이 넓으면 한 사이즈 크게 사는 게 좋아요.', nickname: '물개선배', createdAt: '2026-12-23T07:40:00+09:00', sample: true, mine: false },
      { id: 's-it-5', category: '케어', brand: '저자극 클렌징 오일', product: '수영 후 세안용 오일', priceRange: '1~3만원', rating: 4,
        pros: '염소 냄새가 금방 빠지고 피부가 덜 당겨요.',
        cons: '향이 살짝 있어서 호불호가 갈려요.', nickname: '딸기수모', createdAt: '2026-12-24T22:10:00+09:00', sample: true, mine: false }
    ];
  }

  function seedQna() {
    return [
      { id: 's-qa-1', category: '호흡', title: '자유형 호흡이 자꾸 물을 마셔요 ㅠㅠ',
        body: '옆으로 고개 돌릴 때마다 코로 물이 들어와요. 물속에서 입으로만 내쉬면 되는 걸까요?',
        nickname: '호흡곤란수달', createdAt: '2026-12-24T20:10:00+09:00', empathy: 12, helpful: 8, sample: true, mine: false,
        replies: [
          { id: 's-qa-1-r1', nickname: '물개선배', body: '물속에서는 코로 후~ 하고 계속 내쉬고, 고개 돌릴 때 입으로 "파!" 하며 마시면 돼요!', createdAt: '2026-12-24T21:02:00+09:00', sample: true, mine: false },
          { id: 's-qa-1-r2', nickname: '접영요정', body: '시선은 옆이 아니라 어깨 뒤쪽을 보면 고개가 덜 꺾여서 물이 덜 들어와요.', createdAt: '2026-12-24T22:15:00+09:00', sample: true, mine: false }
        ] },
      { id: 's-qa-2', category: '자세', title: '배영할 때 엉덩이가 자꾸 가라앉아요',
        body: '배영 자세에서 다리가 밑으로 내려가요. 힘을 어디에 줘야 할까요?',
        nickname: '배영초보', createdAt: '2026-12-23T18:30:00+09:00', empathy: 7, helpful: 5, sample: true, mine: false,
        replies: [
          { id: 's-qa-2-r1', nickname: '지킴이쌤', body: '배에 힘을 주고 골반을 살짝 올린다는 느낌으로 눕고, 킥은 무릎 말고 허벅지로 차 주세요!', createdAt: '2026-12-23T19:10:00+09:00', sample: true, mine: false }
        ] },
      { id: 's-qa-3', category: '초급반', title: '초급반 첫날 뭐 준비해 가면 좋아요?',
        body: '다음 주에 수영장 초급반 첫 수업이에요. 수모·수경 말고 더 챙길 게 있을까요?',
        nickname: '첫출석수달', createdAt: '2026-12-22T14:00:00+09:00', empathy: 15, helpful: 11, sample: true, mine: false,
        replies: [
          { id: 's-qa-3-r1', nickname: '딸기수모', body: '수건 2장, 슬리퍼, 세안용품 챙기면 끝! 헤어드라이어는 보통 수영장에 비치되어 있어요.', createdAt: '2026-12-22T14:35:00+09:00', sample: true, mine: false },
          { id: 's-qa-3-r2', nickname: '몽글오리', body: '수업 10분 전에 도착해서 몸 풀어 두면 강사님이 좋아하세요! 화이팅!', createdAt: '2026-12-22T16:20:00+09:00', sample: true, mine: false }
        ] },
      { id: 's-qa-4', category: '매너', title: '레인에서 앞사람이 느리면 어떻게 말하나요?',
        body: '자유수영 때 앞사람을 추월하고 싶은데 실례일까요? 매너 있게 말하는 방법을 알려주세요.',
        nickname: '중간레인러', createdAt: '2026-12-21T09:20:00+09:00', empathy: 9, helpful: 6, sample: true, mine: false,
        replies: [
          { id: 's-qa-4-r1', nickname: '물개선배', body: '손으로 앞사람 발 옆을 살짝 툭 치고 벽 쪽으로 붙어서 지나가게 해 달라고 말해요. 갑자기 추월은 금물!', createdAt: '2026-12-21T10:05:00+09:00', sample: true, mine: false }
        ] },
      { id: 's-qa-5', category: '장비', title: '수경 김서림 방지 잘하는 법 있나요?',
        body: '수경을 쓰면 10분 만에 뿌옇게 돼요. 침을 바르는 게 좋다는 말도 있던데 정말인가요?',
        nickname: '김서림왕', createdAt: '2026-12-20T21:40:00+09:00', empathy: 6, helpful: 9, sample: true, mine: false,
        replies: [
          { id: 's-qa-5-r1', nickname: '접영요정', body: '전용 안티포그 스프레이가 제일 확실해요! 사용 후에는 물로만 가볍게 헹궈 주세요.', createdAt: '2026-12-20T22:10:00+09:00', sample: true, mine: false }
        ] }
    ];
  }

  function seedTips() {
    return [
      { id: 's-tp-1', category: '호흡', title: '자유형 호흡, 물속에서 코로 계속 내쉬기',
        body: '고개를 돌리기 전에 물속에서 코로 "후~" 하고 꾸준히 내쉬고, 고개를 돌릴 때 입으로 짧게 "파!" 하고 마셔요. 참았다가 한 번에 뱉으면 물을 마시기 쉬워요.',
        nickname: '물개선배', createdAt: '2026-12-26T08:20:00+09:00', likes: 18, bookmarks: 7, sample: true, mine: false },
      { id: 's-tp-2', category: '영법·자세', title: '배영은 배에 힘주고 골반을 살짝 띄우기',
        body: '허리를 젖히면 다리가 가라앉아요. 배에 살짝 힘을 주고 골반을 위로 띄운다는 느낌으로 누우면 몸이 예쁘게 뜨고, 킥은 무릎 대신 허벅지로 차요.',
        nickname: '접영요정', createdAt: '2026-12-25T21:15:00+09:00', likes: 12, bookmarks: 5, sample: true, mine: false },
      { id: 's-tp-3', category: '장비관리', title: '수경 김서림은 전용 안티포그 + 물 헹굼만',
        body: '수경 앞면을 손으로 문지르면 코팅이 벗겨져요. 헹굴 때는 물로만 가볍게, 쓴 뒤에는 그늘에서 말려 주세요. 김서림이 심하면 전용 안티포그를 한 방울 발라 주면 오래가요.',
        nickname: '김서림왕', createdAt: '2026-12-25T07:40:00+09:00', likes: 15, bookmarks: 9, sample: true, mine: false },
      { id: 's-tp-4', category: '자유수영 매너', title: '추월할 땐 손끝을 살짝 톡! 벽 쪽으로 붙여 주기',
        body: '앞사람이 느리면 발 옆을 살짝 톡 치고, 벽 쪽으로 비켜 달라고 짧게 말해요. 갑자기 앞을 가로지르거나 몸으로 밀지 않기!',
        nickname: '중간레인러', createdAt: '2026-12-24T09:05:00+09:00', likes: 10, bookmarks: 4, sample: true, mine: false },
      { id: 's-tp-5', category: '다이어트·체력', title: '꾸준히 오래 헤엄치고 싶다면 25m × 10세트부터',
        body: '처음부터 1km를 한 번에 채우면 금방 지쳐요. 25m 자유형 → 20~30초 휴식, 이걸 10세트로 시작해서 일주일에 한 세트씩 늘려 보세요. 페이스를 똑같이 유지하는 게 핵심!',
        nickname: '오리발코치', createdAt: '2026-12-23T19:30:00+09:00', likes: 22, bookmarks: 11, sample: true, mine: false },
      { id: 's-tp-6', category: '대회·기록', title: '기록 단축의 지름길, 벽 턴 + 스트림라인 글라이드',
        body: '터치 후 빨리 돌아서 양팔을 머리 위로 모으고, 벽을 차고 나서 2~3초는 글라이드한 뒤 첫 스트로크를 넣어요. 무작정 빨리 젓는 것보다 훨씬 빠르게 나와요.',
        nickname: '기록수달', createdAt: '2026-12-22T13:10:00+09:00', likes: 9, bookmarks: 6, sample: true, mine: false }
    ];
  }

  function seedMarket() {
    return [
      { id: 's-mk-1', title: '아레나 3부 실내수영복 (여성) M', category: '수영복', condition: '거의 새것', status: '판매중', price: 22000,
        tradeMethod: '직거래', region: '대구 달서구', contact: '오픈채팅 링크는 답장으로 드려요',
        description: '올 초에 구매해서 두 달 정도 입었어요. 늘어짐이나 올 뜬 곳 없이 깨끗해요. 사이즈가 작아서 정리해요.',
        nickname: '달서수달', createdAt: '2026-12-26T20:10:00+09:00', sample: true, mine: false },
      { id: 's-mk-2', title: '스피도 바이오퓨즈 수경 (미개봉)', category: '수경', condition: '새상품', status: '판매중', price: 18000,
        tradeMethod: '택배', region: '', contact: '오픈채팅으로 문의해 주세요',
        description: '선물 받았는데 안 쓰는 모델이라 새 제품 그대로 보내드려요. 박스 미개봉이에요.',
        nickname: '물개선배', createdAt: '2026-12-26T09:30:00+09:00', sample: true, mine: false },
      { id: 's-mk-3', title: '아레나 실리콘 수모 2개 묶음', category: '수모', condition: '사용감 있음', status: '예약중', price: 5000,
        tradeMethod: '둘 다', region: '대구 수성구', contact: '오픈채팅으로 문의해 주세요',
        description: '두 개 번갈아 썼어요. 염소 냄새 빠졌고 찢어진 곳 없어요.',
        nickname: '딸기수모', createdAt: '2026-12-25T18:45:00+09:00', sample: true, mine: false },
      { id: 's-mk-4', title: '훈련용 숏핀 오리발 240mm', category: '오리발·장비', condition: '거의 새것', status: '판매중', price: 12000,
        tradeMethod: '직거래', region: '대구 달서구', contact: '오픈채팅으로 문의해 주세요',
        description: '초급반 발차기 연습할 때 두 번 썼어요. 발볼 넓은 분은 한 사이즈 크게 신는 걸 추천해요.',
        nickname: '접영요정', createdAt: '2026-12-24T21:00:00+09:00', sample: true, mine: false }
    ];
  }

  function ensureSeedLocal() {
    if (lsGet(K.seeded) === '1') {
      // 기존 사용자에게도 새 카테고리(팁·중고) 예시는 한 번 채워 줘요
      if (!lsGet(K.tips)) writeJSON(K.tips, seedTips());
      if (!lsGet(K.market)) writeJSON(K.market, seedMarket());
      if (!lsGet(K.tipVotes)) writeJSON(K.tipVotes, {});
      return;
    }
    if (!lsGet(K.reviews)) writeJSON(K.reviews, seedPoolReviews());
    if (!lsGet(K.items)) writeJSON(K.items, seedItems());
    if (!lsGet(K.qna)) writeJSON(K.qna, seedQna());
    if (!lsGet(K.tips)) writeJSON(K.tips, seedTips());
    if (!lsGet(K.market)) writeJSON(K.market, seedMarket());
    if (!lsGet(K.logs)) writeJSON(K.logs, []);
    if (!lsGet(K.votes)) writeJSON(K.votes, {});
    if (!lsGet(K.tipVotes)) writeJSON(K.tipVotes, {});
    lsSet(K.seeded, '1');
  }

  /* ─────────────── 매핑 (DB snake_case ↔ 앱 camelCase) ─────────────── */
  function mapPoolReview(r) {
    return {
      id: r.id, poolSlug: r.pool_slug, poolName: r.pool_name, city: r.city || '', nickname: r.nickname || '수영러',
      rating: Number(r.rating) || 0, water: r.water || '', crowd: r.crowd || '', temp: r.temp || '', text: r.text || '',
      createdAt: r.created_at || '', sample: false, mine: r.user_id === myUid
    };
  }
  function mapItem(r) {
    return {
      id: r.id, category: r.category, brand: r.brand || '', product: r.product || '', priceRange: r.price_range || '',
      rating: Number(r.rating) || 0, pros: r.pros || '', cons: r.cons || '', nickname: r.nickname || '수영러',
      createdAt: r.created_at || '', sample: false, mine: r.user_id === myUid
    };
  }
  function mapReply(r) {
    return { id: r.id, nickname: r.nickname || '수영러', body: r.body || '', createdAt: r.created_at || '', sample: false, mine: r.user_id === myUid };
  }
  function mapLog(r) {
    return { id: r.id, date: r.date, poolName: r.pool_name || '', distanceM: Number(r.distance_m) || 0, durationMin: Number(r.duration_min) || 0,
      stroke: r.stroke || '자유형', memo: r.memo || '', createdAt: r.created_at || '' };
  }
  function mapTip(r) {
    return { id: r.id, category: r.category, title: r.title || '', body: r.body || '', nickname: r.nickname || '수영러',
      createdAt: r.created_at || '', likes: 0, bookmarks: 0, myVotes: {}, sample: false, mine: r.user_id === myUid };
  }
  function mapMarket(r) {
    return { id: r.id, title: r.title || '', category: r.category, condition: r.item_condition || '거의 새것', status: r.status || '판매중',
      price: Number(r.price) || 0, tradeMethod: r.trade_method || '직거래', region: r.region || '', contact: r.contact || '',
      description: r.description || '', nickname: r.nickname || '수영러', createdAt: r.created_at || '', updatedAt: r.updated_at || '',
      sample: false, mine: r.user_id === myUid };
  }

  /* ─────────────── 초기화 ─────────────── */
  async function init() {
    clientId = lsGet(K.clientId) || '';
    if (!clientId) { clientId = uid('c'); lsSet(K.clientId, clientId); }

    if (REMOTE_WANTED) {
      try {
        if (!(window.supabase && window.supabase.createClient)) await loadScript(SUPABASE_JS);
        if (!(window.supabase && window.supabase.createClient)) throw new Error('Supabase 스크립트를 불러오지 못했어요');
        sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
        var sess = await sb.auth.getSession();
        var session = sess && sess.data ? sess.data.session : null;
        if (!session) {
          var anon = await sb.auth.signInAnonymously();
          if (anon.error) throw anon.error;
          session = anon.data.session;
        }
        myUid = session.user.id;
        var prefs = getPrefs();
        var res = await sb.from('profiles').select('*').eq('id', myUid).limit(1);
        if (res.error) throw res.error;
        if (res.data && res.data.length) {
          await detectAvatarColumn(res.data[0]);
          profile = mapRemoteProfile(res.data[0], prefs);
        } else {
          await detectAvatarColumn(null);
          profile = normalizeProfile(Object.assign({}, DEFAULT_PROFILE, prefs));
          await upsertProfileRemote();
        }
        mode = 'supabase';
        saveProfileLocal(profile);
        return { mode: mode, clientId: clientId, uid: myUid, note: note };
      } catch (e) {
        warn(e);
        note = 'Supabase 연결에 실패해 로컬 데모 모드로 열었어요. (' + (e && e.message ? e.message : e) + ')';
        mode = 'local'; sb = null; myUid = null;
      }
    }

    mode = 'local';
    ensureSeedLocal();
    profile = loadProfileLocal();
    saveProfileLocal(profile);
    return { mode: mode, clientId: clientId, uid: null, note: note };
  }

  function getMode() { return mode; }
  function getNote() { return note; }
  function getClientId() { return clientId; }
  function getProfile() { return Object.assign({}, profile); }

  async function saveProfile(p) {
    profile = normalizeProfile(Object.assign({}, profile, p));
    saveProfileLocal(profile);
    if (mode === 'supabase' && sb && myUid) {
      try { await upsertProfileRemote(); } catch (e) { warn(e); }
    }
    return Object.assign({}, profile);
  }

  /* ─────────────── 수영장 리뷰 ─────────────── */
  async function listPoolReviews() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('pool_reviews').select('*').order('created_at', { ascending: false }).limit(400);
        if (res.error) throw res.error;
        return (res.data || []).map(mapPoolReview);
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    return readJSON(K.reviews, []).slice().sort(byCreatedDesc);
  }

  async function addPoolReview(input) {
    var row = {
      pool_slug: clip(input.poolSlug, 48), pool_name: clip(input.poolName, 80), city: clip(input.city || '', 60),
      nickname: clip(input.nickname || profile.nickname, 16), rating: Math.max(1, Math.min(5, parseInt(input.rating, 10) || 5)),
      water: input.water || '', crowd: input.crowd || '', temp: input.temp || '', text: clip(input.text, 400)
    };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('pool_reviews').insert(row).select('*').single();
        if (res.error) throw res.error;
        return mapPoolReview(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.reviews, []);
    var item = {
      id: uid('pr'), poolSlug: row.pool_slug, poolName: row.pool_name, city: row.city, nickname: row.nickname,
      rating: row.rating, water: row.water, crowd: row.crowd, temp: row.temp, text: row.text,
      createdAt: nowISO(), sample: false, mine: true
    };
    list.unshift(item);
    writeJSON(K.reviews, list);
    return item;
  }

  async function deletePoolReview(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('pool_reviews').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    var list = readJSON(K.reviews, []).filter(function (r) { return r.id !== id; });
    writeJSON(K.reviews, list);
    return true;
  }

  /* ─────────────── 아이템 후기 ─────────────── */
  async function listItemReviews() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('item_reviews').select('*').order('created_at', { ascending: false }).limit(300);
        if (res.error) throw res.error;
        return (res.data || []).map(mapItem);
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    return readJSON(K.items, []).slice().sort(byCreatedDesc);
  }

  async function addItemReview(input) {
    var row = {
      category: input.category, brand: clip(input.brand || '', 40), product: clip(input.product, 80),
      price_range: input.priceRange || '', rating: Math.max(1, Math.min(5, parseInt(input.rating, 10) || 5)),
      pros: clip(input.pros, 400), cons: clip(input.cons, 300), nickname: clip(input.nickname || profile.nickname, 16)
    };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('item_reviews').insert(row).select('*').single();
        if (res.error) throw res.error;
        return mapItem(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.items, []);
    var item = Object.assign({ id: uid('it'), createdAt: nowISO(), sample: false, mine: true }, row, { priceRange: row.price_range });
    delete item.price_range;
    list.unshift(item);
    writeJSON(K.items, list);
    return item;
  }

  async function deleteItemReview(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('item_reviews').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    writeJSON(K.items, readJSON(K.items, []).filter(function (r) { return r.id !== id; }));
    return true;
  }

  /* ─────────────── 수영 고민 Q&A ─────────────── */
  async function listQna() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('qna_posts').select('*, qna_replies(*)').order('created_at', { ascending: false }).limit(200);
        if (res.error) throw res.error;
        var vres = await sb.from('qna_votes').select('post_id,kind,user_id');
        if (vres.error) throw vres.error;
        var counts = {}; var mineVotes = {};
        (vres.data || []).forEach(function (v) {
          counts[v.post_id] = counts[v.post_id] || { empathy: 0, helpful: 0 };
          counts[v.post_id][v.kind] = (counts[v.post_id][v.kind] || 0) + 1;
          if (v.user_id === myUid) {
            mineVotes[v.post_id] = mineVotes[v.post_id] || {};
            mineVotes[v.post_id][v.kind] = true;
          }
        });
        return (res.data || []).map(function (p) {
          var c = counts[p.id] || { empathy: 0, helpful: 0 };
          return {
            id: p.id, category: p.category, title: p.title, body: p.body || '', nickname: p.nickname || '수영러',
            createdAt: p.created_at || '', empathy: c.empathy || 0, helpful: c.helpful || 0,
            myVotes: mineVotes[p.id] || {}, sample: false, mine: p.user_id === myUid,
            replies: (p.qna_replies || []).slice().sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); }).map(mapReply)
          };
        });
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    var votes = readJSON(K.votes, {});
    return readJSON(K.qna, []).slice().sort(byCreatedDesc).map(function (p) {
      return Object.assign({}, p, { myVotes: votes[p.id] || {}, replies: (p.replies || []).slice() });
    });
  }

  async function addQna(input) {
    var row = {
      category: input.category, title: clip(input.title, 80), body: clip(input.body, 800),
      nickname: clip(input.nickname || profile.nickname, 16)
    };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('qna_posts').insert(row).select('*').single();
        if (res.error) throw res.error;
        var p = res.data;
        return { id: p.id, category: p.category, title: p.title, body: p.body || '', nickname: p.nickname, createdAt: p.created_at,
          empathy: 0, helpful: 0, myVotes: {}, sample: false, mine: true, replies: [] };
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.qna, []);
    var post = { id: uid('qa'), category: row.category, title: row.title, body: row.body, nickname: row.nickname,
      createdAt: nowISO(), empathy: 0, helpful: 0, sample: false, mine: true, replies: [] };
    list.unshift(post);
    writeJSON(K.qna, list);
    return Object.assign({}, post, { myVotes: {} });
  }

  async function addReply(postId, body) {
    var text = clip(body, 800);
    if (mode === 'supabase' && sb) {
      try {
        var row = { post_id: postId, user_id: myUid, nickname: clip(profile.nickname, 16), body: text };
        var res = await sb.from('qna_replies').insert(row).select('*').single();
        if (res.error) throw res.error;
        return mapReply(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.qna, []);
    var post = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === postId) post = list[i];
    if (!post) throw new Error('질문을 찾지 못했어요');
    var reply = { id: uid('qr'), nickname: clip(profile.nickname, 16), body: text, createdAt: nowISO(), sample: false, mine: true };
    post.replies = post.replies || [];
    post.replies.push(reply);
    writeJSON(K.qna, list);
    return reply;
  }

  async function toggleQnaVote(postId, kind) {
    if (mode === 'supabase' && sb) {
      try {
        var ex = await sb.from('qna_votes').select('post_id').eq('post_id', postId).eq('user_id', myUid).eq('kind', kind);
        if (ex.error) throw ex.error;
        var active;
        if (ex.data && ex.data.length) {
          var del = await sb.from('qna_votes').delete().eq('post_id', postId).eq('user_id', myUid).eq('kind', kind);
          if (del.error) throw del.error;
          active = false;
        } else {
          var ins = await sb.from('qna_votes').insert({ post_id: postId, user_id: myUid, kind: kind });
          if (ins.error) throw ins.error;
          active = true;
        }
        var cnt = await sb.from('qna_votes').select('kind').eq('post_id', postId);
        if (cnt.error) throw cnt.error;
        var e = 0, h = 0;
        (cnt.data || []).forEach(function (v) { if (v.kind === 'empathy') e++; else if (v.kind === 'helpful') h++; });
        return { kind: kind, active: active, empathy: e, helpful: h };
      } catch (err) { warn(err); throw err; }
    }
    ensureSeedLocal();
    var list = readJSON(K.qna, []);
    var votes = readJSON(K.votes, {});
    var post = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === postId) post = list[i];
    if (!post) throw new Error('질문을 찾지 못했어요');
    var pv = votes[postId] || {};
    var activeL = !pv[kind];
    pv[kind] = activeL;
    votes[postId] = pv;
    post[kind] = Math.max(0, (post[kind] || 0) + (activeL ? 1 : -1));
    writeJSON(K.qna, list);
    writeJSON(K.votes, votes);
    return { kind: kind, active: activeL, empathy: post.empathy || 0, helpful: post.helpful || 0 };
  }

  async function deleteQna(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('qna_posts').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    writeJSON(K.qna, readJSON(K.qna, []).filter(function (p) { return p.id !== id; }));
    return true;
  }

  /* ─────────────── 개인 수영 기록 ─────────────── */
  async function listSwimLogs() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('swim_logs').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }).limit(400);
        if (res.error) throw res.error;
        return (res.data || []).map(mapLog);
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    return readJSON(K.logs, []).slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }

  async function addSwimLog(input) {
    var row = {
      date: String(input.date || '').slice(0, 10), pool_name: clip(input.poolName, 80),
      distance_m: Math.max(0, Math.min(100000, parseInt(input.distanceM, 10) || 0)),
      duration_min: Math.max(0, Math.min(1440, parseInt(input.durationMin, 10) || 0)),
      stroke: input.stroke || '자유형', memo: clip(input.memo, 200)
    };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('swim_logs').insert(row).select('*').single();
        if (res.error) throw res.error;
        return mapLog(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.logs, []);
    var item = { id: uid('lg'), date: row.date, poolName: row.pool_name, distanceM: row.distance_m, durationMin: row.duration_min,
      stroke: row.stroke, memo: row.memo, createdAt: nowISO() };
    list.unshift(item);
    writeJSON(K.logs, list);
    return item;
  }

  async function deleteSwimLog(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('swim_logs').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    writeJSON(K.logs, readJSON(K.logs, []).filter(function (l) { return l.id !== id; }));
    return true;
  }

  /* ─────────────── 💡 수영 팁 ─────────────── */
  async function listTips() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('swim_tips').select('*').order('created_at', { ascending: false }).limit(300);
        if (res.error) throw res.error;
        var vres = await sb.from('swim_tip_votes').select('tip_id,kind,user_id');
        if (vres.error) throw vres.error;
        var counts = {}, mineVotes = {};
        (vres.data || []).forEach(function (v) {
          counts[v.tip_id] = counts[v.tip_id] || { like: 0, bookmark: 0 };
          counts[v.tip_id][v.kind] = (counts[v.tip_id][v.kind] || 0) + 1;
          if (v.user_id === myUid) {
            mineVotes[v.tip_id] = mineVotes[v.tip_id] || {};
            mineVotes[v.tip_id][v.kind] = true;
          }
        });
        var mappedTips = (res.data || []).map(function (t) {
          var c = counts[t.id] || { like: 0, bookmark: 0 };
          var o = mapTip(t);
          o.likes = c.like || 0; o.bookmarks = c.bookmark || 0; o.myVotes = mineVotes[t.id] || {};
          return o;
        });
        return mappedTips.length ? mappedTips : seedTips();
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    var votes = readJSON(K.tipVotes, {});
    var localList = readJSON(K.tips, []).slice().sort(byCreatedDesc).map(function (t) {
      return Object.assign({}, t, { myVotes: Object.assign({}, votes[t.id] || {}) });
    });
    // 실시간 모드에서 아직 올라온 글이 없으면 '예시' 팁을 체험용으로 보여 줘요
    if (mode === 'supabase' && sb) return seedTips();
    return localList;
  }

  async function addTip(input) {
    var category = TIP_CATS.indexOf(input.category) >= 0 ? input.category : TIP_CATS[0];
    var row = { category: category, title: clip(input.title, 80), body: clip(input.body, 1000), nickname: clip(input.nickname || profile.nickname, 16) };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('swim_tips').insert(row).select('*').single();
        if (res.error) throw res.error;
        var o = mapTip(res.data); o.myVotes = {};
        return o;
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.tips, []);
    var tip = { id: uid('tp'), category: row.category, title: row.title, body: row.body, nickname: row.nickname,
      createdAt: nowISO(), likes: 0, bookmarks: 0, sample: false, mine: true };
    list.unshift(tip);
    writeJSON(K.tips, list);
    return Object.assign({}, tip, { myVotes: {} });
  }

  async function toggleTipVote(tipId, kind) {
    if (kind !== 'like' && kind !== 'bookmark') throw new Error('알 수 없는 투표 종류예요');
    if (mode === 'supabase' && sb) {
      try {
        var ex = await sb.from('swim_tip_votes').select('tip_id').eq('tip_id', tipId).eq('user_id', myUid).eq('kind', kind);
        if (ex.error) throw ex.error;
        var active;
        if (ex.data && ex.data.length) {
          var del = await sb.from('swim_tip_votes').delete().eq('tip_id', tipId).eq('user_id', myUid).eq('kind', kind);
          if (del.error) throw del.error;
          active = false;
        } else {
          var ins = await sb.from('swim_tip_votes').insert({ tip_id: tipId, user_id: myUid, kind: kind });
          if (ins.error) throw ins.error;
          active = true;
        }
        var cnt = await sb.from('swim_tip_votes').select('kind').eq('tip_id', tipId);
        if (cnt.error) throw cnt.error;
        var l = 0, b = 0;
        (cnt.data || []).forEach(function (v) { if (v.kind === 'like') l++; else if (v.kind === 'bookmark') b++; });
        return { kind: kind, active: active, likes: l, bookmarks: b };
      } catch (err) { warn(err); throw err; }
    }
    ensureSeedLocal();
    var list = readJSON(K.tips, []);
    var votes = readJSON(K.tipVotes, {});
    var tip = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === tipId) tip = list[i];
    if (!tip) throw new Error('팁을 찾지 못했어요');
    var tv = votes[tipId] || {};
    var activeL = !tv[kind];
    tv[kind] = activeL;
    votes[tipId] = tv;
    var key = kind === 'like' ? 'likes' : 'bookmarks';
    tip[key] = Math.max(0, (Number(tip[key]) || 0) + (activeL ? 1 : -1));
    writeJSON(K.tips, list);
    writeJSON(K.tipVotes, votes);
    return { kind: kind, active: activeL, likes: tip.likes || 0, bookmarks: tip.bookmarks || 0 };
  }

  async function deleteTip(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('swim_tips').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    writeJSON(K.tips, readJSON(K.tips, []).filter(function (t) { return t.id !== id; }));
    return true;
  }

  /* ─────────────── 🛍️ 수영 중고 판매 ─────────────── */
  async function listMarket() {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('market_posts').select('*').order('created_at', { ascending: false }).limit(300);
        if (res.error) throw res.error;
        var mapped = (res.data || []).map(mapMarket);
        // 실시간 모드에서 아직 올라온 글이 없으면 '예시' 상품을 체험용으로 보여 줘요
        return mapped.length ? mapped : seedMarket();
      } catch (e) { warn(e); }
    }
    ensureSeedLocal();
    return readJSON(K.market, []).slice().sort(byCreatedDesc);
  }

  async function addMarket(input) {
    var row = {
      title: clip(input.title, 80),
      category: MARKET_CATS.indexOf(input.category) >= 0 ? input.category : MARKET_CATS[0],
      item_condition: MARKET_CONDS.indexOf(input.condition) >= 0 ? input.condition : MARKET_CONDS[1],
      status: MARKET_STATUSES.indexOf(input.status) >= 0 ? input.status : MARKET_STATUSES[0],
      price: Math.max(0, Math.min(100000000, parseInt(input.price, 10) || 0)),
      trade_method: MARKET_TRADES.indexOf(input.tradeMethod) >= 0 ? input.tradeMethod : MARKET_TRADES[0],
      region: clip(input.region || '', 40), contact: clip(input.contact || '', 120),
      description: clip(input.description || '', 600), nickname: clip(input.nickname || profile.nickname, 16)
    };
    if (mode === 'supabase' && sb) {
      try {
        row.user_id = myUid;
        var res = await sb.from('market_posts').insert(row).select('*').single();
        if (res.error) throw res.error;
        return mapMarket(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.market, []);
    var post = {
      id: uid('mk'), title: row.title, category: row.category, condition: row.item_condition, status: row.status,
      price: row.price, tradeMethod: row.trade_method, region: row.region, contact: row.contact,
      description: row.description, nickname: row.nickname, createdAt: nowISO(), updatedAt: nowISO(), sample: false, mine: true
    };
    list.unshift(post);
    writeJSON(K.market, list);
    return post;
  }

  async function updateMarketStatus(id, status) {
    if (MARKET_STATUSES.indexOf(status) < 0) throw new Error('알 수 없는 판매 상탴예요');
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('market_posts').update({ status: status }).eq('id', id).eq('user_id', myUid).select('*').single();
        if (res.error) throw res.error;
        return mapMarket(res.data);
      } catch (e) { warn(e); throw e; }
    }
    ensureSeedLocal();
    var list = readJSON(K.market, []);
    var post = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) post = list[i];
    if (!post) throw new Error('상품을 찾지 못했어요');
    post.status = status; post.updatedAt = nowISO();
    writeJSON(K.market, list);
    return post;
  }

  async function deleteMarket(id) {
    if (mode === 'supabase' && sb) {
      try {
        var res = await sb.from('market_posts').delete().eq('id', id).eq('user_id', myUid);
        if (res.error) throw res.error;
        return true;
      } catch (e) { warn(e); throw e; }
    }
    writeJSON(K.market, readJSON(K.market, []).filter(function (p) { return p.id !== id; }));
    return true;
  }

  /* ─────────────── 오픈월드 실시간(월드 버스) ─────────────── */
  function subscribeLocalWorld(cb) {
    var bc = null;
    try { bc = new BroadcastChannel('apool-world-v1'); } catch (e) { bc = null; }
    if (bc) {
      bc.onmessage = function (ev) {
        var d = ev.data;
        if (!d || d.from === clientId) return;
        if (d.type === 'move' && cb.onMove) cb.onMove(d.payload);
        else if (d.type === 'chat' && cb.onChat) cb.onChat(d.payload);
        else if (d.type === 'emote' && cb.onEmote) cb.onEmote(d.payload);
      };
    }
    if (cb.onPresence) cb.onPresence(1, null);
    return {
      send: function (type, payload) { try { if (bc) bc.postMessage({ type: type, payload: payload, from: clientId }); } catch (e) {} },
      track: function () {},
      close: function () { try { if (bc) bc.close(); } catch (e) {} }
    };
  }

  function subscribeRemoteWorld(cb) {
    var ch = sb.channel(CHANNEL, {
      config: { broadcast: { self: false }, presence: { key: clientId } }
    });
    ch.on('broadcast', { event: 'move' }, function (msg) { if (msg && msg.payload && cb.onMove) cb.onMove(msg.payload); });
    ch.on('broadcast', { event: 'chat' }, function (msg) { if (msg && msg.payload && cb.onChat) cb.onChat(msg.payload); });
    ch.on('broadcast', { event: 'emote' }, function (msg) { if (msg && msg.payload && cb.onEmote) cb.onEmote(msg.payload); });
    ch.on('presence', { event: 'sync' }, function () {
      try {
        var st = ch.presenceState();
        var ids = {};
        Object.keys(st || {}).forEach(function (k) {
          (st[k] || []).forEach(function (p) { if (p && p.id) ids[p.id] = true; });
        });
        var n = Object.keys(ids).length;
        if (cb.onPresence) cb.onPresence(Math.max(1, n), st);
      } catch (e) {}
    });
    ch.subscribe(function (status) {
      if (status === 'SUBSCRIBED') {
        try { ch.track({ id: clientId, nickname: profile ? profile.nickname : '수영러', joined_at: nowISO() }); } catch (e) {}
      }
    });
    return {
      send: function (type, payload) { try { ch.send({ type: 'broadcast', event: type, payload: payload }); } catch (e) {} },
      track: function (state) { try { ch.track(Object.assign({ id: clientId, joined_at: nowISO() }, state || {})); } catch (e) {} },
      close: function () { try { sb.removeChannel(ch); } catch (e) {} }
    };
  }

  function subscribeWorld(cb) {
    if (mode === 'supabase' && sb) return subscribeRemoteWorld(cb);
    return subscribeLocalWorld(cb);
  }

  /* ─────────────── 공개 API ─────────────── */
  window.SwimStore = {
    init: init,
    getMode: getMode,
    getNote: getNote,
    getClientId: getClientId,
    getProfile: getProfile,
    saveProfile: saveProfile,
    listPoolReviews: listPoolReviews,
    addPoolReview: addPoolReview,
    deletePoolReview: deletePoolReview,
    listItemReviews: listItemReviews,
    addItemReview: addItemReview,
    deleteItemReview: deleteItemReview,
    listQna: listQna,
    addQna: addQna,
    addReply: addReply,
    toggleQnaVote: toggleQnaVote,
    deleteQna: deleteQna,
    listSwimLogs: listSwimLogs,
    addSwimLog: addSwimLog,
    deleteSwimLog: deleteSwimLog,
    listTips: listTips,
    addTip: addTip,
    toggleTipVote: toggleTipVote,
    deleteTip: deleteTip,
    listMarket: listMarket,
    addMarket: addMarket,
    updateMarketStatus: updateMarketStatus,
    deleteMarket: deleteMarket,
    world: { subscribe: subscribeWorld }
  };
})();
