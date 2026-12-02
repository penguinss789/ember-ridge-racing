// Ember Ridge Circuit: a closed loop through Catmull-Rom control points.
// Shape, in driving order: long start/finish straight along the valley floor,
// a tight hairpin at the east end, a climbing S-curve across the ridge, then a
// fast downhill sweeper back to the straight. Every sample carries its position,
// tangent, normal, distance along the lap and curvature, so cars, AI and the
// renderer all ask the same track the same questions.

import { TRACK } from './config.js';

/** Control points of the circuit, world units, driven counter-clockwise.
 *  The first point is mid-way along the start/finish straight, so the grid
 *  behind the line sits on straight asphalt, not in the sweeper. */
export const CONTROL_POINTS = [
  { x: 900, y: 1250 },  // start/finish line, mid-straight
  { x: 1650, y: 1250 }, // long straight, flat out
  { x: 1980, y: 1180 }, // hairpin entry
  { x: 2050, y: 950 },  // hairpin apex, tightest corner
  { x: 1850, y: 780 },  // hairpin exit, climbing
  { x: 1500, y: 820 },  // ridge run
  { x: 1250, y: 640 },  // S-curve, left
  { x: 950, y: 700 },   // S-curve, right
  { x: 700, y: 560 },   // ridge crest
  { x: 450, y: 700 },   // downhill sweeper
  { x: 280, y: 950 },   // sweeper tightens
  { x: 300, y: 1120 },  // back toward the straight
  { x: 350, y: 1250 },  // west end of the straight
];

const SAMPLES_PER_SEGMENT = 120;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Build the sampled circuit: points, tangents, normals, lap distance, curvature. */
export function buildTrack() {
  const n = CONTROL_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const samples = new Array(count);
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    samples[i] = { x: a.x, y: a.y, tx: dx / seg, ty: dy / seg, dist: length };
    length += seg;
  }
  for (let i = 0; i < count; i += 1) {
    const s = samples[i];
    s.nx = -s.ty;
    s.ny = s.tx;
    const ahead = samples[(i + 12) % count];
    const behind = samples[(i - 12 + count) % count];
    const turn = Math.atan2(ahead.ty, ahead.tx) - Math.atan2(behind.ty, behind.tx);
    const wrapped = Math.atan2(Math.sin(turn), Math.cos(turn));
    const span = (ahead.dist - behind.dist + (ahead.dist < behind.dist ? length : 0)) || 1;
    s.curvature = Math.abs(wrapped) / span;
    // Signed: positive when the track bends left, so the AI knows the inside.
    s.signedCurvature = wrapped / span;
  }
  return { samples, count, length };
}

/** Wrap a lap distance into [0, length). */
export function wrapDistance(track, dist) {
  let d = dist % track.length;
  if (d < 0) d += track.length;
  return d;
}

/** The sample at a lap distance, interpolated between neighbours. */
export function pointAt(track, dist) {
  const d = wrapDistance(track, dist);
  const { samples, count } = track;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % count];
  const span = (b.dist - a.dist + track.length) % track.length || 1;
  const t = Math.min(1, Math.max(0, (d - a.dist) / span));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    curvature: a.curvature,
    index: lo,
  };
}

/**
 * Nearest sample to (x, y), searching a window around the caller's last index
 * (cars move a few samples a step, so the window never loses them) and falling
 * back to a coarse whole-track scan when the window fails.
 */
export function nearestSample(track, x, y, lastIndex) {
  const { samples, count } = track;
  const WINDOW = 90;
  let best = lastIndex;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (lastIndex + k + count) % count;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 120 * 120) {
    for (let i = 0; i < count; i += 8) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    for (let k = -8; k <= 8; k += 1) {
      const i = (best + k + count) % count;
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const s = samples[best];
  const along = (x - s.x) * s.tx + (y - s.y) * s.ty;
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, dist: s.dist + along, lateral, distance: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at a lap distance. */
export function lateralAt(track, dist, x, y) {
  const p = pointAt(track, dist);
  return (x - p.x) * p.nx + (y - p.y) * p.ny;
}

export function halfWidth() {
  return TRACK.halfWidth;
}
