// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, countdown, racing, paused, finished.
//
// ?seed=N fixes the race. ?shot=start|play|finish (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, startCountdown, stepRace } from './race.js';
import { pointAt } from './track.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

// Debug handle for play-testing: lap, position, speed, phase, results.
window.__game = {
  state() {
    const p = race.player;
    const target = pointAt(race.track, p.dist + 150);
    return {
      phase: race.phase,
      lap: Math.min(p.lap, 3),
      position: race.positions.indexOf(0) + 1,
      speedKmh: Math.round(Math.abs(p.forwardSpeed) * 0.52),
      time: race.time,
      timeText: formatTime(race.time),
      bestLap: p.bestLapTime,
      finished: p.finished,
      results: race.results,
      px: p.x, py: p.y, angle: p.angle, tx: target.x, ty: target.y,
      cars: race.cars.map((c) => ({ name: c.def.name, lap: c.lap, progress: Math.round(c.totalProgress), finished: c.finished })),
    };
  },
  screen() { return window.__screen ?? 'title'; },
};

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, { best: readBest(), snapCamera: true });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let beeped = 0;

  function announce(message) {
    status.textContent = message;
  }

  function pointIn(rect, click) {
    return rect && click && click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h;
  }

  function beginRace() {
    startCountdown(race);
    screen = SCREEN_COUNTDOWN;
    beeped = 0;
    announce('Lights out in 3, 2, 1…');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    audio.fanfare();
    if (race.player.bestLapTime > 0 && (best === 0 || race.player.bestLapTime < best)) {
      best = race.player.bestLapTime;
      saveBest(best);
    }
    announce(`Finished ${race.results.playerPosition} of 6 in ${race.results.playerTime}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACING || screen === SCREEN_PAUSED || screen === SCREEN_FINISHED || screen === SCREEN_COUNTDOWN)) {
      beginRace();
      return;
    }
    if (screen === SCREEN_TITLE) {
      if ((actions & ACTION_CONFIRM) || pointIn(renderer.buttons.start, click)) {
        audio.unlock();
        beginRace();
      }
    } else if (screen === SCREEN_COUNTDOWN) {
      // Nothing to do but watch the lights.
    } else if (screen === SCREEN_RACING) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) || click) {
        screen = SCREEN_RACING;
        announce('Racing.');
      }
    } else if (screen === SCREEN_FINISHED) {
      if ((actions & ACTION_CONFIRM) || pointIn(renderer.buttons.again, click)) {
        beginRace();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING)) {
        const wasCountdown = race.phase === PHASE_COUNTDOWN;
        stepRace(race, input.drive(), STEP);
        accumulator -= STEP;
        // The lights are out: the screen follows the race out of the countdown.
        if (race.phase === PHASE_RACING && screen === SCREEN_COUNTDOWN) screen = SCREEN_RACING;
        if (wasCountdown && race.phase === PHASE_RACING) audio.beep(true);
        else if (race.phase === PHASE_COUNTDOWN) {
          const lights = race.countdown > 2.4 ? 1 : race.countdown > 1.6 ? 2 : race.countdown > 0.8 ? 3 : 3;
          if (lights > beeped) { beeped = lights; audio.beep(false); }
        }
        if (race.phase === PHASE_FINISHED) {
          finishRace();
          break;
        }
      }
      const p = race.player;
      audio.update(Math.min(1, Math.abs(p.forwardSpeed) / 668), p.drifting, p.scraping, screen === SCREEN_RACING);
      if (p.scraping) audio.thud();
    } else {
      accumulator = 0;
      audio.update(0, false, false, false);
    }
    renderer.draw(race, screen, { best, snapCamera: false });
    window.__screen = screen;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACING) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Ridge Grand Prix. Press Space or click START RACE.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
