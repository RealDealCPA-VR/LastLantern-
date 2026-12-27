import { RESCUE_NIGHT, TIMINGS, TIMING_BOUNDS, type SpeedPreset, type TimedPhase, type Timings } from '@lastlantern/content';
import type { MatchConfig } from './types';

/** Resolve timings for a preset, clamping any custom values into validated bounds. */
export function timingsFor(speed: SpeedPreset, custom?: Partial<Timings>): Timings {
  const base = speed === 'custom' ? TIMINGS.standard : TIMINGS[speed];
  if (speed !== 'custom' || !custom) return { ...base };
  const out = { ...base };
  for (const key of Object.keys(TIMING_BOUNDS) as TimedPhase[]) {
    const v = custom[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      const [lo, hi] = TIMING_BOUNDS[key];
      out[key] = Math.round(Math.min(hi, Math.max(lo, v)));
    }
  }
  return out;
}

export function defaultConfig(speed: SpeedPreset = 'standard', custom?: Partial<Timings>, rescueNight = RESCUE_NIGHT): MatchConfig {
  return { speed, timings: timingsFor(speed, custom), rescueNight: Math.min(12, Math.max(3, Math.round(rescueNight))) };
}
