// The screenshot scenes behind ?shot=start|play|finish. Each one plays the real
// rules forward from a fresh race for a fixed number of steps, the player's car
// driven by the same autopilot as the AI, so the frame is what a real race looks
// like and the same seed always gives the same frame. No wall-clock time, no
// Math.random: only the race's seeded RNG and fixed step counts.

import { STEP } from './config.js';
import { autopilotInput } from './car.js';
import { PHASE_FINISHED, PHASE_RACING, startCountdown, stepRace } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING } from './render.js';

/** Steps of autopilot racing before the play scene is taken. */
const PLAY_SECONDS = 42;
const FINISH_LIMIT_SECONDS = 600;

/**
 * Set `race` to the named scene (start, play or finish; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'play') {
    startCountdown(race);
    // Drive through the countdown, then race on autopilot.
    for (let i = 0; i < 4 / STEP; i += 1) stepRace(race, autopilotInput(race.player, race.track), STEP);
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      stepRace(race, autopilotInput(race.player, race.track), STEP);
      if (race.phase === PHASE_FINISHED) break;
    }
    return { screen: SCREEN_RACING };
  }
  if (name === 'finish') {
    startCountdown(race);
    for (let i = 0; i < 4 / STEP; i += 1) stepRace(race, autopilotInput(race.player, race.track), STEP);
    for (let i = 0; i < FINISH_LIMIT_SECONDS / STEP; i += 1) {
      stepRace(race, autopilotInput(race.player, race.track), STEP);
      if (race.phase === PHASE_FINISHED) break;
    }
    // If the autopilot somehow did not finish, the frame still shows a real
    // late-race moment rather than a broken one.
    return { screen: race.phase === PHASE_FINISHED ? SCREEN_FINISHED : SCREEN_RACING };
  }
  // Start: the grid under the countdown lights, two lights lit.
  startCountdown(race);
  for (let i = 0; i < 1.2 / STEP; i += 1) stepRace(race, { throttle: 0, brake: 0, steer: 0, handbrake: false }, STEP);
  return { screen: SCREEN_COUNTDOWN };
}
