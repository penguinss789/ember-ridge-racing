// The race: grid, countdown, laps, positions, timing, finish.
// A car's race distance is (completed laps - 1) * track length + distance along
// the lap; crossing the start line forward completes a lap. Positions sort by
// race distance, finished cars by finish time.

import { CAR_DEFS, RACE, TOTAL_LAPS } from './config.js';
import { buildTrack } from './track.js';
import { aiInput, createCar, placeOnGrid, stepCar } from './car.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createRace(rng) {
  const track = buildTrack();
  const cars = CAR_DEFS.map((def, i) => {
    const car = createCar(def, i);
    // Spread the AI across the racing line so the field does not stack up.
    car.lineOffset = i === 0 ? 0 : [-26, 22, -14, 30, -34][i - 1];
    return car;
  });
  const race = {
    track,
    cars,
    rng,
    phase: PHASE_TITLE,
    countdown: 0,
    time: 0,
    player: cars[0],
    positions: [0, 1, 2, 3, 4, 5],
    results: null,
    message: '',
    messageTimer: 0,
    // Particles are spawned in the step, never in the render, so a seeded run
    // replays them exactly. {x, y, vx, vy, life, maxLife, size, kind}
    particles: [],
  };
  resetRace(race);
  return race;
}

export function resetRace(race) {
  race.cars.forEach((car, i) => {
    placeOnGrid(car, race.track, i, i % 2 === 0 ? -1 : 1);
    car.lapStartTime = 0;
  });
  race.phase = PHASE_TITLE;
  race.countdown = 0;
  race.time = 0;
  race.results = null;
  race.message = '';
  race.messageTimer = 0;
  updatePositions(race);
}

/** Lights on, cars held: the start that feels like a start. */
export function startCountdown(race) {
  resetRace(race);
  race.phase = PHASE_COUNTDOWN;
  race.countdown = RACE.countdownSeconds;
}

function updatePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  race.positions = order.map((car) => car.slot);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export { formatTime };

function crossFinish(race, car) {
  car.lap += 1;
  const lapTime = race.time - car.lapStartTime;
  car.lastLapTime = lapTime;
  if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
  car.lapStartTime = race.time;
  if (car.lap > TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = race.time;
    if (car.slot === 0) {
      race.message = 'FINISH!';
      race.messageTimer = 2.5;
    }
  } else if (car.slot === 0) {
    race.message = car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
    race.messageTimer = 1.6;
  }
}

function spawnParticles(race, car, dt) {
  const rng = race.rng;
  const rearX = car.x - Math.cos(car.angle) * car.def.length * 0.4;
  const rearY = car.y - Math.sin(car.angle) * car.def.length * 0.4;
  const spawn = (kind, count, size, life) => {
    for (let i = 0; i < count; i += 1) {
      if (race.particles.length > 320) return;
      race.particles.push({
        x: rearX + rng.range(-8, 8),
        y: rearY + rng.range(-8, 8),
        vx: -car.vx * 0.15 + rng.range(-25, 25),
        vy: -car.vy * 0.15 + rng.range(-25, 25),
        life,
        maxLife: life,
        size: size * rng.range(0.8, 1.3),
        kind,
      });
    }
  };
  if (car.drifting && rng.next() < 0.85) spawn('smoke', 2, 7, rng.range(0.5, 0.9));
  else if (car.offTrack && car.speed > 120 && rng.next() < 0.6) spawn('dust', 1, 6, rng.range(0.4, 0.7));
  if (car.scraping && rng.next() < 0.8) spawn('spark', 2, 3, rng.range(0.15, 0.35));
}

function updateParticles(race, dt) {
  const parts = race.particles;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) {
      parts.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.4 * dt;
    p.vy *= 1 - 1.4 * dt;
  }
}

function stepRaceCar(race, car, input, dt) {
  const prevDist = car.dist;
  const wasFinished = car.finished;
  stepCar(car, input, dt, race.track, race.rng);
  spawnParticles(race, car, dt);
  const L = race.track.length;
  // Forward crossing of the start line: distance wraps from near L to near 0.
  // The first crossing only starts lap 1 (the grid sits behind the line).
  if (!wasFinished && prevDist > L * 0.8 && car.dist < L * 0.2 && car.forwardSpeed > 0) {
    if (!car.started) {
      car.started = true;
      car.lapStartTime = race.time;
    } else {
      crossFinish(race, car);
    }
  }
  const completed = Math.min(car.lap - 1, TOTAL_LAPS);
  // Before the first crossing, a car sitting behind the line reads a distance
  // near the end of the lap; count that as negative progress, not a full lap.
  const lapDist = car.lap === 1 && car.dist > L * 0.5 ? car.dist - L : car.dist;
  car.totalProgress = completed * L + (car.finished ? L : lapDist);
  if (car.finished) car.totalProgress = TOTAL_LAPS * L + (1000 - car.finishTime);
}

/** Advance the race one fixed step. `playerInput` drives car 0. */
export function stepRace(race, playerInput, dt) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.time = 0;
      race.cars.forEach((car) => { car.lapStartTime = 0; });
      race.message = 'GO!';
      race.messageTimer = 1.0;
    }
    return;
  }
  if (race.phase !== PHASE_RACING) return;
  race.time += dt;
  if (race.messageTimer > 0) race.messageTimer -= dt;
  race.cars.forEach((car) => {
    const input = car.slot === 0 ? playerInput : aiInput(car, race.track, race.time, race.rng);
    stepRaceCar(race, car, input, dt);
  });
  updateParticles(race, dt);
  updatePositions(race);
  if (race.player.finished && !race.results) {
    race.results = buildResults(race);
    race.phase = PHASE_FINISHED;
  }
}

function buildResults(race) {
  const rows = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  }).map((car, i) => {
    let timeText;
    let gapText;
    if (car.finished) {
      timeText = formatTime(car.finishTime);
      gapText = i === 0 ? 'WINNER' : `+${(car.finishTime - race.player.finishTime).toFixed(3)}s`;
    } else {
      const remaining = race.track.length * TOTAL_LAPS - car.totalProgress;
      const est = race.time + remaining / Math.max(120, car.def.topSpeed * 0.75);
      timeText = `~${formatTime(est)}`;
      gapText = `+${(est - race.player.finishTime).toFixed(1)}s`;
    }
    return {
      position: i + 1,
      name: car.def.name,
      colour: car.def.colour,
      shape: car.def.shape,
      isPlayer: car.slot === 0,
      timeText,
      gapText,
      bestLap: car.bestLapTime > 0 ? formatTime(car.bestLapTime) : '--:--.---',
    };
  });
  return {
    rows,
    playerPosition: rows.findIndex((r) => r.isPlayer) + 1,
    playerTime: formatTime(race.player.finishTime),
    playerBest: formatTime(race.player.bestLapTime),
  };
}

/** 1-based position of a car right now. */
export function positionOf(race, car) {
  return race.positions.indexOf(car.slot) + 1;
}
