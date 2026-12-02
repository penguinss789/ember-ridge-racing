// Cars: one arcade physics step shared by the player and the AI, and the AI
// driver that steers it. Velocity is a vector; the heading turns the car, grip
// bleeds off lateral slide, and the handbrake drops grip so the tail steps out.
// Off the asphalt the car drags on grass; past the wall band it scrapes.

import { RACE, TRACK } from './config.js';
import { nearestSample, pointAt } from './track.js';

export function createCar(def, slot) {
  return {
    def,
    slot,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    speed: 0,
    forwardSpeed: 0,
    steer: 0,
    throttle: 0,
    handbrake: false,
    drifting: false,
    offTrack: false,
    scraping: false,
    sparkTimer: 0,
    smokeTimer: 0,
    lap: 1,
    lastIndex: 0,
    lastDist: 0,
    dist: 0,
    lateral: 0,
    totalProgress: 0,
    lapStartTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    finished: false,
    finishTime: 0,
    // AI racing-line offset, set once per car so the field spreads out.
    lineOffset: 0,
    aiTargetSpeed: 0,
  };
}

/** Place a car on the grid, `slot` rows behind the start line, staggered. */
export function placeOnGrid(car, track, slot, lateralSide) {
  const behind = -RACE.gridGap - Math.floor(slot / 2) * RACE.gridGap;
  const p = pointAt(track, behind);
  const lateral = lateralSide * RACE.gridLateral;
  car.x = p.x + p.nx * lateral;
  car.y = p.y + p.ny * lateral;
  car.angle = Math.atan2(p.ty, p.tx);
  car.vx = 0; car.vy = 0; car.speed = 0; car.forwardSpeed = 0;
  car.lap = 1; car.lastIndex = p.index; car.lastDist = behind;
  car.dist = behind; car.lateral = lateral; car.totalProgress = behind;
  car.finished = false; car.finishTime = 0;
  car.started = false; // set when the car first crosses the line, starting lap 1
  car.lastLapTime = 0; car.bestLapTime = 0; car.lapStartTime = 0;
  car.scraping = false; car.drifting = false; car.offTrack = false;
}

/**
 * One physics step. `input` is { throttle: 0..1, brake: 0..1, steer: -1..1,
 * handbrake: boolean }. Returns event flags for sound/particles.
 */
export function stepCar(car, input, dt, track, rng) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nx = -fy;
  const ny = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateralV = car.vx * nx + car.vy * ny;

  const near = nearestSample(track, car.x, car.y, car.lastIndex);
  car.lastIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > TRACK.halfWidth;
  const wallLimit = TRACK.halfWidth + TRACK.wallBand;

  // Drive force, capped at the car's top speed; grass drags hard.
  const topSpeed = car.offTrack ? def.topSpeed * 0.45 : def.topSpeed;
  if (input.throttle > 0 && forward < topSpeed) {
    forward += def.accel * input.throttle * dt * (1 - Math.max(0, forward) / (topSpeed * 1.15));
  }
  if (input.brake > 0) {
    forward -= (forward > 0 ? 620 : 260) * input.brake * dt;
    if (forward < -180) forward = -180;
  }
  // Drag and rolling resistance; grass adds more.
  const drag = car.offTrack ? 1.15 : 0.32;
  forward -= forward * drag * dt;
  if (Math.abs(forward) < 2 && input.throttle === 0) forward = 0;

  // Steering bites harder the faster the car goes, up to a point — then the
  // front washes wide (understeer), so a fast corner needs a lift or a brake.
  const steerAuthority = Math.min(1, Math.abs(forward) / 170) * (forward < 0 ? -1 : 1);
  const understeer = 1 / (1 + Math.max(0, Math.abs(forward) - 300) / 450);
  const steerRate = def.steer * (car.handbrake ? 1.45 : 1) * steerAuthority * understeer;
  // Hard steering at speed scrubs speed off: braking early pays, flat-out does not.
  const over = Math.max(0, Math.abs(forward) - 360);
  if (Math.abs(input.steer) > 0.5 && over > 0) {
    forward -= Math.sign(forward) * over * 0.55 * dt * Math.abs(input.steer);
  }
  car.steer = input.steer;
  car.angle += input.steer * steerRate * dt;

  // Grip: the heading drags the velocity with it. Handbrake (or grass) lets the
  // tail hang out, which is where the smoke comes from.
  const grip = car.handbrake ? 2.1 : car.offTrack ? 5.0 : def.grip;
  const decay = Math.exp(-grip * dt);
  lateralV *= decay;
  car.drifting = car.handbrake && Math.abs(lateralV) > 60 && Math.abs(forward) > 120;
  car.handbrake = input.handbrake;
  car.throttle = input.throttle;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nnx = -nfy;
  const nny = nfx;
  car.vx = nfx * forward + nnx * lateralV;
  car.vy = nfy * forward + nny * lateralV;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = forward;

  // Walls: past the band, push the car back and kill the outward speed.
  const after = nearestSample(track, car.x, car.y, car.lastIndex);
  car.lastIndex = after.index;
  car.dist = after.dist;
  car.lateral = after.lateral;
  car.scraping = false;
  if (Math.abs(after.lateral) > wallLimit) {
    const side = Math.sign(after.lateral);
    const s = track.samples[after.index];
    const along = (car.x - s.x) * s.tx + (car.y - s.y) * s.ty;
    car.x = s.x + s.nx * side * wallLimit + s.tx * along;
    car.y = s.y + s.ny * side * wallLimit + s.ty * along;
    const outward = car.vx * s.nx * side + car.vy * s.ny * side;
    if (outward > 0) {
      car.vx -= s.nx * side * outward * 1.4;
      car.vy -= s.ny * side * outward * 1.4;
      car.speed = Math.hypot(car.vx, car.vy);
    }
    car.scraping = true;
    car.sparkTimer = 0.12;
  }
  if (car.sparkTimer > 0) car.sparkTimer -= dt;
  if (car.drifting || car.offTrack) car.smokeTimer -= dt;
  else car.smokeTimer = 0;
  return { scraped: car.scraping };
}

// ---- AI driver ----

/** Steer an AI car toward a point ahead on its racing line, braking for corners. */
export function aiInput(car, track, raceTime, rng) {
  const def = car.def;
  const lookAhead = 130 + Math.min(220, Math.abs(car.forwardSpeed) * 0.45);
  const target = pointAt(track, car.dist + lookAhead);
  // Cut toward the inside of the next bend, like a driver using the road.
  const aheadBend = pointAt(track, car.dist + 240);
  const inside = Math.sign(aheadBend.signedCurvature || 0) * 26;
  const line = car.lineOffset * 0.4 + inside;
  const tx = target.x + target.nx * line;
  const ty = target.y + target.ny * line;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  let diff = desired - car.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: look further ahead, slow for the sharpest bend coming up.
  let worst = 0;
  for (let d = 60; d <= 420; d += 60) {
    const p = pointAt(track, car.dist + d);
    if (p.curvature > worst) worst = p.curvature;
  }
  // Curvature ~0.001 on straights, ~0.006 in the hairpin.
  const cornerSpeed = 640 - Math.min(430, worst * 72000);
  const targetSpeed = Math.min(def.topSpeed * def.skill, Math.max(230, cornerSpeed));
  car.aiTargetSpeed = targetSpeed;
  const speed = car.forwardSpeed;
  return {
    throttle: speed < targetSpeed ? 1 : 0,
    brake: speed > targetSpeed + 40 ? 1 : 0,
    steer,
    handbrake: false,
  };
}

/** The shot/play autopilot: the same AI brain, driving the player's car. */
export function autopilotInput(car, track) {
  return aiInput(car, track, 0, null);
}
