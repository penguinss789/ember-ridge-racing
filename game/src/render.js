// Drawing only: race state in, pixels out. A cover-scale camera follows the
// player (no letterbox bars at any window size); the HUD is drawn in screen
// space so it stays off the road at any aspect ratio. Cars are told apart by
// silhouette as well as colour: open-wheel, coupe, GT, hatch, longtail, vintage.

import { PALETTE, FONT, RACE, TOTAL_LAPS, WORLD } from './config.js';
import { formatTime } from './race.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, cssW: 1280, cssH: 720, dpr: 1 };
  const cam = { x: 1100, y: 1250 };
  const fonts = new Map();
  const decor = buildDecor();
  let minimap = null;

  function font(size, weight = 700) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', weight = 700) {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function resize() {
    view.dpr = window.devicePixelRatio || 1;
    view.cssW = window.innerWidth;
    view.cssH = window.innerHeight;
    canvas.width = Math.round(view.cssW * view.dpr);
    canvas.height = Math.round(view.cssH * view.dpr);
    view.scale = Math.max(view.cssW / VIEW_W, view.cssH / VIEW_H);
  }

  /** Fixed scenery, placed once from a fixed seed: trees, rocks, grass patches. */
  function buildDecor() {
    const rng = createRandom(20261203);
    const trees = [];
    const rocks = [];
    const patches = [];
    for (let i = 0; i < 110; i += 1) {
      trees.push({ x: rng.range(60, WORLD.width - 60), y: rng.range(60, WORLD.height - 60), r: rng.range(13, 24), shade: rng.next() });
    }
    for (let i = 0; i < 26; i += 1) {
      rocks.push({ x: rng.range(80, WORLD.width - 80), y: rng.range(80, WORLD.height - 80), r: rng.range(8, 18), rot: rng.range(0, Math.PI) });
    }
    for (let i = 0; i < 60; i += 1) {
      patches.push({ x: rng.range(0, WORLD.width), y: rng.range(0, WORLD.height), rx: rng.range(40, 130), ry: rng.range(25, 70), shade: rng.next() });
    }
    return { trees, rocks, patches };
  }

  function worldToScreen(x, y) {
    return {
      x: (x - cam.x) * view.scale + view.cssW / 2,
      y: (y - cam.y) * view.scale + view.cssH / 2,
    };
  }

  function drawGrass(race) {
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(0, 0, view.cssW, view.cssH);
    for (const p of decor.patches) {
      const s = worldToScreen(p.x, p.y);
      if (s.x < -160 || s.y < -120 || s.x > view.cssW + 160 || s.y > view.cssH + 120) continue;
      ctx.fillStyle = p.shade < 0.5 ? PALETTE.grassB : PALETTE.grassC;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, p.rx * view.scale, p.ry * view.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function trackPath(track) {
    ctx.beginPath();
    const { samples, count } = track;
    for (let i = 0; i <= count; i += 2) {
      const s = samples[i % count];
      const p = worldToScreen(s.x, s.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  function drawTrack(race) {
    const track = race.track;
    // Kerbs: alternating red/white blocks along both edges, all the way round.
    const { samples, count } = track;
    for (let i = 0; i < count; i += 14) {
      const s = samples[i];
      const red = Math.floor(i / 14) % 2 === 0;
      for (const side of [-1, 1]) {
        const ex = s.x + s.nx * side * 78;
        const ey = s.y + s.ny * side * 78;
        const p = worldToScreen(ex, ey);
        if (p.x < -40 || p.y < -40 || p.x > view.cssW + 40 || p.y > view.cssH + 40) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillStyle = red ? PALETTE.kerbRed : PALETTE.kerbWhite;
        ctx.fillRect(-34, -8, 68, 16);
        ctx.restore();
      }
    }
    // Asphalt with a white edge left showing, then the centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    trackPath(track);
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = 148 * view.scale;
    ctx.stroke();
    trackPath(track);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 138 * view.scale;
    ctx.stroke();
    trackPath(track);
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = '#ffffff55';
    ctx.lineWidth = 3 * view.scale;
    ctx.stroke();
    ctx.setLineDash([]);
    drawStartLine(race);
    drawGantry(race);
  }

  function drawStartLine(race) {
    const s = race.track.samples[0];
    const p = worldToScreen(s.x, s.y);
    const angle = Math.atan2(s.ty, s.tx);
    const cell = 17 * view.scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-8 * cell / 2 + col * cell, -72 * view.scale + row * cell, cell, cell);
      }
    }
    ctx.restore();
  }

  function drawGantry(race) {
    const s = race.track.samples[0];
    const top = worldToScreen(s.x - s.tx * 26, s.y - s.ty * 26);
    const angle = Math.atan2(s.ty, s.tx);
    ctx.save();
    ctx.translate(top.x, top.y);
    ctx.rotate(angle);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-6, -92 * view.scale, 12, 184 * view.scale);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(-14, -96 * view.scale, 28, 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(Math.max(10, 13 * view.scale));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER RIDGE', 0, -89 * view.scale);
    ctx.restore();
  }

  function drawScenery(race) {
    const track = race.track;
    const nearTrack = (x, y) => {
      for (let i = 0; i < track.count; i += 6) {
        const s = track.samples[i];
        const dx = s.x - x;
        const dy = s.y - y;
        if (dx * dx + dy * dy < 130 * 130) return true;
      }
      return false;
    };
    for (const rock of decor.rocks) {
      if (nearTrack(rock.x, rock.y)) continue;
      const p = worldToScreen(rock.x, rock.y);
      if (p.x < -40 || p.y < -40 || p.x > view.cssW + 40 || p.y > view.cssH + 40) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(-rock.r, rock.r * 0.5);
      ctx.lineTo(-rock.r * 0.3, -rock.r);
      ctx.lineTo(rock.r, -rock.r * 0.4);
      ctx.lineTo(rock.r * 0.6, rock.r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const tree of decor.trees) {
      if (nearTrack(tree.x, tree.y)) continue;
      const p = worldToScreen(tree.x, tree.y);
      if (p.x < -40 || p.y < -40 || p.x > view.cssW + 40 || p.y > view.cssH + 40) continue;
      const r = tree.r * view.scale;
      ctx.fillStyle = '#4a3018';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 6);
      ctx.fillStyle = tree.shade < 0.5 ? PALETTE.tree : PALETTE.treeLight;
      ctx.beginPath();
      ctx.arc(p.x, p.y - r * 0.4, r, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStands(race);
  }

  function drawStands(race) {
    // Two grandstands: one along the start straight, one watching the hairpin.
    const stands = [
      { x: 1050, y: 1085, w: 420, h: 46, angle: 0 },
      { x: 2130, y: 1080, w: 260, h: 46, angle: 1.1 },
    ];
    for (const st of stands) {
      const p = worldToScreen(st.x, st.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(st.angle);
      const w = st.w * view.scale;
      const h = st.h * view.scale;
      ctx.fillStyle = PALETTE.stand;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.3);
      ctx.fillStyle = '#f2ede2';
      for (let i = 0; i < 14; i += 1) {
        const cx = -w / 2 + 14 + i * ((w - 28) / 13);
        ctx.fillStyle = ['#ff5a1f', '#19b8d8', '#f5c518', '#f4f6f8', '#7ed321'][i % 5];
        ctx.fillRect(cx, h * 0.18, 5, 5);
      }
      ctx.restore();
    }
  }

  function drawCar(car) {
    const p = worldToScreen(car.x, car.y);
    const scale = view.scale;
    const def = car.def;
    const len = def.length * scale;
    const wid = def.width * scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Soft shadow.
    ctx.fillStyle = '#00000044';
    ctx.beginPath();
    ctx.ellipse(2, 3, len * 0.55, wid * 0.62, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    ctx.fillStyle = '#0c0d10';
    const wheel = (wx, wy, ww, wh) => ctx.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
    if (def.shape === 'openwheel') {
      wheel(-len * 0.32, -wid * 0.62, len * 0.16, wid * 0.22);
      wheel(-len * 0.32, wid * 0.62, len * 0.16, wid * 0.22);
      wheel(len * 0.34, -wid * 0.62, len * 0.16, wid * 0.22);
      wheel(len * 0.34, wid * 0.62, len * 0.16, wid * 0.22);
      ctx.fillStyle = def.colour;
      ctx.fillRect(-len * 0.18, -wid * 0.3, len * 0.36, wid * 0.6);
      ctx.beginPath();
      ctx.moveTo(len * 0.18, -wid * 0.3);
      ctx.lineTo(len * 0.5, -wid * 0.12);
      ctx.lineTo(len * 0.5, wid * 0.12);
      ctx.lineTo(len * 0.18, wid * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.fillRect(-len * 0.52, -wid * 0.55, len * 0.1, wid * 1.1);
      ctx.fillRect(len * 0.42, -wid * 0.5, len * 0.08, wid);
      ctx.fillStyle = '#101216';
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.1, wid * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      wheel(-len * 0.3, -wid * 0.52, len * 0.18, wid * 0.2);
      wheel(-len * 0.3, wid * 0.52, len * 0.18, wid * 0.2);
      wheel(len * 0.3, -wid * 0.52, len * 0.18, wid * 0.2);
      wheel(len * 0.3, wid * 0.52, len * 0.18, wid * 0.2);
      ctx.fillStyle = def.colour;
      roundRect(-len / 2, -wid / 2, len, wid, wid * (def.shape === 'vintage' ? 0.42 : 0.3));
      ctx.fill();
      if (def.shape === 'longtail') {
        ctx.fillStyle = def.colour;
        ctx.fillRect(-len * 0.62, -wid * 0.32, len * 0.16, wid * 0.64);
        ctx.fillStyle = def.dark;
        ctx.fillRect(-len * 0.66, -wid * 0.42, len * 0.06, wid * 0.84);
      }
      if (def.shape === 'gt') {
        ctx.fillStyle = def.dark;
        ctx.fillRect(-len * 0.52, -wid * 0.52, len * 0.07, wid * 1.04);
      }
      if (def.shape === 'vintage') {
        ctx.fillStyle = '#101216';
        ctx.beginPath();
        ctx.arc(len * 0.42, 0, wid * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = def.dark;
        ctx.beginPath();
        ctx.arc(-len * 0.28, 0, wid * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cabin / cockpit.
      ctx.fillStyle = def.shape === 'hatch' ? '#101216' : '#1c2733';
      const cabLen = len * (def.shape === 'hatch' ? 0.34 : 0.3);
      const cabWid = wid * (def.shape === 'coupe' ? 0.62 : 0.52);
      roundRect(-cabLen * 0.4, -cabWid / 2, cabLen, cabWid, cabWid * 0.35);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = font(Math.max(9, 11 * scale), 800);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(car.slot + 1), -len * 0.05, 0);
    }
    ctx.restore();
    // Player marker: a small gold triangle above the car.
    if (car.slot === 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - (wid * 0.95 + 14));
      ctx.lineTo(p.x - 8, p.y - (wid * 0.95 + 26));
      ctx.lineTo(p.x + 8, p.y - (wid * 0.95 + 26));
      ctx.closePath();
      ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawParticles(race) {
    for (const pt of race.particles) {
      const p = worldToScreen(pt.x, pt.y);
      const a = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 190, 60, ${a})`;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else {
        ctx.fillStyle = pt.kind === 'dust' ? `rgba(190, 160, 110, ${a * 0.55})` : `rgba(220, 220, 220, ${a * 0.5})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pt.size * (1 + (1 - a) * 1.6) * view.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSpeedLines(race) {
    const ratio = Math.min(1, race.player.speed / 620);
    if (ratio < 0.55) return;
    ctx.strokeStyle = `rgba(255,255,255,${(ratio - 0.55) * 0.5})`;
    ctx.lineWidth = 2;
    const cx = view.cssW / 2;
    const cy = view.cssH / 2;
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2 + 0.35;
      const r0 = Math.min(view.cssW, view.cssH) * 0.42;
      const r1 = r0 + 26 + ratio * 40;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
      ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      ctx.stroke();
    }
  }

  // ---- HUD, in screen space ----

  function drawTopBar(race, screen) {
    const W = view.cssW;
    ctx.fillStyle = '#101318';
    ctx.fillRect(0, 0, W, 56);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, 56, W, 3);
    const player = race.player;
    const lap = Math.min(player.lap, TOTAL_LAPS);
    const pos = race.positions.indexOf(0) + 1;
    text('EMBER RIDGE', 18, 24, 15, PALETTE.muted, 'left', 800);
    text('GRAND PRIX', 18, 44, 15, PALETTE.text, 'left', 800);
    text(`LAP ${lap}/${TOTAL_LAPS}`, 190, 38, 26, PALETTE.text, 'left', 800);
    text(`POS ${pos}/6`, 330, 38, 26, pos === 1 ? PALETTE.gold : PALETTE.text, 'left', 800);
    text(race.time > 0 ? formatTime(race.time) : '0:00.000', W / 2, 38, 26, PALETTE.text, 'center', 800);
    text(`BEST ${formatTime(player.bestLapTime)}`, W - 18, 24, 15, PALETTE.muted, 'right', 700);
    text(`LAP ${player.lastLapTime > 0 ? formatTime(player.lastLapTime) : '--:--.---'}`, W - 18, 44, 15, PALETTE.muted, 'right', 700);
    if (screen === SCREEN_COUNTDOWN) drawLights(race);
  }

  function drawLights(race) {
    const W = view.cssW;
    const cy = 96;
    for (let i = 0; i < 3; i += 1) {
      const lit = race.phase === 'countdown' && i < countdownLit(race);
      const cx = W / 2 - 56 + i * 56;
      ctx.fillStyle = '#101318cc';
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#ff2d2d' : '#3a2020';
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = '#ff6b6b88';
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (race.phase === 'racing' && race.time < 0.8) {
      // The GO! banner is drawn by drawMessage; the lights stay green here.
    }
  }

  function countdownLit(race) {
    const elapsed = RACE.countdownSeconds - race.countdown;
    if (elapsed < 0.8) return 1;
    if (elapsed < 1.6) return 2;
    return 3;
  }

  function drawSpeedo(race) {
    const kmh = Math.round(Math.abs(race.player.forwardSpeed) * RACE.kmhPerUnit);
    const x = view.cssW - 24;
    const y = view.cssH - 28;
    text(String(kmh), x - 52, y, 52, PALETTE.text, 'right', 800);
    text('km/h', x, y, 18, PALETTE.muted, 'right', 700);
    const ratio = Math.min(1, Math.abs(race.player.forwardSpeed) / 668);
    ctx.fillStyle = '#ffffff22';
    ctx.fillRect(x - 220, y - 64, 220, 8);
    ctx.fillStyle = ratio > 0.85 ? PALETTE.accent : PALETTE.green;
    ctx.fillRect(x - 220, y - 64, 220 * ratio, 8);
    if (race.player.offTrack) text('OFF TRACK — SLOW', x, y - 78, 15, PALETTE.red, 'right', 800);
    else if (race.player.drifting) text('DRIFT!', x, y - 78, 15, PALETTE.gold, 'right', 800);
  }

  function drawMinimap(race) {
    if (!minimap) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of race.track.samples) {
        if (s.x < minX) minX = s.x;
        if (s.y < minY) minY = s.y;
        if (s.x > maxX) maxX = s.x;
        if (s.y > maxY) maxY = s.y;
      }
      minimap = { minX, minY, maxX, maxY };
    }
    const mw = 218;
    const mh = 148;
    const ox = 18;
    const oy = view.cssH - mh - 18;
    ctx.fillStyle = '#101318cc';
    roundRect(ox, oy, mw, mh, 8);
    ctx.fill();
    const sx = (mw - 24) / (minimap.maxX - minimap.minX);
    const sy = (mh - 24) / (minimap.maxY - minimap.minY);
    const k = Math.min(sx, sy);
    const dx = ox + 12 + ((mw - 24) - (minimap.maxX - minimap.minX) * k) / 2;
    const dy = oy + 12 + ((mh - 24) - (minimap.maxY - minimap.minY) * k) / 2;
    const map = (x, y) => ({ x: dx + (x - minimap.minX) * k, y: dy + (y - minimap.minY) * k });
    ctx.strokeStyle = '#ffffff55';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    race.track.samples.forEach((s, i) => {
      const p = map(s.x, s.y);
      if (i % 2 === 0) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = 2;
    ctx.stroke();
    const start = map(race.track.samples[0].x, race.track.samples[0].y);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(start.x - 4, start.y - 4, 8, 8);
    for (const car of race.cars) {
      const p = map(car.x, car.y);
      ctx.fillStyle = car.def.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, car.slot === 0 ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.slot === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    text('EMBER RIDGE CIRCUIT', ox + 10, oy + mh - 8, 11, PALETTE.muted, 'left', 700);
  }

  function drawMessage(race) {
    if (race.messageTimer <= 0 || !race.message) return;
    const a = Math.min(1, race.messageTimer);
    ctx.globalAlpha = a;
    text(race.message, view.cssW / 2, 150, 44, race.message === 'GO!' ? PALETTE.green : PALETTE.gold, 'center', 800);
    ctx.globalAlpha = 1;
  }

  // ---- Panels ----

  function drawPanel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawButton(label, x, y, w, h, accent) {
    ctx.fillStyle = accent ? PALETTE.accent : '#2a2f3a';
    roundRect(x, y, w, h, 8);
    ctx.fill();
    text(label, x + w / 2, y + h / 2 + 8, 22, '#ffffff', 'center', 800);
    return { x, y, w, h };
  }

  function drawTitle(race, best) {
    const W = view.cssW;
    const H = view.cssH;
    ctx.fillStyle = '#0a0d12a8';
    ctx.fillRect(0, 0, W, H);
    const pw = Math.min(640, W - 48);
    const ph = 380;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    drawPanel(px, py, pw, ph);
    text('EMBER RIDGE', W / 2, py + 74, 52, PALETTE.accent, 'center', 800);
    text('GRAND PRIX', W / 2, py + 122, 52, PALETTE.text, 'center', 800);
    text('3 laps. 6 cars. One mountain circuit.', W / 2, py + 168, 18, PALETTE.muted, 'center', 600);
    text('Brake early for the hairpin. Drift the S-curves.', W / 2, py + 196, 18, PALETTE.muted, 'center', 600);
    text('↑ / W accelerate    ↓ / S brake    ← → steer    SPACE handbrake', W / 2, py + 236, 16, PALETTE.text, 'center', 600);
    text('P pause    M mute    R restart    Click START or press SPACE', W / 2, py + 264, 16, PALETTE.text, 'center', 600);
    if (best > 0) text(`Best lap ${formatTime(best)}`, W / 2, py + 292, 16, PALETTE.gold, 'center', 700);
    const bw = 260;
    const bh = 54;
    const bx = (W - bw) / 2;
    const by = py + ph - 76;
    renderer.buttons.start = drawButton('▶  START RACE', bx, by, bw, bh, true);
  }

  function drawPaused(race) {
    const W = view.cssW;
    const H = view.cssH;
    ctx.fillStyle = '#0a0d12a8';
    ctx.fillRect(0, 0, W, H);
    const pw = 420;
    const ph = 200;
    drawPanel((W - pw) / 2, (H - ph) / 2, pw, ph);
    text('PAUSED', W / 2, H / 2 - 24, 44, PALETTE.text, 'center', 800);
    text('Press P or click to resume', W / 2, H / 2 + 22, 18, PALETTE.muted, 'center', 600);
    text('R restarts the race', W / 2, H / 2 + 52, 16, PALETTE.muted, 'center', 600);
  }

  function drawResults(race) {
    const W = view.cssW;
    const H = view.cssH;
    ctx.fillStyle = '#0a0d12a8';
    ctx.fillRect(0, 0, W, H);
    const res = race.results;
    const pw = Math.min(620, W - 48);
    const ph = 150 + res.rows.length * 36 + 84;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    drawPanel(px, py, pw, ph);
    const title = res.playerPosition === 1 ? 'YOU WIN THE EMBER RIDGE GRAND PRIX!' : `RACE COMPLETE — YOU FINISHED ${res.playerPosition}${['st', 'nd', 'rd'][res.playerPosition - 1] || 'th'}`;
    text(title, W / 2, py + 52, 26, res.playerPosition === 1 ? PALETTE.gold : PALETTE.text, 'center', 800);
    text(`Your time ${res.playerTime}   •   Best lap ${res.playerBest}`, W / 2, py + 84, 17, PALETTE.muted, 'center', 600);
    let y = py + 128;
    text('POS', px + 28, y, 15, PALETTE.muted, 'left', 700);
    text('DRIVER', px + 96, y, 15, PALETTE.muted, 'left', 700);
    text('TIME', px + pw - 190, y, 15, PALETTE.muted, 'left', 700);
    text('GAP', px + pw - 96, y, 15, PALETTE.muted, 'left', 700);
    y += 30;
    for (const row of res.rows) {
      if (row.isPlayer) {
        ctx.fillStyle = '#ff5a1f22';
        roundRect(px + 14, y - 24, pw - 28, 32, 6);
        ctx.fill();
      }
      ctx.fillStyle = row.colour;
      ctx.beginPath();
      ctx.arc(px + 78, y - 9, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${row.position}`, px + 28, y, 17, row.isPlayer ? PALETTE.gold : PALETTE.text, 'left', 800);
      text(`${row.name}${row.isPlayer ? '  (YOU)' : ''}`, px + 96, y, 17, PALETTE.text, 'left', 700);
      text(row.timeText, px + pw - 190, y, 17, PALETTE.text, 'left', 700);
      text(row.gapText, px + pw - 96, y, 15, PALETTE.muted, 'left', 700);
      y += 36;
    }
    const bw = 260;
    const bh = 50;
    renderer.buttons.again = drawButton('↻  RACE AGAIN', (W - bw) / 2, py + ph - 66, bw, bh, true);
  }

  const renderer = {
    buttons: { start: null, again: null },
    resize,
    /** Paint one frame. `ui` carries the best lap and whether to snap the camera. */
    draw(race, screen, ui) {
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, view.cssW, view.cssH);
      const target = { x: race.player.x, y: race.player.y };
      if (ui.snapCamera) {
        cam.x = target.x;
        cam.y = target.y;
      } else {
        cam.x += (target.x - cam.x) * 0.12;
        cam.y += (target.y - cam.y) * 0.12;
      }
      drawGrass(race);
      drawTrack(race);
      drawScenery(race);
      // Cars furthest back first; the player is drawn last, on top.
      const ordered = [...race.cars].sort((a, b) => a.totalProgress - b.totalProgress);
      for (const car of ordered) drawCar(car);
      drawParticles(race);
      drawSpeedLines(race);
      renderer.buttons.start = null;
      renderer.buttons.again = null;
      if (screen === SCREEN_TITLE) {
        drawTitle(race, ui.best);
      } else {
        drawTopBar(race, screen);
        drawMinimap(race);
        drawSpeedo(race);
        drawMessage(race);
        if (screen === SCREEN_PAUSED) drawPaused(race);
        else if (screen === SCREEN_FINISHED) drawResults(race);
      }
    },
  };

  resize();
  window.addEventListener('resize', resize);
  return renderer;
}
