import './styles/tokens.css';
import './styles/layout.css';
import {
  clamp,
  computeDaySummary,
  daysInYear,
  equationOfTimeMinutes,
  getDateTimeInTimeZone,
  getDefaultTimeZone,
  isValidTimeZone,
  localClockToSolarHour,
  monthDayToDayOfYear,
  normalizeDayOfYear,
  normalizeHour,
} from './solar/astronomy';
import type { WorldCity } from './solar/cities';
import {
  detectInitialCity,
  findDefaultCityForTimeZone,
  requestPreciseCurrentLocation,
} from './solar/geolocation';
import { HeliodonScene } from './scene/HeliodonScene';
import { HeliodonUI, type AppState } from './ui/ControlPanel';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app mount container');
}

function solarToMeanHour(solarHour: number, dayOfYear: number, year: number): number {
  return normalizeHour(solarHour - equationOfTimeMinutes(dayOfYear, year) / 60);
}

function meanToSolarHour(meanSolarHour: number, dayOfYear: number, year: number): number {
  return normalizeHour(meanSolarHour + equationOfTimeMinutes(dayOfYear, year) / 60);
}

// Instant 0ms initial state: browser timezone's default city + current local date & time
const browserTz = getDefaultTimeZone();
const initialCity = findDefaultCityForTimeZone(browserTz);
const initialTimeZone = initialCity.timeZone ?? browserTz;
const initialNow = getDateTimeInTimeZone(initialTimeZone, new Date());
const initialSolarHour = localClockToSolarHour(
  initialNow.localHour,
  initialCity.lon,
  initialNow.dayOfYear,
  initialNow.year,
  initialTimeZone
);

const state: AppState = {
  year: initialNow.year,
  latitude: initialCity.lat,
  longitude: initialCity.lon,
  timeZone: initialTimeZone,
  locationName: initialCity.nameZh,
  dayOfYear: initialNow.dayOfYear,
  solarHour: initialSolarHour,
  meanSolarHour: solarToMeanHour(initialSolarHour, initialNow.dayOfYear, initialNow.year),
  cameraPreset: 'perspective',
  subjectMode: 'pavilion',
  showAnalemma: true,
  showProtractor: true,
  showSolarBand: true,
  playMode: 'idle',
  playSpeed: 1,
  daytimeOnlyLoop: true,
};

// Guards silent background auto-detection so it never overwrites manual user selections
let userHasInteracted = false;

// Smooth preset transition targets (exponential ease-out)
interface TweenTarget {
  latitude: number | null;
  dayOfYear: number | null;
  solarHour: number | null;
}

const tween: TweenTarget = {
  latitude: null,
  dayOfYear: null,
  solarHour: null,
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Updates date while holding Mean Solar Time fixed so the sun moves along a stationary ground-frame analemma. */
function setDateKeepingClock(dayOfYear: number): void {
  state.dayOfYear = dayOfYear;
  state.solarHour = meanToSolarHour(state.meanSolarHour, state.dayOfYear, state.year);
}

/** Updates True Solar Time directly and re-anchors the analemma to the new clock time. */
function setSolarTimeAndAnchor(solarHour: number): void {
  state.solarHour = normalizeHour(solarHour);
  state.meanSolarHour = solarToMeanHour(state.solarHour, state.dayOfYear, state.year);
}

/** Applies a detected city together with its current real local date & time. */
function applyCityAtCurrentTime(city: WorldCity, animateLat: boolean): void {
  const tz = isValidTimeZone(city.timeZone) ? city.timeZone : getDefaultTimeZone();
  const nowInfo = getDateTimeInTimeZone(tz, new Date());
  const ast = localClockToSolarHour(
    nowInfo.localHour,
    city.lon,
    nowInfo.dayOfYear,
    nowInfo.year,
    tz
  );

  tween.dayOfYear = null;
  tween.solarHour = null;
  state.playMode = 'idle';
  state.locationName = city.nameZh;
  state.longitude = city.lon;
  state.timeZone = tz;
  state.year = nowInfo.year;
  state.dayOfYear = nowInfo.dayOfYear;
  setSolarTimeAndAnchor(ast);

  if (!animateLat || prefersReducedMotion()) {
    state.latitude = city.lat;
    tween.latitude = null;
  } else {
    tween.latitude = city.lat;
  }
  sync();
}

const ui = new HeliodonUI(appRoot, {
  onLatitudeInput(lat, snappedName) {
    userHasInteracted = true;
    tween.latitude = null;
    state.latitude = lat;
    state.longitude = null;
    state.timeZone = null;
    state.locationName = snappedName;
    sync();
  },
  onLatitudePreset(preset) {
    userHasInteracted = true;
    state.longitude = null;
    state.timeZone = null;
    state.locationName = preset.name;
    if (prefersReducedMotion()) {
      state.latitude = preset.latitude;
      tween.latitude = null;
    } else {
      tween.latitude = preset.latitude;
    }
    sync();
  },
  onCitySelect(city) {
    userHasInteracted = true;
    state.locationName = city.nameZh;
    state.longitude = city.lon;
    state.timeZone = city.timeZone ?? null;
    if (prefersReducedMotion()) {
      state.latitude = city.lat;
      tween.latitude = null;
    } else {
      tween.latitude = city.lat;
    }
    sync();
  },
  async onLocateMe() {
    userHasInteracted = true;
    ui.setLocating(true);
    try {
      const gpsCity = await requestPreciseCurrentLocation();
      applyCityAtCurrentTime(gpsCity, true);
    } catch {
      // If GPS is denied or unavailable, fall back cleanly to edge/IP city + current time
      const ipCity = await detectInitialCity();
      if (ipCity) {
        applyCityAtCurrentTime(ipCity, true);
      } else {
        applyCityAtCurrentTime(findDefaultCityForTimeZone(getDefaultTimeZone()), true);
      }
    } finally {
      ui.setLocating(false);
    }
  },
  onDayInput(day) {
    userHasInteracted = true;
    tween.dayOfYear = null;
    tween.solarHour = null;
    if (state.playMode === 'year') state.playMode = 'idle';
    setDateKeepingClock(day);
    sync();
  },
  onDateSelect(year, month, day) {
    userHasInteracted = true;
    tween.dayOfYear = null;
    tween.solarHour = null;
    if (state.playMode === 'year') state.playMode = 'idle';
    const clampedYear = clamp(Math.round(year), 1900, 2100);
    state.year = clampedYear;
    const doy = monthDayToDayOfYear(month, day, clampedYear);
    setDateKeepingClock(doy);
    sync();
  },
  onSolarTermSelect(day) {
    userHasInteracted = true;
    tween.solarHour = null;
    if (state.playMode === 'year') state.playMode = 'idle';
    if (prefersReducedMotion()) {
      setDateKeepingClock(day);
      tween.dayOfYear = null;
    } else {
      tween.dayOfYear = day;
    }
    sync();
  },
  onHourInput(hour) {
    userHasInteracted = true;
    tween.solarHour = null;
    if (state.playMode === 'day') state.playMode = 'idle';
    setSolarTimeAndAnchor(hour);
    sync();
  },
  onLocalHourInput(localHour) {
    userHasInteracted = true;
    if (state.longitude === null || !isValidTimeZone(state.timeZone)) return;
    tween.solarHour = null;
    if (state.playMode === 'day') state.playMode = 'idle';
    const ast = localClockToSolarHour(
      localHour,
      state.longitude,
      state.dayOfYear,
      state.year,
      state.timeZone
    );
    setSolarTimeAndAnchor(ast);
    sync();
  },
  onJumpNoon() {
    userHasInteracted = true;
    if (state.playMode === 'day') state.playMode = 'idle';
    if (prefersReducedMotion()) {
      setSolarTimeAndAnchor(12);
      tween.solarHour = null;
    } else {
      tween.solarHour = 12;
    }
    sync();
  },
  onCameraPreset(preset) {
    state.cameraPreset = preset;
    scene.setCameraPreset(preset);
    sync();
  },
  onSubjectMode(mode) {
    state.subjectMode = mode;
    sync();
  },
  onToggleLayer(layer) {
    if (layer === 'protractor') state.showProtractor = !state.showProtractor;
    if (layer === 'band') state.showSolarBand = !state.showSolarBand;
    if (layer === 'analemma') state.showAnalemma = !state.showAnalemma;
    sync();
  },
  onTogglePlay(mode) {
    userHasInteracted = true;
    tween.dayOfYear = null;
    tween.solarHour = null;
    if (state.playMode === mode) {
      state.playMode = 'idle';
    } else {
      state.playMode = mode;
      // When starting daytime-only playback during nighttime, jump neatly to sunrise
      if (mode === 'day' && state.daytimeOnlyLoop) {
        const summary = computeDaySummary(state.latitude, state.dayOfYear, state.year);
        if (
          summary.sunriseHour !== null &&
          summary.sunsetHour !== null &&
          (state.solarHour < summary.sunriseHour || state.solarHour > summary.sunsetHour)
        ) {
          setSolarTimeAndAnchor(summary.sunriseHour + 0.05);
        }
      }
    }
    sync();
  },
  onSpeedChange(speed) {
    state.playSpeed = speed;
    sync();
  },
  onDaytimeOnlyToggle(checked) {
    state.daytimeOnlyLoop = checked;
    sync();
  },
});

const scene = new HeliodonScene(ui.stageCanvasEl);

function sync(): void {
  const pos = scene.syncState({
    year: state.year,
    latitude: state.latitude,
    dayOfYear: state.dayOfYear,
    solarHour: state.solarHour,
    meanSolarHour: state.meanSolarHour,
    subjectMode: state.subjectMode,
    showAnalemma: state.showAnalemma,
    showProtractor: state.showProtractor,
    showSolarBand: state.showSolarBand,
  });
  ui.render(state, pos);
}

// Keyboard shortcuts for fluid exploration
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space') {
    e.preventDefault();
    userHasInteracted = true;
    state.playMode = state.playMode === 'idle' ? 'day' : 'idle';
    sync();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    userHasInteracted = true;
    state.playMode = 'idle';
    setSolarTimeAndAnchor(state.solarHour + 0.25);
    sync();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    userHasInteracted = true;
    state.playMode = 'idle';
    setSolarTimeAndAnchor(state.solarHour - 0.25);
    sync();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    userHasInteracted = true;
    state.playMode = 'idle';
    setDateKeepingClock(normalizeDayOfYear(state.dayOfYear + 7, state.year));
    sync();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    userHasInteracted = true;
    state.playMode = 'idle';
    setDateKeepingClock(normalizeDayOfYear(state.dayOfYear - 7, state.year));
    sync();
  } else if (e.key === '1') {
    state.cameraPreset = 'perspective';
    scene.setCameraPreset('perspective');
    sync();
  } else if (e.key === '2') {
    state.cameraPreset = 'elevation';
    scene.setCameraPreset('elevation');
    sync();
  } else if (e.key === '3') {
    state.cameraPreset = 'plan';
    scene.setCameraPreset('plan');
    sync();
  }
});

// Master animation & smooth preset interpolation loop
let lastFrameMs = performance.now();

function tick(now: number): void {
  const dt = Math.min((now - lastFrameMs) / 1000, 0.1);
  lastFrameMs = now;
  let dirty = false;

  // Smooth exponential preset transitions
  const alpha = 1 - Math.exp(-11 * dt);
  if (tween.latitude !== null) {
    const diff = tween.latitude - state.latitude;
    if (Math.abs(diff) < 0.04) {
      state.latitude = tween.latitude;
      tween.latitude = null;
    } else {
      state.latitude += diff * alpha;
    }
    dirty = true;
  }

  if (tween.dayOfYear !== null) {
    const yearLen = daysInYear(state.year);
    const halfYear = yearLen / 2;
    let diff = tween.dayOfYear - state.dayOfYear;
    if (diff > halfYear) diff -= yearLen;
    if (diff < -halfYear) diff += yearLen;
    if (Math.abs(diff) < 0.12) {
      setDateKeepingClock(tween.dayOfYear);
      tween.dayOfYear = null;
    } else {
      setDateKeepingClock(normalizeDayOfYear(state.dayOfYear + diff * alpha, state.year));
    }
    dirty = true;
  }

  if (tween.solarHour !== null) {
    const diff = tween.solarHour - state.solarHour;
    if (Math.abs(diff) < 0.015) {
      setSolarTimeAndAnchor(tween.solarHour);
      tween.solarHour = null;
    } else {
      setSolarTimeAndAnchor(state.solarHour + diff * alpha);
    }
    dirty = true;
  }

  // Day / Year playback engine
  if (state.playMode === 'day') {
    const hoursPerSec = 2.6 * state.playSpeed;
    const summary = computeDaySummary(state.latitude, state.dayOfYear, state.year);

    if (
      state.daytimeOnlyLoop &&
      summary.polarState === 'normal' &&
      summary.sunriseHour !== null &&
      summary.sunsetHour !== null
    ) {
      let next = state.solarHour + hoursPerSec * dt;
      const start = Math.max(0, summary.sunriseHour - 0.12);
      const end = Math.min(24, summary.sunsetHour + 0.12);
      if (next > end || next < start) {
        next = start;
      }
      setSolarTimeAndAnchor(next);
    } else {
      setSolarTimeAndAnchor(state.solarHour + hoursPerSec * dt);
    }
    dirty = true;
  } else if (state.playMode === 'year') {
    const daysPerSec = 42 * state.playSpeed;
    setDateKeepingClock(normalizeDayOfYear(state.dayOfYear + daysPerSec * dt, state.year));
    dirty = true;
  }

  if (dirty) {
    sync();
  }

  requestAnimationFrame(tick);
}

// Initial synchronous render
sync();
requestAnimationFrame(tick);

// Silent background edge/IP city refinement (no permission popup, never overrides user edits)
void detectInitialCity().then((detected) => {
  if (!detected || userHasInteracted) return;
  applyCityAtCurrentTime(detected, false);
});
