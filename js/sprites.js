/* ═══════════════════════════════════════════════════════════════════
   js/sprites.js — 고밀도 도트 스프라이트 (외곽선 #4B2E21 치비 캐릭터)
   ──────────────────────────────────────────────────────────────────
   · assets/img/ 의 스프라이트 PNG(논리 픽셀 크기 그대로 저장)를 불러와
     수모·수영복·피부·수경 색을 픽셀 단위 팔레트 스왑(HSL)으로 다시 칠해요.
   · world.js 의 drawStanding / drawSwimming / drawFloating 이 이 모듈을 불러요.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var BASE = 'assets/img/';
  var DEF_LOOK = { skin: '#FCE0C4', cap: '#E2635C', suit: '#45A9D3', goggles: '#5BB8E8' };
  var FLAMINGO = '#FF5CA8';

  // w,h = 논리 픽셀 크기 (1px = 월드 1px)
  var DEFS = {
    stand: { src: BASE + 'spr-stand.png', w: 14, h: 26, recolor: true },
    side:  { src: BASE + 'spr-side.png',  w: 14, h: 26, recolor: true },
    swim:  { src: BASE + 'spr-swim.png',  w: 32, h: 15, recolor: true },
    duck:  { src: BASE + 'tube-duck.png', w: 30, h: 25, recolor: false },
    donut: { src: BASE + 'tube-donut.png', w: 26, h: 20, recolor: false },
    drink: { src: BASE + 'icon-drink.png', w: 48, h: 48, recolor: false }
  };
  var keys = Object.keys(DEFS);
  var pending = keys.length;
  var listeners = [];

  keys.forEach(function (k) {
    var d = DEFS[k];
    var img = new Image();
    img.onload = function () { d.img = img; pending--; if (pending <= 0) { var ls = listeners.slice(); listeners = []; ls.forEach(function (fn) { try { fn(); } catch (e) {} }); } };
    img.onerror = function () { pending--; };
    img.src = d.src;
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

  /* ─────────────── 팔레트 스왑 ─────────────── */
  var cache = {};
  function recolorCanvas(g, d, prof, kind) {
    var id = g.getImageData(0, 0, d.w, d.h), px = id.data;
    var cap = hex2hsl(prof.cap || DEF_LOOK.cap), suit = hex2hsl(prof.suit || DEF_LOOK.suit);
    var skin = hex2hsl(prof.skin || DEF_LOOK.skin), gog = hex2hsl(prof.goggles || DEF_LOOK.goggles);
    var gogOn = prof.gogglesOn !== false;
    var twoPiece = prof.suitType === 'twopiece' && (kind === 'stand' || kind === 'side');
    var bandFrom = Math.round(d.h * 0.655), bandTo = Math.round(d.h * 0.735); // 허리 라인 (투피스용)
    for (var y = 0; y < d.h; y++) {
      for (var x = 0; x < d.w; x++) {
        var i = (y * d.w + x) * 4;
        if (px[i + 3] < 128) continue;
        var hsl = rgb2hsl(px[i], px[i + 1], px[i + 2]);
        var h = hsl[0], s = hsl[1], l = hsl[2];
        if (l < 0.30) continue; // 외곽선·눈동자·수경 렌즈는 그대로
        var tgt = null, baseL = 0.52;
        if (s >= 0.30 && h >= 168 && h <= 200) { tgt = gogOn ? gog : cap; baseL = 0.52; }
        else if (s >= 0.30 && h > 200 && h <= 255) { tgt = cap; baseL = 0.52; }
        else if (s >= 0.40 && (h >= 338 || h <= 18)) {
          if (twoPiece && y >= bandFrom && y < bandTo) { tgt = skin; baseL = 0.80; }
          else { tgt = suit; baseL = 0.52; }
        }
        else if (s >= 0.10 && h > 18 && h < 55 && l > 0.45) { tgt = skin; baseL = 0.80; }
        if (!tgt) continue;
        var nl = Math.max(0.06, Math.min(0.97, tgt[2] * (l / baseL)));
        var rgb = hsl2rgb(tgt[0], tgt[1], nl);
        px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2];
      }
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

  function spriteFor(kind, prof) {
    prof = prof || {};
    var d = DEFS[kind];
    if (!d || !d.img) return null;
    var key = [kind, prof.cap || '', prof.suit || '', prof.skin || '', prof.goggles || '',
      prof.gogglesOn === false ? 0 : 1, prof.suitType || 'onepiece', kind === 'duck' ? (prof.tube || '') : ''].join('|');
    if (cache[key]) return cache[key];
    var cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
    var g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(d.img, 0, 0, d.w, d.h);
    if (d.recolor) recolorCanvas(g, d, prof, kind);
    else if (kind === 'duck' && prof.tube === 'flamingo') recolorPink(g, d, FLAMINGO);
    cache[key] = cv;
    return cv;
  }

  /* ─────────────── 작은 그리기 도우미 ─────────────── */
  function waterRing(g, cx, cy, rx, ry, fill, stroke) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }
  function drawTowel(g, px, dy, h) {
    var tw = 12, ty = dy + Math.round(h * 0.49), th = Math.round(h * 0.42);
    g.fillStyle = '#F7EAD0'; g.fillRect(px - tw / 2, ty - 1, tw, th + 2);
    g.fillStyle = '#FFFFFF'; g.fillRect(px - tw / 2 + 1, ty, tw - 2, th);
    g.fillStyle = '#66C9A8'; g.fillRect(px - tw / 2 + 1, ty + 2, tw - 2, 1); g.fillRect(px - tw / 2 + 1, ty + th - 3, tw - 2, 1);
    g.fillStyle = '#E7D2AB'; g.fillRect(px - tw / 2 + 1, ty + th - 1, tw - 2, 1);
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
    var spr = spriteFor(kind, prof);
    if (!spr && kind === 'side') spr = spriteFor('stand', prof);
    if (!spr) return;
    var w = spr.width, h = spr.height;
    var stepB = moving ? (Math.sin((phase || 0) * 10) > 0 ? -1 : 0) : 0;
    var dx = px - Math.floor(w / 2);
    var dy = py - h + 2 + stepB;
    var flip = (kind === 'side' && dir < 0);
    if (flip) {
      g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(spr, 0, 0); g.restore();
    } else {
      g.drawImage(spr, dx, dy);
    }
    if (towel) drawTowel(g, px, dy, h);
    if (prof && prof.drinkOn) drawCan(g, px + (flip ? -9 : 5), dy + Math.round(h * 0.56));
  }

  /* ─────────────── 수영 (옆모습) ─────────────── */
  function drawSwimming(g, x, y, prof, t, phase, facing) {
    var px = Math.round(x), py = Math.round(y);
    var bobY = Math.round(Math.sin(t * 2 + (phase || 0)) * 0.8);
    waterRing(g, px, py + 4, 15, 5, 'rgba(30,110,150,.20)', null);
    waterRing(g, px, py + 4, 16, 6, null, 'rgba(220,246,255,.85)');
    var spr = spriteFor('swim', prof);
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
  function drawFloating(g, x, y, prof, t, bobPhase) {
    var py = Math.round(y + Math.sin(t * 2.2 + (bobPhase || 0)) * 0.9);
    var px = Math.round(x);
    var tube = (prof && prof.tube && prof.tube !== 'none') ? prof.tube : 'duck';
    var ringKind = (tube === 'donut') ? 'donut' : 'duck';
    waterRing(g, px, py + 6, 16, 6, 'rgba(30,110,150,.20)', null);
    waterRing(g, px, py + 6, 17, 7, null, 'rgba(220,246,255,.85)');

    var ring = spriteFor(ringKind, prof);
    if (!ring) return;
    var rw = ring.width, rh = ring.height;
    var rdx = px - Math.floor(rw / 2), rdy = py - Math.floor(rh / 2) + 1;
    var split = Math.round(rh * (ringKind === 'duck' ? 0.50 : 0.50));
    // 1) 튜브 뒤쪽(위쪽 절반)
    g.drawImage(ring, 0, 0, rw, split, rdx, rdy, rw, split);
    // 2) 튜브 안에 앉은 캐릭터 (서 있는 스프라이트의 상반신)
    var ch = spriteFor('stand', prof);
    if (ch) {
      var showRows = Math.round(ch.height * 0.62); // 머리 + 몸통
      var offX = ringKind === 'duck' ? 4 : 0;
      var cdx = px - Math.floor(ch.width / 2) + offX;
      var cdy = py - showRows + 3;
      g.drawImage(ch, 0, 0, ch.width, showRows, cdx, cdy, ch.width, showRows);
    }
    // 3) 튜브 앞쪽(아래쪽 절반)을 캐릭터 위에 덮기
    g.drawImage(ring, 0, split, rw, rh - split, rdx, rdy + split, rw, rh - split);
  }

  window.SwimSprites = {
    ready: function (fn) { if (pending <= 0) { try { fn(); } catch (e) {} } else listeners.push(fn); },
    drawStanding: drawStanding,
    drawSwimming: drawSwimming,
    drawFloating: drawFloating,
    spriteFor: spriteFor
  };
})();
