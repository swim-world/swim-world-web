/* ═══════════════════════════════════════════════════════════════════
   js/world.js — 아기자기 도트 픽셀 수영장 오픈월드 (Canvas 2D)
   ──────────────────────────────────────────────────────────────────
   · 외부 이미지 없이 320×200 논리 픽셀 캔버스에 직접 그립니다.
   · 클릭/탭 이동, WASD/방향키, 모바일 방향키(D-pad), 수영/튜브/수건 상태,
     말풍선 채팅·이모트, 데모 NPC 6명이 들어 있어요.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var W = 320, H = 180;                             // 16:9 — 배경맵(assets/img/pool-bg.png)과 1:1
  var POOL = { x: 80, y: 58, w: 214, h: 97 };       // 물 영역 (x 80..294, y 58..155)
  var SURROUND = { x: 74, y: 52, w: 226, h: 109 };  // 테라코타 타일 둘레 (y 52..161)
  var ROPE_Y = [81, 99, 117, 135];                  // 레인 로프 4줄 → 5레인
  var LANE_CY = [70, 90, 108, 126, 145];
  var INK = '#4B2E21';

  var BASE_PROF = {
    nickname: '수영러', skin: '#FCE0C4', cap: '#E2635C', suit: '#45A9D3', suitType: 'onepiece',
    goggles: '#5BB8E8', gogglesOn: true, tube: 'duck', tubeOn: false, towelOn: false, drinkOn: false
  };

  /* ─────────────── 작은 도트 유틸 ─────────────── */
  function shade(hex, f) {
    var r, g, b;
    if (typeof hex === 'string' && hex.charAt(0) === '#' && hex.length === 7) {
      r = parseInt(hex.slice(1, 3), 16); g = parseInt(hex.slice(3, 5), 16); b = parseInt(hex.slice(5, 7), 16);
    } else { r = 200; g = 200; b = 200; }
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    else { var k = 1 + f; r *= k; g *= k; b *= k; }
    return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  }
  function pxCircle(g, cx, cy, r, col) {
    g.fillStyle = col;
    r = Math.round(r);
    for (var dy = -r; dy <= r; dy++) {
      var half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
      g.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
    }
  }
  function ellipseFill(g, cx, cy, rx, ry, col) {
    g.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) {
      var half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      g.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
    }
  }
  function ellipseOutline(g, cx, cy, rx, ry, col) {
    g.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) {
      var half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      g.fillRect(cx - half, cy + dy, 1, 1);
      g.fillRect(cx + half, cy + dy, 1, 1);
    }
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ═══════════════════════════════════════════════════════════════════
     정적 배경 (한 번만 그려서 캐시)
     ═══════════════════════════════════════════════════════════════════ */
  function paintBackground(g) {
    // 1) 우드 데크
    g.fillStyle = '#C78D56'; g.fillRect(0, 0, W, H);
    for (var y = 0; y < H; y += 5) {
      g.fillStyle = '#B87A45'; g.fillRect(0, y, W, 1);
      g.fillStyle = '#D39A63'; g.fillRect(0, y + 1, W, 1);
      var off = (((y / 5) | 0) % 2) ? 0 : 12;
      for (var x = off; x < W; x += 24) { g.fillStyle = '#B87A45'; g.fillRect(x, y + 1, 1, 4); }
    }

    // 2) 건물 (상단 왼쪽)
    paintBuilding(g);

    // 3) 상단 울타리 수풀
    g.fillStyle = '#3F7E45'; g.fillRect(142, 0, 128, 4);
    for (var hx = 146; hx < 270; hx += 8) pxCircle(g, hx, 3, 3, ((hx / 8) | 0) % 2 ? '#5FA65B' : '#4F924F');
    g.fillStyle = '#9FD98B';
    for (var hx2 = 152; hx2 < 268; hx2 += 16) g.fillRect(hx2, 1, 2, 1);

    // 4) 수영장 둘레 (테라코타 타일)
    tileRect(g, SURROUND.x, SURROUND.y, SURROUND.w, SURROUND.h, '#D87E5E', '#C4694C', 6);
    g.fillStyle = '#8E4A34';
    g.fillRect(SURROUND.x - 1, SURROUND.y - 1, SURROUND.w + 2, 1);
    g.fillRect(SURROUND.x - 1, SURROUND.y + SURROUND.h, SURROUND.w + 2, 1);
    g.fillRect(SURROUND.x - 1, SURROUND.y - 1, 1, SURROUND.h + 2);
    g.fillRect(SURROUND.x + SURROUND.w, SURROUND.y - 1, 1, SURROUND.h + 2);
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(SURROUND.x, SURROUND.y, SURROUND.w, 1);

    // 5) 크림빛 수영장 테두리
    g.fillStyle = '#F4E7CF'; g.fillRect(POOL.x - 4, POOL.y - 4, POOL.w + 8, POOL.h + 8);
    g.fillStyle = '#FFFFFF'; g.fillRect(POOL.x - 4, POOL.y - 4, POOL.w + 8, 1);
    g.fillStyle = '#D8C5A2'; g.fillRect(POOL.x - 4, POOL.y + POOL.h + 3, POOL.w + 8, 1);
    g.fillRect(POOL.x + POOL.w + 3, POOL.y - 4, 1, POOL.h + 8);

    // 6) 물 (정적 부분)
    paintWaterStatic(g);

    // 7) 레인 로프 & 사다리
    paintRopes(g);
    paintLadders(g);

    // 8) 가구·소품
    paintFurniture(g);
  }

  function tileRect(g, x, y, w, h, base, line, step) {
    g.fillStyle = base; g.fillRect(x, y, w, h);
    g.fillStyle = line;
    for (var yy = y + step; yy < y + h; yy += step) g.fillRect(x, yy, w, 1);
    for (var xx = x + step; xx < x + w; xx += step) g.fillRect(xx, y, 1, h);
    g.fillStyle = 'rgba(255,255,255,.07)';
    var row = 0;
    for (var ty = y; ty < y + h; ty += step, row++) {
      for (var tx = x + (row % 2 ? step : 0); tx < x + w; tx += step * 2) {
        g.fillRect(tx + 1, ty + 1, Math.min(step - 1, x + w - tx - 1), Math.min(step - 1, y + h - ty - 1));
      }
    }
  }

  function paintWaterStatic(g) {
    g.fillStyle = '#45A9D3'; g.fillRect(POOL.x, POOL.y, POOL.w, POOL.h);
    // 8px 타일 체크
    for (var ty = POOL.y; ty < POOL.y + POOL.h; ty += 8) {
      for (var tx = POOL.x; tx < POOL.x + POOL.w; tx += 8) {
        var k = (((tx - POOL.x) / 8) + ((ty - POOL.y) / 8)) % 2;
        g.fillStyle = k ? '#47A9D2' : '#4DB1DA';
        g.fillRect(tx, ty, Math.min(8, POOL.x + POOL.w - tx), Math.min(8, POOL.y + POOL.h - ty));
      }
    }
    // 타일 줄눈
    g.fillStyle = 'rgba(31,116,153,.28)';
    for (var yy = POOL.y; yy <= POOL.y + POOL.h; yy += 8) g.fillRect(POOL.x, yy, POOL.w, 1);
    for (var xx = POOL.x; xx <= POOL.x + POOL.w; xx += 8) g.fillRect(xx, POOL.y, 1, POOL.h);
    // 안쪽 어두운 림
    g.fillStyle = '#2F86AE';
    g.fillRect(POOL.x, POOL.y, POOL.w, 2); g.fillRect(POOL.x, POOL.y + POOL.h - 2, POOL.w, 2);
    g.fillRect(POOL.x, POOL.y, 2, POOL.h); g.fillRect(POOL.x + POOL.w - 2, POOL.y, 2, POOL.h);
    // 깊이감 밝은 띠
    g.fillStyle = 'rgba(150,225,250,.28)'; g.fillRect(POOL.x + 2, POOL.y + 2, POOL.w - 4, 3);
    g.fillStyle = 'rgba(20,90,130,.16)'; g.fillRect(POOL.x + 2, POOL.y + POOL.h - 7, POOL.w - 4, 5);
    // 레인 가운데 타일 표시 (연한 파란 점선)
    g.fillStyle = 'rgba(190,240,255,.22)';
    for (var li = 0; li < 4; li++) {
      var cy = LANE_CY[li];
      g.fillRect(POOL.x + 8, cy + 10, 6, 1); g.fillRect(POOL.x + POOL.w - 14, cy + 10, 6, 1);
    }
  }

  function paintRopes(g) {
    var cols = ['#E2635C', '#F7EAD0', '#4D7FD0', '#F7EAD0'];
    for (var r = 0; r < ROPE_Y.length; r++) {
      var ry = ROPE_Y[r];
      g.fillStyle = 'rgba(25,95,130,.32)'; g.fillRect(68, ry + 2, 184, 1);
      var i = 0;
      for (var x = 70; x <= 250; x += 4, i++) {
        g.fillStyle = cols[i % 4]; g.fillRect(x, ry, 3, 2);
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x, ry, 1, 1);
      }
      // 양 끝 로프 고정대
      g.fillStyle = '#8E4A34'; g.fillRect(64, ry - 2, 5, 6); g.fillRect(251, ry - 2, 5, 6);
      g.fillStyle = '#F4E7CF'; g.fillRect(65, ry - 1, 3, 4); g.fillRect(252, ry - 1, 3, 4);
    }
  }

  function ladder(g, lx, ly) {
    g.fillStyle = 'rgba(20,70,100,.35)'; g.fillRect(lx + 2, ly + 2, 10, 13);
    var rails = [lx, lx + 8];
    for (var i = 0; i < rails.length; i++) {
      var rx = rails[i];
      g.fillStyle = INK; g.fillRect(rx - 1, ly, 3, 14);
      g.fillStyle = '#D9E3E8'; g.fillRect(rx, ly + 1, 1, 12);
    }
    for (var j = 0; j < 3; j++) {
      g.fillStyle = '#F2F7F9'; g.fillRect(lx, ly + 3 + j * 4, 9, 2);
      g.fillStyle = '#A9BAC3'; g.fillRect(lx, ly + 4 + j * 4, 9, 1);
    }
  }
  function paintLadders(g) {
    ladder(g, 57, 57); ladder(g, 57, 147);
    ladder(g, 253, 57); ladder(g, 253, 147);
  }

  function paintBuilding(g) {
    // 벽
    g.fillStyle = '#F1DFC0'; g.fillRect(0, 0, 118, 30);
    g.fillStyle = '#E3CDA8';
    for (var y = 6; y < 30; y += 6) g.fillRect(0, y, 118, 1);
    var row = 0;
    for (var y2 = 6; y2 < 30; y2 += 6, row++) {
      for (var x = (row % 2 ? 0 : 8); x < 118; x += 16) g.fillRect(x, y2, 1, 6);
    }
    // 지붕 빔
    g.fillStyle = '#5A3921'; g.fillRect(0, 3, 118, 1);
    g.fillStyle = '#7C5028'; g.fillRect(0, 1, 118, 2);
    g.fillStyle = '#D0A36C'; g.fillRect(0, 0, 118, 1);
    // 걸레받이
    g.fillStyle = '#C9AE86'; g.fillRect(0, 28, 118, 2);
    g.fillStyle = '#5A3921'; g.fillRect(0, 30, 118, 1);

    // 창문 2개 + 창문 아래 화단
    drawWindow(g, 9, 8, 16, 11);
    drawWindow(g, 33, 8, 16, 11);
    drawPlantBox(g, 9, 21, 16, ['#E2635C', '#F4C95D', '#F29BB5']);
    drawPlantBox(g, 33, 21, 16, ['#F4C95D', '#FBF3DF', '#E2635C']);

    // 작은 표지판 2개
    drawSign(g, 55, 9, '#45A9D3', '#FBF3DF');
    drawSign(g, 55, 16, '#D87E5E', '#FBF3DF');

    // 청록색 여닫이 문
    g.fillStyle = INK; g.fillRect(64, 7, 25, 24);
    g.fillStyle = '#3E7B7A'; g.fillRect(65, 8, 23, 22);
    g.fillStyle = '#5FA9A6'; g.fillRect(67, 10, 9, 20); g.fillRect(78, 10, 9, 20);
    g.fillStyle = '#8FD0CD'; g.fillRect(67, 10, 9, 2); g.fillRect(78, 10, 9, 2);
    g.fillStyle = '#3E7B7A'; g.fillRect(76, 10, 2, 20);
    g.fillStyle = '#F4C95D'; g.fillRect(73, 20, 2, 2); g.fillRect(79, 20, 2, 2);

    // 나무 문
    g.fillStyle = INK; g.fillRect(90, 7, 23, 24);
    g.fillStyle = '#9B6A3C'; g.fillRect(92, 9, 19, 21);
    g.fillStyle = '#7C5028';
    for (var i = 0; i < 4; i++) g.fillRect(92, 13 + i * 4, 19, 1);
    g.fillStyle = '#F4C95D'; g.fillRect(108, 19, 2, 2);
  }
  function drawWindow(g, x, y, w, h) {
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = '#8FD3E8'; g.fillRect(x, y, w, h);
    g.fillStyle = '#C9F0FA'; g.fillRect(x + 1, y + 1, 5, 3);
    g.fillStyle = INK; g.fillRect(x + (w >> 1), y, 1, h); g.fillRect(x, y + (h >> 1), w, 1);
    g.fillStyle = '#F4E7CF'; g.fillRect(x - 2, y + h + 1, w + 4, 2);
    g.fillStyle = '#C9AE86'; g.fillRect(x - 2, y + h + 3, w + 4, 1);
  }
  function drawPlantBox(g, x, y, w, cols) {
    for (var i = 0; i < w; i += 4) {
      pxCircle(g, x + 2 + i, y - 2, 3, '#5FA65B');
      g.fillStyle = cols[((i / 4) | 0) % cols.length]; g.fillRect(x + 1 + i, y - 4, 2, 2);
    }
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, w + 2, 6);
    g.fillStyle = '#B85C38'; g.fillRect(x, y, w, 4);
    g.fillStyle = '#E08B62'; g.fillRect(x, y, w, 1);
  }
  function drawSign(g, x, y, bg, fg) {
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, 8, 8);
    g.fillStyle = bg; g.fillRect(x, y, 6, 6);
    g.fillStyle = fg; g.fillRect(x + 2, y + 1, 2, 1); g.fillRect(x + 2, y + 3, 2, 2);
  }

  /* ─────────────── 가구 소품 ─────────────── */
  function drawParasol(g, cx, cy, r, c1, c2) {
    var R = r + 1;
    for (var dy = -R; dy <= R; dy++) {
      for (var dx = -R; dx <= R; dx++) {
        var d2 = dx * dx + dy * dy;
        if (d2 > R * R) continue;
        if (d2 > r * r) { g.fillStyle = INK; g.fillRect(cx + dx, cy + dy, 1, 1); continue; }
        var ang = Math.atan2(dy, dx);
        var seg = Math.floor((ang + Math.PI) / (Math.PI / 4));
        var col = (seg % 2 === 0) ? c1 : c2;
        if (dx + dy > r * 0.95) col = shade(col, -0.14);
        else if (dx + dy < -r * 0.95) col = shade(col, 0.16);
        g.fillStyle = col; g.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
    g.fillStyle = 'rgba(90,57,33,.9)'; g.fillRect(cx - 1, cy - 1, 3, 3);
    g.fillStyle = shade(c1, 0.45); g.fillRect(cx, cy, 1, 1);
  }

  function drawSunbed(g, x, y, w, h, towel) {
    g.fillStyle = 'rgba(90,57,33,.25)'; g.fillRect(x + 1, y + h, w, 2);
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = '#B9834E'; g.fillRect(x, y, w, h);
    g.fillStyle = '#D9B37A'; g.fillRect(x + 1, y + 1, w - 2, 1);
    if (towel) {
      g.fillStyle = towel; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 2, y + 2, w - 4, 1);
      g.fillStyle = 'rgba(90,57,33,.2)'; g.fillRect(x + 2, y + h - 3, w - 4, 1);
    }
    g.fillStyle = 'rgba(90,57,33,.45)'; g.fillRect(x + 2, y + 4, w - 4, 1);
  }

  function drawPalm(g, cx, cy, r) {
    ellipseFill(g, cx + 1, cy + 2, r - 1, Math.round(r * 0.55), 'rgba(90,57,33,.18)');
    for (var i = 0; i < 7; i++) {
      var a = (i / 7) * Math.PI * 2 + 0.35;
      for (var k = 3; k <= r; k++) {
        var lx = Math.round(cx + Math.cos(a) * k), ly = Math.round(cy + Math.sin(a) * k * 0.85);
        pxCircle(g, lx, ly, k > r - 3 ? 1 : 2, (i % 2) ? '#4F924F' : '#69B45F');
      }
    }
    pxCircle(g, cx, cy, 3, '#8B5A2B');
    pxCircle(g, cx, cy, 2, '#A9713F');
    g.fillStyle = '#F4C95D';
    g.fillRect(cx - 2, cy + 1, 2, 1); g.fillRect(cx + 1, cy, 2, 1);
  }

  function drawPot(g, cx, baseY, s) {
    var pw = 10 * s, ph = 6 * s, lr = 5.5 * s;
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(cx - pw / 2, baseY - 1, pw + 2, 2);
    pxCircle(g, cx, baseY - ph - lr + 3, Math.round(lr) + 1, '#3F7E45');
    pxCircle(g, cx - Math.round(lr), baseY - ph - lr + 5, Math.round(lr * 0.8), '#4F924F');
    pxCircle(g, cx + Math.round(lr), baseY - ph - lr + 5, Math.round(lr * 0.8), '#4F924F');
    pxCircle(g, cx - 1, baseY - ph - lr + 2, Math.round(lr * 0.85), '#5FA65B');
    pxCircle(g, cx - 2, baseY - ph - lr + 1, Math.round(lr * 0.5), '#8FD07E');
    g.fillStyle = INK; g.fillRect(cx - pw / 2 - 1, baseY - ph - 1, pw + 2, ph + 2);
    g.fillStyle = '#B85C38'; g.fillRect(cx - pw / 2 + 1, baseY - ph + 1, pw - 2, ph - 1);
    g.fillStyle = '#E08B62'; g.fillRect(cx - pw / 2, baseY - ph, pw, 2);
    g.fillStyle = '#8E4A2E'; g.fillRect(cx - pw / 2 + 2, baseY - ph + 3, pw - 4, 1);
    g.fillStyle = '#F29BB5'; g.fillRect(cx - 3, baseY - ph - lr + 1, 2, 2);
    g.fillStyle = '#F4C95D'; g.fillRect(cx + 3, baseY - ph - lr + 3, 2, 2);
  }

  function drawTowelRack(g, x, y) {
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(x + 1, y + 15, 20, 2);
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, 22, 16);
    g.fillStyle = '#9B6A3C'; g.fillRect(x, y, 20, 14);
    g.fillStyle = '#7C5028'; g.fillRect(x, y + 4, 20, 1); g.fillRect(x, y + 9, 20, 1);
    var cols = ['#E2635C', '#F4C95D', '#5BB8E8'];
    for (var i = 0; i < 3; i++) {
      g.fillStyle = cols[i]; g.fillRect(x + 2 + i * 6, y + 1, 5, 12);
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 2 + i * 6, y + 1, 5, 1);
      g.fillStyle = 'rgba(90,57,33,.25)'; g.fillRect(x + 6 + i * 6, y + 2, 1, 11);
    }
  }

  function drawDrinkCart(g, x, y) {
    var w = 32;
    g.fillStyle = 'rgba(90,57,33,.25)'; g.fillRect(x + 1, y + 29, w + 2, 2);
    for (var i = 0; i < w; i += 4) {
      g.fillStyle = ((i / 4) % 2) ? '#FBF3DF' : '#E2635C';
      g.fillRect(x + i, y, Math.min(4, w - i), 5);
    }
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, w + 2, 1); g.fillRect(x - 1, y + 5, w + 2, 2);
    g.fillRect(x - 1, y, 1, 6); g.fillRect(x + w, y, 1, 6);
    for (var j = 0; j < w; j += 4) {
      g.fillStyle = ((j / 4) % 2) ? '#FBF3DF' : '#E2635C';
      g.fillRect(x + j + 1, y + 5, 2, 2);
    }
    g.fillStyle = '#C9A06A'; g.fillRect(x, y + 7, w, 2);
    var bcols = ['#E2635C', '#F4C95D', '#5BB8E8', '#66C9A8', '#F29BB5', '#F4C95D'];
    for (var b = 0; b < 6; b++) {
      g.fillStyle = bcols[b]; g.fillRect(x + 3 + b * 5, y + 8, 2, 4);
      g.fillStyle = '#FFFFFF'; g.fillRect(x + 3 + b * 5, y + 7, 2, 1);
    }
    g.fillStyle = INK; g.fillRect(x - 1, y + 12, w + 2, 13);
    g.fillStyle = '#F4E7CF'; g.fillRect(x, y + 13, w, 11);
    g.fillStyle = '#D8C5A2'; g.fillRect(x, y + 13, w, 1); g.fillRect(x, y + 22, w, 2);
    g.fillStyle = '#E2635C'; g.fillRect(x + 3, y + 16, 10, 3);
    g.fillStyle = '#FFFFFF'; g.fillRect(x + 5, y + 17, 6, 1);
    g.fillStyle = '#5BB8E8'; g.fillRect(x + 19, y + 16, 9, 6);
    g.fillStyle = '#C9F0FA'; g.fillRect(x + 20, y + 17, 3, 2);
    g.fillStyle = INK; g.fillRect(x + 2, y + 24, 6, 6); g.fillRect(x + w - 8, y + 24, 6, 6);
    g.fillStyle = '#C9A06A'; g.fillRect(x + 4, y + 26, 2, 2); g.fillRect(x + w - 6, y + 26, 2, 2);
  }

  function drawShower(g, x, yb) {
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(x - 6, yb - 1, 13, 3);
    g.fillStyle = '#F4E7CF'; g.fillRect(x - 5, yb - 2, 11, 2);
    g.fillStyle = INK; g.fillRect(x - 2, yb - 22, 4, 21);
    g.fillStyle = '#C9D4DA'; g.fillRect(x - 1, yb - 21, 2, 19);
    g.fillStyle = '#8FA3AD'; g.fillRect(x, yb - 21, 1, 19);
    g.fillStyle = INK; g.fillRect(x - 1, yb - 25, 8, 4);
    g.fillStyle = '#C9D4DA'; g.fillRect(x, yb - 24, 6, 2);
    g.fillStyle = '#8FA3AD'; g.fillRect(x, yb - 22, 6, 1);
    g.fillStyle = '#BDEBFA';
    g.fillRect(x + 1, yb - 19, 1, 3); g.fillRect(x + 4, yb - 18, 1, 3);
    g.fillRect(x + 2, yb - 14, 1, 2); g.fillRect(x + 5, yb - 15, 1, 2);
    g.fillStyle = '#8FD9F2'; g.fillRect(x + 3, yb - 10, 1, 2);
  }

  function drawLifeguardChair(g, x, y) {
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(x + 1, y + 27, 22, 2);
    g.fillStyle = INK; g.fillRect(x + 1, y + 12, 4, 15); g.fillRect(x + 17, y + 12, 4, 15);
    g.fillStyle = '#C9A06A'; g.fillRect(x + 2, y + 13, 2, 13); g.fillRect(x + 18, y + 13, 2, 13);
    g.fillStyle = INK; g.fillRect(x + 4, y + 19, 14, 3);
    g.fillStyle = '#9B6A3C'; g.fillRect(x + 4, y + 20, 14, 1);
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, 24, 14);
    g.fillStyle = '#F4E7CF'; g.fillRect(x, y, 22, 12);
    g.fillStyle = '#E2635C'; g.fillRect(x + 2, y + 2, 18, 3);
    g.fillStyle = '#F4C95D'; g.fillRect(x + 2, y + 2, 18, 1);
    g.fillStyle = '#D8C5A2'; g.fillRect(x, y + 9, 22, 1); g.fillRect(x, y + 11, 22, 1);
    // 작은 튜브 장식
    pxCircle(g, x + 11, y + 15, 3, '#FBF3DF');
    pxCircle(g, x + 11, y + 15, 1, '#E2635C');
  }

  function drawRingAt(g, cx, cy, rx, ry, col) {
    for (var dy = -ry; dy <= ry; dy++) {
      for (var dx = -rx; dx <= rx; dx++) {
        var o = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        var ix = rx * 0.5, iy = ry * 0.5;
        var inn = (dx * dx) / (ix * ix) + (dy * dy) / (iy * iy);
        if (o <= 1 && inn > 1) {
          g.fillStyle = o > 0.8 ? shade(col, -0.2) : (dy < -1 ? shade(col, 0.25) : col);
          g.fillRect(cx + dx, cy + dy, 1, 1);
        }
      }
    }
  }
  function drawTubeStack(g, x, y) {
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(x, y + 11, 23, 3);
    drawRingAt(g, x + 7, y + 7, 7, 4, '#F29BB5');
    drawRingAt(g, x + 15, y + 7, 7, 4, '#66C9A8');
    drawRingAt(g, x + 11, y + 4, 7, 4, '#F4C95D');
  }
  function drawBasket(g, x, y) {
    g.fillStyle = 'rgba(90,57,33,.22)'; g.fillRect(x + 1, y + 13, 18, 2);
    g.fillStyle = INK; g.fillRect(x - 1, y - 1, 20, 14);
    g.fillStyle = '#B9834E'; g.fillRect(x, y, 18, 12);
    g.fillStyle = '#8B5A2B';
    for (var i = 0; i < 3; i++) g.fillRect(x, y + 2 + i * 3, 18, 1);
    g.fillStyle = '#F4E7CF'; g.fillRect(x + 2, y + 1, 4, 3);
    g.fillStyle = '#E2635C'; g.fillRect(x + 8, y + 1, 4, 3);
    g.fillStyle = '#5BB8E8'; g.fillRect(x + 13, y + 1, 3, 3);
    g.fillStyle = '#D9A26A'; g.fillRect(x, y, 18, 1);
  }
  function drawBushStrip(g, x, y, w, h) {
    g.fillStyle = '#3F7E45'; g.fillRect(x, y, w, h);
    for (var i = 0; i < w; i += 7) {
      pxCircle(g, x + i + 4, y + 1, 5, ((i / 7) | 0) % 2 ? '#5FA65B' : '#4F924F');
      pxCircle(g, x + i + 3, y, 3, '#7BC46A');
    }
    g.fillStyle = '#B3E39B';
    for (var j = 6; j < w; j += 13) { g.fillRect(x + j, y + 1, 1, 1); g.fillRect(x + j + 2, y + 3, 1, 1); }
  }

  function paintFurniture(g) {
    // ── 상단 데크 ──
    drawParasol(g, 168, 13, 14, '#F4C95D', '#FBF3DF');
    drawSunbed(g, 152, 27, 15, 10, '#F4C95D');
    drawSunbed(g, 168, 27, 15, 10, '#F29BB5');
    drawParasol(g, 214, 13, 14, '#5FA9A6', '#FBF3DF');
    drawSunbed(g, 198, 27, 15, 10, '#5BB8E8');
    drawSunbed(g, 214, 27, 15, 10, '#F4C95D');
    drawPalm(g, 238, 13, 11);
    drawTowelRack(g, 248, 21);
    drawPot(g, 274, 32, 1);
    drawDrinkCart(g, 286, 13);

    // ── 왼쪽 데크 ──
    drawParasol(g, 19, 68, 15, '#E2635C', '#FBF3DF');
    drawSunbed(g, 2, 82, 15, 11, '#F4C95D');
    drawSunbed(g, 18, 82, 15, 11, '#5BB8E8');
    drawParasol(g, 19, 130, 15, '#5FA9A6', '#FBF3DF');
    drawSunbed(g, 2, 144, 15, 11, '#E2635C');
    drawSunbed(g, 18, 144, 15, 11, '#FBF3DF');
    drawPot(g, 47, 64, 1);
    drawPot(g, 46, 164, 1);
    drawPalm(g, 16, 180, 12);
    drawBushStrip(g, 0, 192, 34, 8);

    // ── 오른쪽 데크 ──
    drawPot(g, 275, 58, 1);
    drawShower(g, 273, 94);
    drawLifeguardChair(g, 294, 58);
    drawTowelRack(g, 288, 100);
    drawPot(g, 275, 126, 1);
    drawPalm(g, 300, 152, 12);
    drawTubeStack(g, 268, 181);
    drawBasket(g, 294, 178);
    drawBushStrip(g, 288, 193, 32, 7);
  }

  /* ═══════════════════════════════════════════════════════════════════
     캐릭터 그리기
     ═══════════════════════════════════════════════════════════════════ */
  // 캐릭터·튜브 그리기는 js/sprites.js (치비 도트 스프라이트 + 팔레트 스왑)에 맡겨요.
  function drawStanding(g, x, y, prof, dir, phase, moving, towel, bob) {
    if (window.SwimSprites) window.SwimSprites.drawStanding(g, x, (bob ? y + bob : y), prof, dir || 1, phase || 0, !!moving, !!towel);
  }

  function drawSwimming(g, x, y, prof, t, phase, facing) {
    if (window.SwimSprites) window.SwimSprites.drawSwimming(g, x, y, prof, t, phase || 0, facing || 1);
  }

  function drawFloating(g, x, y, prof, t, bobPhase, facing) {
    if (window.SwimSprites) window.SwimSprites.drawFloating(g, x, y, prof, t, bobPhase || 0, facing || 1);
  }

  function drawCharacter(g, ch, t) {
    if (ch.state === 'float') drawFloating(g, ch.x, ch.y, ch.prof, t, ch.bob != null ? ch.bob : (ch.phase || 0), ch.facing || 1);
    else if (ch.state === 'swim') drawSwimming(g, ch.x, ch.y, ch.prof, t, ch.phase || 0, ch.facing || 1);
    else drawStanding(g, ch.x, ch.y, ch.prof, ch.facing || 1, ch.phase || 0, !!ch.moving, !!(ch.prof && ch.prof.towelOn && ch.towel !== false), 0);
  }

  /* ═══════════════════════════════════════════════════════════════════
     NPC (데모 수영인)
     ═══════════════════════════════════════════════════════════════════ */
  function defaultNpcs() {
    return [
      { id: 'npc1', name: '몽글오리', kind: 'lane', lane: 0, x: 96, dir: 1, speed: 11, pause: 0,
        prof: { skin: '#FCE0C4', cap: '#66C9A8', suit: '#F4C95D', suitType: 'onepiece', goggles: '#5BB8E8', gogglesOn: true, tube: 'duck', tubeOn: true },
        lines: ['어푸어푸~ 물 온도 딱 좋아요!', '오리튜브 둥둥 기분 좋아 🦆', '같이 한 바퀴 돌아요!'] },
      { id: 'npc2', name: '접영요정', kind: 'lane', lane: 1, x: 196, dir: -1, speed: 15, pause: 0,
        prof: { skin: '#F3C9A3', cap: '#E2635C', suit: '#3B5B92', suitType: 'onepiece', goggles: '#F4C95D', gogglesOn: true, tube: 'none', tubeOn: false },
        lines: ['접영 25m 도전 중이에요! 🦋', '팔은 크게, 물은 살살!', '숨 참기 3초 성공!'] },
      { id: 'npc3', name: '물개선배', kind: 'lane', lane: 2, x: 110, dir: 1, speed: 14, pause: 0,
        prof: { skin: '#DFA57B', cap: '#3B5B92', suit: '#5FA9A6', suitType: 'rashguard', goggles: '#5BB8E8', gogglesOn: true, tube: 'none', tubeOn: false },
        lines: ['호흡은 옆으로 살짝! 🫧', '발차기는 힘 빼고 엉덩이로~', '오늘 500m 완주 각!'] },
      { id: 'npc4', name: '초보수달', kind: 'lane', lane: 4, x: 214, dir: -1, speed: 10, pause: 0,
        prof: { skin: '#FCE0C4', cap: '#F29BB5', suit: '#B79BE8', suitType: 'twopiece', goggles: '#F29BB5', gogglesOn: false, tube: 'donut', tubeOn: true },
        lines: ['저 오늘 첫 강습이에요 >.<', '도넛튜브 없으면 무서워요 ㅠㅠ', '물에 얼굴 담그기 성공!'] },
      { id: 'npc5', name: '지킴이쌤', kind: 'deck', x: 150, y: 50, facing: 1,
        prof: { skin: '#F3C9A3', cap: '#F4C95D', suit: '#E2635C', suitType: 'rashguard', goggles: '#5BB8E8', gogglesOn: false, tube: 'none', tubeOn: false },
        lines: ['미끄럼 조심하세요~ 🩴', '물 마시고 가세요! 💧', '질서 있는 자유수영 부탁해요!'] },
      { id: 'npc6', name: '딸기수모', kind: 'deck', x: 62, y: 148, facing: 1,
        prof: { skin: '#FCE0C4', cap: '#E2635C', suit: '#F29BB5', suitType: 'onepiece', goggles: '#F4C95D', gogglesOn: true, tube: 'none', tubeOn: false },
        lines: ['수경 김서림엔 물 한 방울! 🥽', '수건 챙겼어요? 🧺', '수모 색 예쁘죠? 딸기색!'] }
    ];
  }
  var REACT_EMOTE = {
    '👋': '안녕하세요! 👋', '❤️': '저도요! 💗', '🏊': '같이 헤엄쳐요!', '🎵': '♪ 신나는 노래네요', '💦': '물보라 최고! 💦'
  };
  var REACT_CHAT = ['ㅋㅋㅋ 맞아요!', '좋아요! 👍', '어푸어푸~', '그거 저도 궁금했어요!'];

  /* ═══════════════════════════════════════════════════════════════════
     월드 인스턴스 생성
     ═══════════════════════════════════════════════════════════════════ */
  function create(opts) {
    opts = opts || {};
    var canvas = opts.canvas;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var bubbleLayer = opts.bubbleLayer;
    var bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    var bgx = bgCanvas.getContext('2d');
    bgx.imageSmoothingEnabled = false;
    paintBackground(bgx); // 이미지 로드 전/실패 시 폴백
    // 초안 IMG_3149에서 정리한 도트 배경맵 (사람·UI 없음) — 로드되면 배경을 덮어써요
    var bgImg = new Image();
    bgImg.onload = function () {
      bgx.imageSmoothingEnabled = false;
      bgx.clearRect(0, 0, W, H);
      bgx.drawImage(bgImg, 0, 0, W, H);
    };
    bgImg.src = 'assets/img/pool-bg.png';

    var profile = Object.assign({}, BASE_PROF, opts.profile || {});
    var running = false, rafId = 0, lastT = 0, time = 0, started = false;
    var player = { x: 64, y: 100, facing: 1, moving: false, tx: null, ty: null, phase: 0, state: 'deck', splashed: false };
    var keys = { up: false, down: false, left: false, right: false };
    var dpad = { up: false, down: false, left: false, right: false };
    var npcs = defaultNpcs().map(function (n, i) {
      n.phase = i * 1.7;
      n.lineIdx = i % n.lines.length;
      n.nextSay = 1.0 + i * 1.15;
      n.bubbleUntil = 0;
      n.pauseUntil = 0;
      n.y = n.kind === 'lane' ? LANE_CY[n.lane] : n.y;
      n.facing = n.kind === 'lane' ? n.dir : (n.facing || 1);
      return n;
    });
    var remotes = new Map();
    var particles = [];
    var bubbles = new Map(); // key -> { el, until }
    var tags = new Map();    // key -> { el, lastX, lastY }
    var lastSent = 0, lastStateLabel = '';
    var wakeTimer = 0;

    // 물 반짝임·물결 데이터 (결정적 난수로 고정)
    var sparkles = [], dashes = [];
    (function () {
      var seed = 20261227;
      function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
      for (var i = 0; i < 28; i++) {
        sparkles.push({ x: POOL.x + 8 + Math.floor(rnd() * (POOL.w - 16)), y: POOL.y + 8 + Math.floor(rnd() * (POOL.h - 16)), ph: rnd() * 6.28 });
      }
      for (var j = 0; j < 12; j++) {
        dashes.push({ x: rnd() * POOL.w, y: POOL.y + 6 + Math.floor(rnd() * (POOL.h - 12)), len: 3 + Math.floor(rnd() * 5), sp: 2 + rnd() * 5 });
      }
    })();

    function isInWater(x, y) {
      return x > POOL.x + 2 && x < POOL.x + POOL.w - 2 && y > POOL.y + 2 && y < POOL.y + POOL.h - 2;
    }
    function isFloatProf(p) { return !!(p && p.tube && p.tube !== 'none' && p.tubeOn); }

    /* ─────────── 말풍선 & 이름표 ─────────── */
    function headOffset(state) { return state === 'deck' ? 27 : (state === 'swim' ? 11 : 20); }

    function showBubble(key, info) {
      var old = bubbles.get(key);
      if (old && old.el) old.el.remove();
      var el = document.createElement('div');
      var kind = info.kind || 'remote';
      el.className = 'bubble ' + (kind === 'mine' ? 'bubble--mine' : kind === 'npc' ? 'bubble--npc' : 'bubble--remote') + (info.emoji ? ' bubble--emote' : '');
      if (kind === 'npc') {
        var tag = document.createElement('span'); tag.className = 'bubble-tag'; tag.textContent = '데모'; el.appendChild(tag);
      }
      var nm = document.createElement('b'); nm.className = 'bubble-name'; nm.textContent = info.name || ''; el.appendChild(nm);
      var tx = document.createElement('span'); tx.className = 'bubble-text'; tx.textContent = info.text || ''; el.appendChild(tx);
      bubbleLayer.appendChild(el);
      bubbles.set(key, { el: el, until: time + (info.duration || 5) });
      var tg = tags.get(key); if (tg) tg.el.classList.add('is-hidden');
      return el;
    }
    function ensureTag(key, text, cls) {
      var t = tags.get(key);
      if (!t) {
        var el = document.createElement('div');
        el.className = 'nametag ' + (cls || '');
        el.textContent = text;
        bubbleLayer.appendChild(el);
        t = { el: el, text: text };
        tags.set(key, t);
      } else if (t.text !== text) { t.el.textContent = text; t.text = text; }
      return t;
    }
    function anchorOf(key) {
      if (key === 'me') return { x: player.x, y: player.y - headOffset(player.state), state: player.state };
      if (key.indexOf('npc:') === 0) {
        var id = key.slice(4);
        for (var i = 0; i < npcs.length; i++) if (npcs[i].id === id) {
          var n = npcs[i];
          var st = n.kind === 'lane' ? (isFloatProf(n.prof) ? 'float' : 'swim') : 'deck';
          return { x: n.x, y: n.y - headOffset(st), state: st };
        }
      }
      if (key.indexOf('r:') === 0) {
        var rp = remotes.get(key.slice(2));
        if (rp) return { x: rp.x, y: rp.y - headOffset(rp.state), state: rp.state };
      }
      return null;
    }
    function positionOverlays() {
      var layerW = bubbleLayer.clientWidth || 0;
      bubbles.forEach(function (b, key) {
        var a = anchorOf(key);
        if (!a) return;
        // 말풍선 실제 크기를 재서 화면 밖으로 잘리지 않게 보정
        if (b.half == null && layerW > 0) {
          b.half = (b.el.offsetWidth / layerW * W) / 2;
          b.h = (b.el.offsetHeight / layerW * W);
        }
        var half = (b.half != null) ? b.half : 50;
        var bh = (b.h != null) ? b.h : 14;
        var minX = Math.min(half + 2, W / 2), maxX = Math.max(W - half - 2, W / 2);
        var px = clamp(a.x, minX, maxX);
        var py = Math.max(a.y - 1, bh + 4);
        b.el.style.left = (px / W * 100).toFixed(2) + '%';
        b.el.style.top = (py / H * 100).toFixed(2) + '%';
      });
      tags.forEach(function (t, key) {
        var a = anchorOf(key);
        if (!a) return;
        var px = clamp(a.x, 26, W - 26);
        t.el.style.left = (px / W * 100).toFixed(2) + '%';
        t.el.style.top = (Math.max(10, a.y + 3) / H * 100).toFixed(2) + '%';
      });
    }

    /* ─────────── 파티클 ─────────── */
    function addSplash(x, y, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = 12 + Math.random() * 22;
        particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 16, life: 0, max: 0.45 + Math.random() * 0.35,
          col: (i % 3 === 0) ? '#FFFFFF' : '#BFE9FA', size: (i % 4 === 0) ? 2 : 1, grav: 55 });
      }
    }
    function addRing(x, y, rx) {
      particles.push({ ring: true, x: x, y: y, life: 0, max: 0.5, rx: rx || 4 });
    }
    function addWake(x, y) {
      particles.push({ x: x + (Math.random() * 6 - 3), y: y + 2, vx: 0, vy: -2, life: 0, max: 0.55, col: 'rgba(220,246,255,.9)', size: 1, grav: 0 });
    }

    /* ─────────── NPC ─────────── */
    function npcSay(npc, text) {
      npc.bubbleUntil = time + 4.6;
      showBubble('npc:' + npc.id, { name: npc.name, text: text, kind: 'npc', duration: 4.6 });
      if (opts.onNpcChat) opts.onNpcChat({ name: npc.name, text: text });
    }
    function updateNpcs(dt) {
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (n.kind === 'lane') {
          if (time < n.pauseUntil) {
            n.y = LANE_CY[n.lane] + Math.sin(time * 1.5 + i) * 1.5;
          } else {
            n.x += n.dir * n.speed * dt;
            n.y = LANE_CY[n.lane] + Math.sin(time * 1.3 + i * 1.9) * 2.2;
            n.phase += dt * (n.speed / 12) * 1.9;
            var minX = POOL.x + 8, maxX = POOL.x + POOL.w - 8;
            if (n.x < minX) { n.x = minX; n.dir = 1; n.pauseUntil = time + 0.7 + Math.random() * 0.9; }
            else if (n.x > maxX) { n.x = maxX; n.dir = -1; n.pauseUntil = time + 0.7 + Math.random() * 0.9; }
            n.facing = n.dir;
          }
        } else {
          n.phase += dt * 0.5;
        }
        if (time >= n.nextSay) {
          var line = n.lines[n.lineIdx % n.lines.length]; n.lineIdx++;
          npcSay(n, line);
          n.nextSay = time + 9 + Math.random() * 6;
        }
      }
    }
    function react(kind, detail) {
      var candidates = npcs.slice().sort(function (a, b) {
        return Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y);
      });
      var n = candidates[0];
      if (!n) return;
      if (kind === 'emote') {
        var line = REACT_EMOTE[detail] || '우와! ✨';
        if (Math.random() < 0.7) npcSay(n, line);
      } else if (kind === 'chat') {
        if (Math.random() < 0.3) npcSay(n, REACT_CHAT[Math.floor(Math.random() * REACT_CHAT.length)]);
      }
    }

    /* ─────────── 업데이트 ─────────── */
    function update(dt) {
      // 플레이어 이동
      var ix = 0, iy = 0;
      if (keys.left || dpad.left) ix -= 1;
      if (keys.right || dpad.right) ix += 1;
      if (keys.up || dpad.up) iy -= 1;
      if (keys.down || dpad.down) iy += 1;

      var inWaterBefore = isInWater(player.x, player.y);
      var beforeState = inWaterBefore ? (isFloatProf(profile) ? 'float' : 'swim') : 'deck';
      var speed = inWaterBefore ? (isFloatProf(profile) ? 30 : 25) : 36;
      var moved = false;

      if (ix || iy) {
        player.tx = null; player.ty = null;
        if (ix && iy) { ix *= 0.7071; iy *= 0.7071; }
        player.x += ix * speed * dt; player.y += iy * speed * dt;
        moved = true;
        if (Math.abs(ix) > 0.15) player.facing = ix > 0 ? 1 : -1;
      } else if (player.tx != null) {
        var dx = player.tx - player.x, dy = player.ty - player.y;
        var dist = Math.hypot(dx, dy);
        if (dist < 1.6) { player.tx = null; player.ty = null; }
        else {
          var step = Math.min(dist, speed * dt);
          player.x += dx / dist * step; player.y += dy / dist * step;
          if (Math.abs(dx) > 0.4) player.facing = dx > 0 ? 1 : -1;
          moved = true;
        }
      }
      player.moving = moved;

      // 경계 (위쪽 파라솔·선베드 줄과 아래쪽 화단은 제외한 데크/물 영역)
      player.x = clamp(player.x, 8, 312);
      player.y = clamp(player.y, 46, 175);

      var inWater = isInWater(player.x, player.y);
      player.state = inWater ? (isFloatProf(profile) ? 'float' : 'swim') : 'deck';
      if (inWater !== inWaterBefore) {
        addSplash(player.x, player.y, 9); addRing(player.x, player.y, 5);
      }
      if (moved) player.phase += dt * (inWater ? 1.6 : 1.5);

      // 물 위 이동 시 물보라
      if (inWater && moved) {
        wakeTimer -= dt;
        if (wakeTimer <= 0) { addWake(player.x - player.facing * 7, player.y); wakeTimer = 0.09; }
        if (Math.random() < dt * 6) addSplash(player.x, player.y + 1, 1);
      }

      // 원격 플레이어 보간 & 만료
      remotes.forEach(function (rp, id) {
        rp.x += (rp.tx - rp.x) * Math.min(1, dt * 12);
        rp.y += (rp.ty - rp.y) * Math.min(1, dt * 12);
        rp.phase += dt * (rp.moving ? 1.6 : 0.6);
        if (time - rp.lastSeen > 30) {
          remotes.delete(id);
          var bb = bubbles.get('r:' + id); if (bb) { bb.el.remove(); bubbles.delete('r:' + id); }
          var tg = tags.get('r:' + id); if (tg) { tg.el.remove(); tags.delete('r:' + id); }
        }
      });

      updateNpcs(dt);

      // 파티클
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.max) { particles.splice(i, 1); continue; }
        if (!p.ring) {
          p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98;
        }
      }

      // 말풍선 만료
      bubbles.forEach(function (b, key) {
        if (time > b.until) {
          b.el.remove(); bubbles.delete(key);
          var tg = tags.get(key); if (tg) tg.el.classList.remove('is-hidden');
        }
      });

      // 위치 기반 HUD 상태
      var label;
      if (player.state === 'float') label = '튜브 타고 둥둥 🛟';
      else if (player.state === 'swim') label = player.moving ? '자유수영 중 🏊' : '물속에서 둥둥 🫧';
      else label = player.moving ? '데크 산책 중 🚶' : '데크에서 쉬는 중 🌴';
      if (label !== lastStateLabel) {
        lastStateLabel = label;
        if (opts.onState) opts.onState(label, player.state);
      }

      // 원격 모드: 이동 브로드캐스트 (10Hz)
      if (opts.isRemote && opts.isRemote() && moved && time - lastSent > 0.1) {
        lastSent = time;
        sendMove();
      }
    }

    function sendMove() {
      if (opts.onMoveSend) opts.onMoveSend({
        id: opts.getClientId ? opts.getClientId() : 'me', nickname: profile.nickname,
        x: Math.round(player.x * 10) / 10, y: Math.round(player.y * 10) / 10,
        facing: player.facing, state: player.state, moving: player.moving, profile: publicProfile()
      });
    }
    function publicProfile() {
      return {
        nickname: profile.nickname, skin: profile.skin, cap: profile.cap, suit: profile.suit, suitType: profile.suitType,
        goggles: profile.goggles, gogglesOn: profile.gogglesOn, tube: profile.tube, tubeOn: profile.tubeOn, towelOn: profile.towelOn
      };
    }

    /* ─────────── 렌더 ─────────── */
    function paintWaterDynamic(t) {
      // 배경맵 위에 살짝 반짝이는 물빛만 얹어요 (도트 밀도 유지)
      ctx.save();
      ctx.beginPath(); ctx.rect(POOL.x + 4, POOL.y + 4, POOL.w - 8, POOL.h - 8); ctx.clip();
      for (var s = 0; s < sparkles.length; s++) {
        var sp = sparkles[s];
        var v = Math.sin(t * 1.9 + sp.ph);
        if (v > 0.55) {
          var a = Math.min(1, (v - 0.55) * 2.8);
          ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * a).toFixed(2) + ')';
          ctx.fillRect(sp.x, sp.y, 1, 1);
          if (v > 0.9) {
            ctx.fillStyle = 'rgba(255,255,255,' + (0.6 * a).toFixed(2) + ')';
            ctx.fillRect(sp.x - 1, sp.y, 3, 1); ctx.fillRect(sp.x, sp.y - 1, 1, 3);
          }
        }
      }
      ctx.restore();
    }

    function drawParticles() {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var k = p.life / p.max;
        if (p.ring) {
          var rx = Math.round(p.rx + k * 12), ry = Math.max(2, Math.round(rx * 0.55));
          ellipseOutline(ctx, Math.round(p.x), Math.round(p.y), rx, ry, 'rgba(220,246,255,' + (0.85 * (1 - k)).toFixed(2) + ')');
        } else {
          ctx.globalAlpha = Math.max(0, 1 - k * k);
          ctx.fillStyle = p.col;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          ctx.globalAlpha = 1;
        }
      }
    }

    function render() {
      ctx.drawImage(bgCanvas, 0, 0);
      paintWaterDynamic(time);

      // 클릭 목적지 표시 (남아 있는 동안)
      if (player.tx != null) {
        var tw = 0.5 + 0.5 * Math.sin(time * 7);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + tw * 0.4).toFixed(2) + ')';
        ctx.fillRect(Math.round(player.tx) - 2, Math.round(player.ty), 5, 1);
        ctx.fillRect(Math.round(player.tx), Math.round(player.ty) - 2, 1, 5);
      }

      var list = [];
      list.push({ y: player.y, draw: function () { drawPlayer(); } });
      for (var i = 0; i < npcs.length; i++) {
        (function (n) {
          var st = n.kind === 'lane' ? (isFloatProf(n.prof) ? 'float' : 'swim') : 'deck';
          list.push({ y: n.y, draw: function () { drawCharacter(ctx, { x: n.x, y: n.y, facing: n.facing || n.dir, prof: n.prof, phase: n.phase, state: st, moving: true, bob: n.phase, towel: false }, time); } });
        })(npcs[i]);
      }
      remotes.forEach(function (rp) {
        list.push({ y: rp.y, draw: function () {
          var st = isInWater(rp.x, rp.y) ? (isFloatProf(rp.prof) ? 'float' : 'swim') : 'deck';
          drawCharacter(ctx, { x: rp.x, y: rp.y, facing: rp.facing, prof: rp.prof, phase: rp.phase, state: st, moving: rp.moving, bob: rp.phase, towel: false }, time);
        } });
      });
      list.sort(function (a, b) { return a.y - b.y; });
      for (var j = 0; j < list.length; j++) list[j].draw();

      drawParticles();
    }

    function drawPlayer() {
      var ch = { x: player.x, y: player.y, facing: player.facing, prof: profile, phase: player.phase, state: player.state, moving: player.moving, bob: 0.3, towel: true };
      drawCharacter(ctx, ch, time);
    }

    /* ─────────── 메인 루프 ─────────── */
    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000) || 0.016);
      lastT = now; time += dt;
      update(dt);
      render();
      positionOverlays();
      rafId = requestAnimationFrame(frame);
    }

    /* ─────────── 입력 ─────────── */
    function isTypingTarget(t) {
      if (!t) return false;
      var tag = (t.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable === true;
    }
    function onKeyDown(e) {
      if (isTypingTarget(e.target) || document.body.classList.contains('modal-open')) return;
      if (opts.isActive && !opts.isActive()) return;
      var k = e.key, dir = null;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
      else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
      if (dir) {
        keys[dir] = true;
        if (k.indexOf('Arrow') === 0 || k === ' ') e.preventDefault();
        player.tx = null; player.ty = null;
      }
    }
    function onKeyUp(e) {
      var k = e.key, dir = null;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
      else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
      if (dir) keys[dir] = false;
    }
    function clearKeys() { keys.up = keys.down = keys.left = keys.right = false; }
    function onBlur() { clearKeys(); dpad.up = dpad.down = dpad.left = dpad.right = false; }

    function onCanvasPointer(e) {
      if (document.body.classList.contains('modal-open')) return;
      if (opts.isActive && !opts.isActive()) return;
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var lx = (e.clientX - rect.left) / rect.width * W;
      var ly = (e.clientY - rect.top) / rect.height * H;
      player.tx = clamp(lx, 8, 312);
      player.ty = clamp(ly, 46, 175);
      addRing(player.tx, player.ty, 2);
      if (opts.onInteract) opts.onInteract();
    }

    function bindDpad() {
      var el = opts.dpadEl;
      if (!el) return;
      Array.prototype.forEach.call(el.querySelectorAll('[data-dir]'), function (btn) {
        var dir = btn.getAttribute('data-dir');
        var on = function (e) {
          e.preventDefault();
          dpad[dir] = true; btn.classList.add('is-down');
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          if (opts.onInteract) opts.onInteract();
        };
        var off = function () { dpad[dir] = false; btn.classList.remove('is-down'); };
        btn.addEventListener('pointerdown', on);
        btn.addEventListener('pointerup', off);
        btn.addEventListener('pointercancel', off);
        btn.addEventListener('lostpointercapture', off);
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      });
    }

    /* ─────────── 공개 메서드 ─────────── */
    var api = {
      start: function () {
        if (started) return;
        started = true;
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        canvas.addEventListener('pointerdown', onCanvasPointer);
        bindDpad();
        ensureTag('me', '▼ ' + profile.nickname, 'nametag--me');
        api.setActive(true);
      },
      setActive: function (on) {
        if (!started) return;
        if (on && !running) {
          running = true; lastT = performance.now();
          rafId = requestAnimationFrame(frame);
        } else if (!on && running) {
          running = false; cancelAnimationFrame(rafId); clearKeys();
        }
      },
      setProfile: function (p) {
        profile = Object.assign({}, BASE_PROF, profile, p || {});
        ensureTag('me', '▼ ' + profile.nickname, 'nametag--me');
      },
      getProfileSnapshot: publicProfile,
      say: function (text) {
        var dur = Math.min(7.5, 3.5 + String(text || '').length * 0.09);
        showBubble('me', { name: '나', text: text, kind: 'mine', duration: dur });
      },
      emote: function (emoji) {
        showBubble('me', { name: '나', text: emoji, kind: 'mine', emoji: true, duration: 3.2 });
      },
      react: react,
      receiveMove: function (p) {
        if (!p || !p.id) return;
        if (opts.getClientId && p.id === opts.getClientId()) return;
        if (opts.isRemote && !opts.isRemote()) return; // 로컬 모드에서는 NPC만
        var rp = remotes.get(p.id);
        var prof = Object.assign({}, BASE_PROF, p.profile || {});
        if (!rp) {
          rp = { id: p.id, x: p.x, y: p.y, tx: p.x, ty: p.y, facing: p.facing || 1, prof: prof, phase: Math.random() * 4, moving: false, lastSeen: time };
          remotes.set(p.id, rp);
          ensureTag('r:' + p.id, prof.nickname || '수영러', 'nametag--remote');
        }
        rp.tx = p.x; rp.ty = p.y; rp.facing = p.facing || rp.facing; rp.prof = prof; rp.moving = !!p.moving; rp.lastSeen = time;
      },
      receiveChat: function (p) {
        if (!p || !p.id) return;
        if (opts.getClientId && p.id === opts.getClientId()) return;
        if (opts.isRemote && !opts.isRemote()) return;
        showBubble('r:' + p.id, { name: p.nickname || '수영러', text: p.text || '', kind: 'remote', duration: 6 });
      },
      receiveEmote: function (p) {
        if (!p || !p.id) return;
        if (opts.getClientId && p.id === opts.getClientId()) return;
        if (opts.isRemote && !opts.isRemote()) return;
        showBubble('r:' + p.id, { name: p.nickname || '수영러', text: p.emoji || '✨', kind: 'remote', emoji: true, duration: 3.4 });
      },
      sendMoveNow: function () { if (started) sendMove(); }
    };

    return api;
  }

  /* ═══════════════════════════════════════════════════════════════════
     꾸미기 미리보기 (84×56, 2배 확대)
     ═══════════════════════════════════════════════════════════════════ */
  function drawPreview(canvas, prof) {
    var g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    var w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#F7EAD0'; g.fillRect(0, 0, w, h);
    // 데크
    g.fillStyle = '#C78D56'; g.fillRect(0, 40, w, 16);
    g.fillStyle = '#D39A63'; g.fillRect(0, 41, w, 1);
    g.fillStyle = '#B87A45'; g.fillRect(0, 46, w, 1); g.fillRect(0, 51, w, 1);
    // 작은 물 블록
    g.fillStyle = '#45A9D3'; g.fillRect(44, 5, 37, 31);
    g.fillStyle = '#66C4E8'; g.fillRect(44, 5, 37, 2);
    g.fillStyle = '#2F86AE'; g.fillRect(44, 34, 37, 2);
    g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(50, 12, 4, 1); g.fillRect(68, 24, 4, 1);
    g.fillStyle = '#D87E5E'; g.fillRect(41, 2, 43, 3); g.fillRect(41, 36, 43, 7);

    var p = Object.assign({}, BASE_PROF, prof || {});
    g.save();
    g.scale(1.7, 1.7);
    drawStanding(g, 8, 32, p, 1, 0, false, false, 0);
    if (p.tube && p.tube !== 'none' && p.tubeOn) drawFloating(g, 31, 19, p, 0.6, 0.3, 1);
    else drawSwimming(g, 30, 18, p, 0.6, 1.3, 1);
    g.restore();
  }

  window.SwimWorld = {
    create: create,
    drawPreview: drawPreview,
    WORLD: { W: W, H: H, POOL: POOL }
  };
})();
