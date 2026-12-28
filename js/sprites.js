/* ═══════════════════════════════════════════════════════════════════
   js/sprites.js — 고밀도 도트 스프라이트 v3 (외곽선 #4B2E21 치비 캐릭터)
   ──────────────────────────────────────────────────────────────────
   · assets/img/ 의 스프라이트 PNG(논리 픽셀 크기 그대로 저장)를 불러와
     수모·수영복·피부·수경·머리카락 색을 픽셀 단위 팔레트 스왑(HSL)으로 칠해요.
   · v3 추가: 헤어스타일 4종 레이어(짧은머리·단발·긴머리·포니테일), 민머리(수모 OFF),
     수영복 타입 4종(원피스·투피스·반바지·래시가드), 걸터앉기 포즈(정면 sit / 측면 sitSide).
   · v3.1 수정: 수모 쓰기(capOn)면 머리 스타일과 상관없이 100% 수모만 쓴 모습(꼬리·머리카락 레이어 없음),
     긴머리 레이어를 어깨선을 따라 자연스럽게 흐르도록 다시 그리고, 수건은 몸통 실루엣에 맞춘
     투명 픽셀 타월 오버레이(towel-*.png)로 교체해 흰 네모 현상을 없앴어요.
   · v3.2 추가: 노란 오리 튜브(tube='yellowduck', tube-yellowduck.png 30×25 투명 도트 스프라이트).
     둥둥 뜬 모습은 바라보는 방향(facing)에 맞춰 자연스럽게 좌우 반전되고, 풀장 소품용 drawTubeProp 도 넣었어요.
   · v3.3 리워크: tube-yellowduck.png 를 플라밍고(tube-duck.png 팔레트 스왑)와 같은 30×25 실루엣·명암·화풍의
     골든 옐로 팔레트 스프라이트로 교체(해상도·좌표 동일, drawFloating/drawTubeProp 수정 없음).
   · world.js 의 drawStanding / drawSitting / drawSwimming / drawFloating 이
     이 모듈을 불러요.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var BASE = 'assets/img/';
  var DEF_HAIR = '#5B3A1E';
  var FLAMINGO = '#FF5CA8';
  var HAIR_W = 18, HAIR_H = 30;   // 헤어 레이어 캔버스 (base col c == hair col c+2)
  var COMP_W = 20, COMP_H = 30;   // 합성 캔버스 (base 14x26 을 x=3, y=0 에 놓음)

  /* ─────────────── 이미지 정의 ─────────────── */
  var DEFS = {
    stand:   { src: BASE + 'spr-stand.png',    w: 14, h: 26, recolor: true },
    sit:     { src: BASE + 'spr-sit.png',      w: 14, h: 26, recolor: true },
    side:    { src: BASE + 'spr-side.png',     w: 14, h: 26, recolor: true },
    sitSide: { src: BASE + 'spr-sit-side.png', w: 14, h: 26, recolor: true },
    swim:    { src: BASE + 'spr-swim.png',     w: 32, h: 15, recolor: true },
    duck:    { src: BASE + 'tube-duck.png',    w: 30, h: 25, recolor: false },
    yellowduck: { src: BASE + 'tube-yellowduck.png', w: 30, h: 25, recolor: false },
    donut:   { src: BASE + 'tube-donut.png',   w: 26, h: 20, recolor: false },
    drink:   { src: BASE + 'icon-drink.png',   w: 48, h: 48, recolor: false }
  };
  var HAIR_SRC = {};
  ['short', 'bob', 'long', 'pony'].forEach(function (st) {
    HAIR_SRC['hair-front-' + st] = BASE + 'hair-front-' + st + '.png';
    HAIR_SRC['hair-side-' + st] = BASE + 'hair-side-' + st + '.png';
  });
  HAIR_SRC['tail-front-pony'] = BASE + 'tail-front-pony.png';
  HAIR_SRC['tail-side-pony'] = BASE + 'tail-side-pony.png';
  // v3.1: 수건 두르기 — 몸통 실루엣에 딱 맞춘 투명 픽셀 타월 오버레이(14×26, base 와 같은 좌표)
  var TOWEL_SRC = {
    'towel-stand': BASE + 'towel-front.png',
    'towel-side': BASE + 'towel-side.png',
    'towel-sit': BASE + 'towel-sit.png',
    'towel-sit-side': BASE + 'towel-sit-side.png'
  };

  var IMG = {};
  var total = Object.keys(DEFS).length + Object.keys(HAIR_SRC).length + Object.keys(TOWEL_SRC).length;
  var pending = total;
  var listeners = [];
  function loaded() {
    pending--;
    if (pending <= 0) { var ls = listeners.slice(); listeners = []; ls.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  }
  Object.keys(DEFS).forEach(function (k) {
    var img = new Image();
    img.onload = function () { DEFS[k].img = img; loaded(); };
    img.onerror = loaded;
    img.src = DEFS[k].src;
  });
  Object.keys(HAIR_SRC).forEach(function (k) {
    var img = new Image();
    img.onload = function () { IMG[k] = img; loaded(); };
    img.onerror = loaded;
    img.src = HAIR_SRC[k];
  });
  Object.keys(TOWEL_SRC).forEach(function (k) {
    var img = new Image();
    img.onload = function () { IMG[k] = img; loaded(); };
    img.onerror = loaded;
    img.src = TOWEL_SRC[k];
  });

  /* ─────────────── 색 변환 유틸 ─────────────── */
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function hex2hsl(hex) {
    var c = String(hex || '').trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(c)) c = '#E2635C';
    return rgb2hsl(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16));
  }

  /* ─────────────── 팔레트 스왑 (기본 스프라이트) ─────────────── */
  function recolorCanvas(g, d, prof, kind) {
    var id = g.getImageData(0, 0, d.w, d.h), px = id.data;
    var capOn = prof.capOn !== false;
    var hairT = hex2hsl(prof.hairColor || DEF_HAIR);
    var capT = capOn ? hex2hsl(prof.cap || '#E2635C') : hairT;
    var suitT = hex2hsl(prof.suit || '#45A9D3');
    var skinT = hex2hsl(prof.skin || '#FCE0C4');
    var gogT = hex2hsl(prof.goggles || '#5BB8E8');
    var gogOn = prof.gogglesOn !== false;
    var st = prof.suitType || 'onepiece';
    var h = d.h;
    var bandFrom = Math.round(h * 0.655), bandTo = Math.round(h * 0.735); // 투피스 허리 라인
    var shortsLine = Math.round(h * 0.74);                                // 반바지: 위쪽은 민소매 피부
    var rashFrom = Math.round(h * 0.52);                                  // 래시가드: 팔·다리 덮기
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < d.w; x++) {
        var i = (y * d.w + x) * 4;
        if (px[i + 3] < 128) continue;
        var hsl = rgb2hsl(px[i], px[i + 1], px[i + 2]);
        var hh = hsl[0], s = hsl[1], l = hsl[2];
        if (l < 0.30) continue; // 외곽선·눈동자·수경 렌즈는 그대로
        var tgt = null, baseL = 0.52;
        var isCap = (s >= 0.30 && hh > 200 && hh <= 255);
        var isGog = (s >= 0.30 && hh >= 168 && hh <= 200);
        var isSuit = (s >= 0.40 && (hh >= 338 || hh <= 18));
        var isSkin = (s >= 0.10 && hh > 18 && hh < 55 && l > 0.45);
        if (isGog) {
          if (gogOn) { tgt = gogT; baseL = 0.52; }
          else { tgt = capT; baseL = 0.52; }
        } else if (isCap) {
          tgt = capT; baseL = 0.52;
        } else if (isSuit) {
          if (st === 'twopiece' && (kind === 'stand' || kind === 'side' || kind === 'sit' || kind === 'sitSide') && y >= bandFrom && y < bandTo) {
            tgt = skinT; baseL = 0.80;
          } else if (st === 'shorts' && y < shortsLine) {
            tgt = skinT; baseL = 0.80;
          } else { tgt = suitT; baseL = 0.52; }
        } else if (isSkin) {
          if (st === 'rashguard' && kind !== 'swim' && y >= rashFrom) { tgt = suitT; baseL = 0.80; }
          else { tgt = skinT; baseL = 0.80; }
        }
        if (!tgt) continue;
        var nl = Math.max(0.06, Math.min(0.97, tgt[2] * (l / baseL)));
        var rgb = hsl2rgb(tgt[0], tgt[1], nl);
        px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2];
      }
    }
    g.putImageData(id, 0, 0);
  }

  /* ─────────────── 헤어 레이어 색 변환 ─────────────── */
  function recolorHair(g, w, h, hex) {
    var id = g.getImageData(0, 0, w, h), px = id.data;
    var tgt = hex2hsl(hex || DEF_HAIR);
    var tgtL = Math.max(tgt[2], 0.20);
    for (var i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue;
      var hsl = rgb2hsl(px[i], px[i + 1], px[i + 2]);
      var hh = hsl[0], s = hsl[1], l = hsl[2];
      if (l < 0.24) continue;                        // 외곽선 #4B2E21 유지
      if (s < 0.18) continue;
      if (hh < 18 || hh > 38) continue;              // 금색 머리끈(y) 등은 유지
      var nl = Math.max(0.08, Math.min(0.95, tgtL * (l / 0.357)));
      var rgb = hsl2rgb(tgt[0], tgt[1], nl);
      px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2];
    }
    g.putImageData(id, 0, 0);
  }

  function recolorPink(g, d, hex) {
    var id = g.getImageData(0, 0, d.w, d.h), px = id.data;
    var tgt = hex2hsl(hex);
    for (var i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue;
      var hsl = rgb2hsl(px[i], px[i + 1], px[i + 2]);
      if (hsl[2] < 0.30) continue;
      if (hsl[1] >= 0.22 && (hsl[0] >= 300 || hsl[0] <= 8)) {
        var nl = Math.max(0.06, Math.min(0.97, tgt[2] * (hsl[2] / 0.62)));
        var rgb = hsl2rgb(tgt[0], tgt[1], nl);
        px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2];
      }
    }
    g.putImageData(id, 0, 0);
  }

  /* ─────────────── 헤어 레이어 선택 ─────────────── */
  var HAIR_STYLES = ['short', 'bob', 'long', 'pony'];
  function hairLayerKey(kind, prof) {
    if (kind === 'swim' || kind === 'duck' || kind === 'yellowduck' || kind === 'donut' || kind === 'drink') return null;
    var capOn = prof.capOn !== false;
    // v3.1: 수모 쓰기 ON 이면 머리 스타일과 상관없이 머리카락·꼬리 레이어를 하나도 그리지 않아요 (100% 수모만 쓴 모습)
    if (capOn) return null;
    var st = HAIR_STYLES.indexOf(prof.hairStyle) >= 0 ? prof.hairStyle : 'bob';
    var view = (kind === 'side' || kind === 'sitSide') ? 'side' : 'front';
    return 'hair-' + view + '-' + st;
  }

  /* ─────────────── 수건 레이어 선택 ─────────────── */
  var TOWEL_KEYS = { stand: 'towel-stand', side: 'towel-side', sit: 'towel-sit', sitSide: 'towel-sit-side' };
  function towelLayerKey(kind) { return TOWEL_KEYS[kind] || null; }

  /* ─────────────── 기본 스프라이트 캔버스 ─────────────── */
  var baseCache = {};
  function baseCanvas(kind, prof) {
    var d = DEFS[kind];
    if (!d || !d.img) return null;
    var key = [kind, prof.cap || '', prof.suit || '', prof.skin || '', prof.goggles || '', prof.hairColor || '',
      prof.capOn === false ? 0 : 1, prof.gogglesOn === false ? 0 : 1, prof.suitType || 'onepiece',
      kind === 'duck' ? (prof.tube || '') : ''].join('|');
    if (baseCache[key]) return baseCache[key];
    var cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
    var g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(d.img, 0, 0, d.w, d.h);
    if (d.recolor) recolorCanvas(g, d, prof, kind);
    else if (kind === 'duck' && prof.tube === 'flamingo') recolorPink(g, d, FLAMINGO);
    baseCache[key] = cv;
    return cv;
  }

  /* ─────────────── 헤어 레이어 캔버스 ─────────────── */
  var hairCache = {};
  function hairCanvas(layerKey, hairColor) {
    var img = IMG[layerKey];
    if (!img) return null;
    var key = layerKey + '|' + (hairColor || DEF_HAIR);
    if (hairCache[key]) return hairCache[key];
    var cv = document.createElement('canvas'); cv.width = HAIR_W; cv.height = HAIR_H;
    var g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, HAIR_W, HAIR_H);
    recolorHair(g, HAIR_W, HAIR_H, hairColor);
    hairCache[key] = cv;
    return cv;
  }

  /* ─────────────── 합성 스프라이트 (20×30) ─────────────── */
  // base(14×26) 를 (3,0) 에, 헤어 레이어(18×30) 를 (1,0) 에 합성.
  // → 합성 캔버스의 (px-10, dy) 에 그리면 기존 drawStanding 좌표와 똑같이 놓여요.
  var compCache = {};
  function composed(kind, prof, extraKey) {
    prof = prof || {};
    var base = baseCanvas(kind, prof);
    if (!base) return null;
    var layerKey = hairLayerKey(kind, prof);
    var towelOn = !!(extraKey && String(extraKey).indexOf('towel') >= 0);
    var towelKey = towelOn ? towelLayerKey(kind) : null;
    var key = [kind, prof.cap || '', prof.suit || '', prof.skin || '', prof.goggles || '', prof.hairColor || '',
      prof.capOn === false ? 0 : 1, prof.gogglesOn === false ? 0 : 1, prof.suitType || 'onepiece',
      prof.hairStyle || '', layerKey || '', towelKey || '', extraKey || ''].join('|');
    if (compCache[key]) return compCache[key];
    var cv = document.createElement('canvas'); cv.width = COMP_W; cv.height = COMP_H;
    var g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(base, 3, 0);
    // v3.1: 수건은 몸통 실루엣에 맞춘 투명 픽셀 레이어로 먼저 얹고, 긴 머리는 그 위로 자연스럽게 흘러내리게 해요.
    if (towelKey) {
      var tw = IMG[towelKey];
      if (tw) g.drawImage(tw, 3, 0, 14, 26);
    }
    if (layerKey) {
      var hc = hairCanvas(layerKey, prof.hairColor);
      if (hc) g.drawImage(hc, 1, 0);
    }
    compCache[key] = cv;
    return cv;
  }

  /* ─────────────── 작은 그리기 도우미 ─────────────── */
  function waterRing(g, cx, cy, rx, ry, fill, stroke) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }
  function drawCan(g, dx, dy) {
    var d = DEFS.drink; if (!d.img) return;
    g.drawImage(d.img, 0, 0, d.w, d.h, dx, dy, 8, 8);
  }

  /* ─────────────── 서 있기 / 걷기 ─────────────── */
  function drawStanding(g, x, y, prof, dir, phase, moving, towel) {
    var px = Math.round(x), py = Math.round(y);
    g.fillStyle = 'rgba(60,40,20,.28)';
    g.fillRect(px - 5, py, 10, 2); g.fillRect(px - 6, py + 1, 12, 1);

    var kind = moving ? 'side' : 'stand';
    var extra = towel ? 'towel' : '';
    var spr = composed(kind, prof, extra);
    if (!spr && kind === 'side') spr = composed('stand', prof, extra);
    if (!spr) return;
    var stepB = moving ? (Math.sin((phase || 0) * 10) > 0 ? -1 : 0) : 0;
    var dx = px - 10;
    var dy = py - 24 + stepB;
    var flip = (kind === 'side' && dir < 0);
    if (flip) {
      g.save(); g.translate(dx + COMP_W, dy); g.scale(-1, 1); g.drawImage(spr, 0, 0); g.restore();
    } else {
      g.drawImage(spr, dx, dy);
    }
    if (prof && prof.drinkOn) drawCan(g, px + (flip ? -9 : 5), dy + Math.round(26 * 0.56));
  }

  /* ─────────────── 걸터앉기 (정면: 풀장 턱·선베드) ─────────────── */
  // 앵커: 엉덩이가 닿는 자리(py) — 머리 꼭대기는 py-20, 다리는 py+1..py+5 로 흘러내려요.
  function drawSitting(g, x, y, prof, phase, onEdge, towel) {
    var px = Math.round(x), py = Math.round(y);
    var spr = composed('sit', prof, towel ? 'towel' : '');
    if (!spr) { drawStanding(g, x, y, prof, 1, phase, false, !!towel); return; }
    var breath = (Math.sin((phase || 0) * 1.6) > 0.6) ? -1 : 0;
    var dy = py - 20 + breath;
    // 턱에 걸터앉은 자리 그림자
    g.fillStyle = 'rgba(60,40,20,.25)';
    g.fillRect(px - 6, py, 12, 2);
    g.drawImage(spr, px - 10, dy);
    if (onEdge) {
      // 물에 담근 발끝 잔물결
      var k = 0.5 + 0.5 * Math.sin((phase || 0) * 2.4);
      g.fillStyle = 'rgba(235,250,255,' + (0.45 + 0.35 * k).toFixed(2) + ')';
      g.fillRect(px - 6, py + 4, 3, 1); g.fillRect(px + 4, py + 4, 3, 1);
      g.fillStyle = 'rgba(220,246,255,' + (0.30 + 0.35 * (1 - k)).toFixed(2) + ')';
      g.fillRect(px - 8, py + 6, 4, 1); g.fillRect(px + 5, py + 6, 4, 1);
    }
  }

  /* ─────────────── 걸터앉기 (측면: 풀장 좌우 턱) ─────────────── */
  function drawSittingSide(g, x, y, prof, facing, phase, towel) {
    var px = Math.round(x), py = Math.round(y);
    var spr = composed('sitSide', prof, towel ? 'towel' : '');
    if (!spr) { drawSitting(g, x, y, prof, phase, true, !!towel); return; }
    var breath = (Math.sin((phase || 0) * 1.6) > 0.6) ? -1 : 0;
    var dx = px - 10, dy = py - 19 + breath;
    g.fillStyle = 'rgba(60,40,20,.25)';
    g.fillRect(px - 3, py + 1, 9, 2);
    if (facing < 0) {
      g.save(); g.translate(dx + COMP_W, dy); g.scale(-1, 1); g.drawImage(spr, 0, 0); g.restore();
    } else {
      g.drawImage(spr, dx, dy);
    }
    var k = 0.5 + 0.5 * Math.sin((phase || 0) * 2.4);
    var rx = px + (facing < 0 ? -5 : 5);
    g.fillStyle = 'rgba(235,250,255,' + (0.45 + 0.35 * k).toFixed(2) + ')';
    g.fillRect(rx - 2, py + 5, 4, 1);
  }

  /* ─────────────── 수영 (옆모습) ─────────────── */
  function drawSwimming(g, x, y, prof, t, phase, facing) {
    var px = Math.round(x), py = Math.round(y);
    var bobY = Math.round(Math.sin(t * 2 + (phase || 0)) * 0.8);
    waterRing(g, px, py + 4, 15, 5, 'rgba(30,110,150,.20)', null);
    waterRing(g, px, py + 4, 16, 6, null, 'rgba(220,246,255,.85)');
    var spr = baseCanvas('swim', prof);
    if (!spr) return;
    var w = spr.width, h = spr.height;
    var dx = px - Math.floor(w / 2), dy = py - Math.floor(h / 2) + bobY;
    if (facing < 0) {
      g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(spr, 0, 0); g.restore();
    } else {
      g.drawImage(spr, dx, dy);
    }
    // 물보라
    if (Math.sin((phase || 0) * 10 + 0.5) > 0.3) {
      g.fillStyle = '#EAF9FF';
      var wx = px - (facing >= 0 ? 15 : -15);
      g.fillRect(wx, py - 1, 1, 1); g.fillRect(wx - 2, py + 2, 1, 1); g.fillRect(wx + 1, py + 4, 1, 1);
    }
  }

  /* ─────────────── 튜브 타고 둥둥 ─────────────── */
  function ringKindOf(tube) {
    if (tube === 'donut') return 'donut';
    if (tube === 'yellowduck') return 'yellowduck';
    return 'duck';   // 'duck' | 'flamingo' (tube-duck.png 를 핑크로 스왑)
  }
  function drawFloating(g, x, y, prof, t, bobPhase, facing) {
    var py = Math.round(y + Math.sin(t * 2.2 + (bobPhase || 0)) * 0.9);
    var px = Math.round(x);
    var tube = (prof && prof.tube && prof.tube !== 'none') ? prof.tube : 'duck';
    var ringKind = ringKindOf(tube);
    waterRing(g, px, py + 6, 16, 6, 'rgba(30,110,150,.20)', null);
    waterRing(g, px, py + 6, 17, 7, null, 'rgba(220,246,255,.85)');

    var ring = baseCanvas(ringKind, prof);
    if (!ring) return;
    var rw = ring.width, rh = ring.height;
    g.save();
    // v3.2: 튜브 스프라이트는 기본이 왼쪽(부리 왼쪽)을 바라보는 그림이라, 오른쪽을 바라보면(facing > 0)
    // 튜브와 캐릭터를 통째로 좌우 반전해 헤엄치는 방향에 맞춰 줘요.
    if (facing > 0) { g.translate(px * 2, 0); g.scale(-1, 1); }
    var rdx = px - Math.floor(rw / 2), rdy = py - Math.floor(rh / 2) + 1;
    var split = Math.round(rh * 0.50);
    // 1) 튜브 뒤쪽(위쪽 절반)
    g.drawImage(ring, 0, 0, rw, split, rdx, rdy, rw, split);
    // 2) 튜브 안에 앉은 캐릭터 (합성 스프라이트의 상반신)
    var ch = composed('stand', prof);
    if (ch) {
      var showRows = 17; // 머리 + 몸통 (합성 캔버스 rows 0..16)
      var offX = (ringKind === 'duck' || ringKind === 'yellowduck') ? 4 : 0;
      var cdx = px - 10 + offX;
      var cdy = py - 13;
      g.drawImage(ch, 0, 0, COMP_W, showRows, cdx, cdy, COMP_W, showRows);
    }
    // 3) 튜브 앞쪽(아래쪽 절반)을 캐릭터 위에 덮기
    // v3.2 수정: 소스 영역은 (0, split) 부터 — v3.1 까지는 sx=split 으로 잘못 그려서 튜브 앞쪽 절반이 잘려 보였어요.
    g.drawImage(ring, 0, split, rw, rh - split, rdx, rdy + split, rw, rh - split);
    g.restore();
  }

  /* ─────────────── 풀장에 둥둥 떠 있는 빈 튜브 소품 ─────────────── */
  function drawTubeProp(g, x, y, kind, t, phase) {
    var px = Math.round(x + Math.sin(t * 0.55 + (phase || 0) * 1.7) * 2.0);
    var py = Math.round(y + Math.sin(t * 1.8 + (phase || 0)) * 1.2);
    var ringKind = ringKindOf(kind);
    var ring = baseCanvas(ringKind, { tube: kind });
    if (!ring) return;
    var rw = ring.width, rh = ring.height;
    // 물결 그림자
    waterRing(g, px, py + 7, 15, 5, 'rgba(30,110,150,.20)', null);
    waterRing(g, px, py + 7, 16, 6, null, 'rgba(220,246,255,.85)');
    var k = 0.5 + 0.5 * Math.sin(t * 2.1 + (phase || 0));
    g.fillStyle = 'rgba(235,250,255,' + (0.40 + 0.35 * k).toFixed(2) + ')';
    g.fillRect(px - 13, py + 7, 3, 1); g.fillRect(px + 10, py + 7, 3, 1);
    g.drawImage(ring, px - Math.floor(rw / 2), py - Math.floor(rh / 2) + 1);
  }

  /* ─────────────── HUD 미니 초상화 ─────────────── */
  function drawPortrait(g, x, y, w, h, prof) {
    var spr = composed('stand', prof || {});
    if (!spr) return;
    g.imageSmoothingEnabled = false;
    // 합성 캔버스 cols 3..16 (14px), rows 0..13 (머리+얼굴)
    g.drawImage(spr, 3, 0, 14, 14, x, y, w, h);
  }

  window.SwimSprites = {
    ready: function (fn) { if (pending <= 0) { try { fn(); } catch (e) {} } else listeners.push(fn); },
    drawStanding: drawStanding,
    drawSitting: drawSitting,
    drawSittingSide: drawSittingSide,
    drawSwimming: drawSwimming,
    drawFloating: drawFloating,
    drawTubeProp: drawTubeProp,
    drawPortrait: drawPortrait,
    spriteFor: function (kind, prof) {
      if (kind === 'swim' || kind === 'duck' || kind === 'yellowduck' || kind === 'donut') return baseCanvas(kind, prof);
      return composed(kind, prof);
    },
    composed: composed,
    baseCanvas: baseCanvas,
    HAIR_STYLES: HAIR_STYLES
  };
})();
