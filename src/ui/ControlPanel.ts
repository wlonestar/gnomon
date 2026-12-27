import {
  computeDaySummary,
  dayOfYearToDate,
  formatDurationHours,
  formatLatitudeZh,
  formatSolarTime,
  type SolarPosition,
} from '../solar/astronomy';
import { LATITUDE_PRESETS, SOLAR_TERMS } from '../solar/presets';
import type { CameraPreset, SubjectMode } from '../scene/HeliodonScene';
import { AltitudeChart } from './AltitudeChart';

export type PlayMode = 'idle' | 'day' | 'year';

export interface AppState {
  latitude: number;
  dayOfYear: number;
  solarHour: number;
  cameraPreset: CameraPreset;
  subjectMode: SubjectMode;
  showAnalemma: boolean;
  showProtractor: boolean;
  showSolarBand: boolean;
  playMode: PlayMode;
  playSpeed: number;
  daytimeOnlyLoop: boolean;
}

export interface UIHandlers {
  onLatitudeInput: (lat: number) => void;
  onLatitudePreset: (lat: number) => void;
  onDayInput: (day: number) => void;
  onSolarTermSelect: (day: number) => void;
  onHourInput: (hour: number) => void;
  onJumpNoon: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onSubjectMode: (mode: SubjectMode) => void;
  onToggleLayer: (layer: 'protractor' | 'band' | 'analemma') => void;
  onTogglePlay: (mode: 'day' | 'year') => void;
  onSpeedChange: (speed: number) => void;
  onDaytimeOnlyToggle: (checked: boolean) => void;
}

export class HeliodonUI {
  public readonly stageCanvasEl: HTMLElement;
  private altitudeChart: AltitudeChart;

  // Dynamic readout elements
  private plateSubtitleEl: HTMLElement;
  private altValueEl: HTMLElement;
  private altStatusEl: HTMLElement;
  private zenithSubEl: HTMLElement;
  private azValueEl: HTMLElement;
  private azSubEl: HTMLElement;
  private noonValEl: HTMLElement;
  private shadowValEl: HTMLElement;
  private riseSetValEl: HTMLElement;
  private daylightValEl: HTMLElement;
  private declValEl: HTMLElement;
  private irradValEl: HTMLElement;

  // Sliders & readouts
  private latSlider: HTMLInputElement;
  private latReadoutEl: HTMLElement;
  private daySlider: HTMLInputElement;
  private dayReadoutEl: HTMLElement;
  private hourSlider: HTMLInputElement;
  private hourReadoutEl: HTMLElement;
  private daylightBarFill: HTMLElement;

  // Interactive button sets
  private latButtons: Map<string, HTMLButtonElement> = new Map();
  private termButtons: Map<string, HTMLButtonElement> = new Map();
  private cameraButtons: Map<CameraPreset, HTMLButtonElement> = new Map();
  private subjectButtons: Map<SubjectMode, HTMLButtonElement> = new Map();
  private speedButtons: Map<number, HTMLButtonElement> = new Map();
  private playDayBtn: HTMLButtonElement;
  private playYearBtn: HTMLButtonElement;
  private daytimeCheckbox: HTMLInputElement;
  private layerBtns: Record<'protractor' | 'band' | 'analemma', HTMLButtonElement>;

  constructor(root: HTMLElement, handlers: UIHandlers) {
    root.innerHTML = `
      <div class="workbench">
        <main id="main-viewport" class="stage" aria-label="3D 日照仪画布">
          <div class="stage-canvas" data-stage-canvas></div>

          <div class="stage-header">
            <header class="plate-stamp">
              <h1 class="plate-title">圭表</h1>
              <p class="plate-subtitle" data-plate-subtitle></p>
            </header>

            <div class="stage-toolbar" role="toolbar" aria-label="视角与模型切换">
              <div class="segmented-group" role="group" aria-label="相机视角">
                <button type="button" class="seg-btn is-active" data-cam="perspective">透视 3D</button>
                <button type="button" class="seg-btn" data-cam="elevation">正侧剖面</button>
                <button type="button" class="seg-btn" data-cam="plan">天顶俯视</button>
              </div>
              <div class="segmented-group" role="group" aria-label="受影模型">
                <button type="button" class="seg-btn is-active" data-subject="pavilion">采光亭</button>
                <button type="button" class="seg-btn" data-subject="gnomon">立杆</button>
              </div>
            </div>
          </div>

          <div class="stage-footer">
            <div class="layer-strip" role="group" aria-label="图层开关">
              <button type="button" class="layer-toggle is-on" data-layer="protractor">测角扇面</button>
              <button type="button" class="layer-toggle is-on" data-layer="band">扫掠带</button>
              <button type="button" class="layer-toggle is-on" data-layer="analemma">日行迹</button>
            </div>
          </div>
        </main>

        <aside class="rail" aria-label="参数与读数面板">
          <section class="rail-section">
            <div class="hero-metrics">
              <div class="hero-metric">
                <div class="hero-metric-top">
                  <span class="metric-title">高度角 α</span>
                  <span class="status-pill" data-alt-status hidden></span>
                </div>
                <div class="hero-number accent" data-alt-val>0.0°</div>
                <div class="hero-sub" data-zenith-sub>天顶角 90.0°</div>
              </div>
              <div class="hero-metric">
                <div class="hero-metric-top">
                  <span class="metric-title">方位角 A</span>
                </div>
                <div class="hero-number" data-az-val>180.0°</div>
                <div class="hero-sub" data-az-sub>正南</div>
              </div>
            </div>

            <div class="telemetry-grid">
              <div class="telemetry-row">
                <span class="telemetry-key">正午仰角</span>
                <span class="telemetry-val" data-noon-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">影长比</span>
                <span class="telemetry-val" data-shadow-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">日出 / 日落</span>
                <span class="telemetry-val" data-riseset-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">昼长</span>
                <span class="telemetry-val" data-daylight-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">赤纬 δ</span>
                <span class="telemetry-val" data-decl-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">相对照度</span>
                <span class="telemetry-val" data-irrad-val>--</span>
              </div>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-header">
              <label class="slider-label" for="lat-slider">纬度</label>
              <span class="section-value" data-lat-readout>39.9° N</span>
            </div>

            <div class="slider-block">
              <div class="range-track-wrap">
                <input
                  id="lat-slider"
                  type="range"
                  class="draft-range"
                  data-lat-slider
                  min="-90"
                  max="90"
                  step="0.1"
                  value="39.9"
                />
              </div>
              <div class="scale-ticks">
                <span>90°S</span>
                <span>45°S</span>
                <span>0°</span>
                <span>45°N</span>
                <span>90°N</span>
              </div>
            </div>

            <div class="preset-grid" data-lat-presets></div>
          </section>

          <section class="rail-section">
            <div class="term-grid" data-term-grid></div>

            <div class="slider-block">
              <div class="slider-head">
                <label class="slider-label" for="day-slider">日期</label>
                <span class="slider-readout" data-day-readout>6月21日</span>
              </div>
              <div class="range-track-wrap">
                <input
                  id="day-slider"
                  type="range"
                  class="draft-range"
                  data-day-slider
                  min="1"
                  max="365"
                  step="1"
                  value="172"
                />
              </div>
              <div class="scale-ticks">
                <span>1月</span>
                <span>春分</span>
                <span>夏至</span>
                <span>秋分</span>
                <span>冬至</span>
              </div>
            </div>

            <div class="slider-block">
              <div class="slider-head">
                <label class="slider-label" for="hour-slider">真太阳时</label>
                <span class="slider-readout-wrap">
                  <span class="slider-readout" data-hour-readout>10:30</span>
                  <button type="button" class="inline-link-btn" data-jump-noon>正午</button>
                </span>
              </div>
              <div class="range-track-wrap">
                <div class="daylight-bar" aria-hidden="true">
                  <div class="daylight-bar-fill" data-daylight-fill></div>
                </div>
                <input
                  id="hour-slider"
                  type="range"
                  class="draft-range has-daylight-bg"
                  data-hour-slider
                  min="0"
                  max="24"
                  step="0.05"
                  value="10.5"
                />
              </div>
              <div class="scale-ticks">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </div>

            <div class="transport-row">
              <button type="button" class="transport-btn" data-play-day>▶ 日播放</button>
              <button type="button" class="transport-btn" data-play-year>▶ 年播放</button>
              <div class="speed-group" role="group" aria-label="播放速度">
                <button type="button" class="speed-btn" data-speed="0.5">0.5×</button>
                <button type="button" class="speed-btn is-active" data-speed="1">1×</button>
                <button type="button" class="speed-btn" data-speed="2">2×</button>
              </div>
            </div>

            <div class="playback-options">
              <label class="checkbox-label">
                <input type="checkbox" checked data-daytime-only />
                <span>仅循环白天</span>
              </label>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-header">
              <span class="slider-label">日内高度角</span>
            </div>
            <div class="chart-wrap" data-alt-chart></div>
          </section>
        </aside>
      </div>
    `;

    const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;

    this.stageCanvasEl = q('[data-stage-canvas]');
    this.plateSubtitleEl = q('[data-plate-subtitle]');
    this.altValueEl = q('[data-alt-val]');
    this.altStatusEl = q('[data-alt-status]');
    this.zenithSubEl = q('[data-zenith-sub]');
    this.azValueEl = q('[data-az-val]');
    this.azSubEl = q('[data-az-sub]');
    this.noonValEl = q('[data-noon-val]');
    this.shadowValEl = q('[data-shadow-val]');
    this.riseSetValEl = q('[data-riseset-val]');
    this.daylightValEl = q('[data-daylight-val]');
    this.declValEl = q('[data-decl-val]');
    this.irradValEl = q('[data-irrad-val]');

    this.latSlider = q<HTMLInputElement>('[data-lat-slider]');
    this.latReadoutEl = q('[data-lat-readout]');
    this.daySlider = q<HTMLInputElement>('[data-day-slider]');
    this.dayReadoutEl = q('[data-day-readout]');
    this.hourSlider = q<HTMLInputElement>('[data-hour-slider]');
    this.hourReadoutEl = q('[data-hour-readout]');
    this.daylightBarFill = q('[data-daylight-fill]');
    this.playDayBtn = q<HTMLButtonElement>('[data-play-day]');
    this.playYearBtn = q<HTMLButtonElement>('[data-play-year]');
    this.daytimeCheckbox = q<HTMLInputElement>('[data-daytime-only]');

    this.layerBtns = {
      protractor: q<HTMLButtonElement>('[data-layer="protractor"]'),
      band: q<HTMLButtonElement>('[data-layer="band"]'),
      analemma: q<HTMLButtonElement>('[data-layer="analemma"]'),
    };

    // Populate latitude presets
    const latPresetGrid = q('[data-lat-presets]');
    for (const preset of LATITUDE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.innerHTML = `
        <span class="chip-name">${preset.name}</span>
        <span class="chip-lat">${preset.latitude === 0 ? '0°' : `${Math.abs(preset.latitude).toFixed(1)}°${preset.latitude > 0 ? 'N' : 'S'}`}</span>
      `;
      btn.addEventListener('click', () => handlers.onLatitudePreset(preset.latitude));
      latPresetGrid.appendChild(btn);
      this.latButtons.set(preset.id, btn);
    }

    // Populate 4 solar terms
    const termGrid = q('[data-term-grid]');
    for (const term of SOLAR_TERMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'term-btn';
      btn.innerHTML = `
        <span class="term-top">
          <span class="dot" style="background: ${term.colorToken}"></span>
          <span>${term.name}</span>
        </span>
        <span class="term-date">${term.dateLabel}</span>
      `;
      btn.addEventListener('click', () => handlers.onSolarTermSelect(term.dayOfYear));
      termGrid.appendChild(btn);
      this.termButtons.set(term.id, btn);
    }

    // Bind camera preset buttons
    root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      const preset = btn.dataset.cam as CameraPreset;
      this.cameraButtons.set(preset, btn);
      btn.addEventListener('click', () => handlers.onCameraPreset(preset));
    });

    // Bind subject buttons
    root.querySelectorAll<HTMLButtonElement>('[data-subject]').forEach((btn) => {
      const mode = btn.dataset.subject as SubjectMode;
      this.subjectButtons.set(mode, btn);
      btn.addEventListener('click', () => handlers.onSubjectMode(mode));
    });

    // Bind speed buttons
    root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      const speed = Number(btn.dataset.speed);
      this.speedButtons.set(speed, btn);
      btn.addEventListener('click', () => handlers.onSpeedChange(speed));
    });

    // Bind layer toggles
    (['protractor', 'band', 'analemma'] as const).forEach((key) => {
      this.layerBtns[key].addEventListener('click', () => handlers.onToggleLayer(key));
    });

    // Sliders & transport controls
    this.latSlider.addEventListener('input', () => handlers.onLatitudeInput(Number(this.latSlider.value)));
    this.daySlider.addEventListener('input', () => handlers.onDayInput(Number(this.daySlider.value)));
    this.hourSlider.addEventListener('input', () => handlers.onHourInput(Number(this.hourSlider.value)));
    q('[data-jump-noon]').addEventListener('click', () => handlers.onJumpNoon());
    this.playDayBtn.addEventListener('click', () => handlers.onTogglePlay('day'));
    this.playYearBtn.addEventListener('click', () => handlers.onTogglePlay('year'));
    this.daytimeCheckbox.addEventListener('change', () =>
      handlers.onDaytimeOnlyToggle(this.daytimeCheckbox.checked)
    );

    // Interactive 2D altitude chart
    this.altitudeChart = new AltitudeChart(q('[data-alt-chart]'), {
      onScrubHour: (hour) => handlers.onHourInput(hour),
    });
  }

  public render(state: AppState, pos: SolarPosition): void {
    const summary = computeDaySummary(state.latitude, state.dayOfYear);
    const dateInfo = dayOfYearToDate(state.dayOfYear);

    const matchedPreset = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - state.latitude) < 0.35);
    const parts = [
      ...(matchedPreset ? [matchedPreset.name] : []),
      formatLatitudeZh(state.latitude),
      dateInfo.labelZh,
      formatSolarTime(state.solarHour),
    ];
    this.plateSubtitleEl.textContent = parts.join(' · ');

    // Primary Hero Metrics
    this.altValueEl.textContent = `${pos.altitudeDeg.toFixed(1)}°`;
    this.zenithSubEl.textContent = `天顶角 ${pos.zenithDeg.toFixed(1)}°`;
    this.azValueEl.textContent = `${pos.azimuthDeg.toFixed(1)}°`;
    this.azSubEl.textContent = pos.azimuthLabelZh;

    // Show status pill only for boundary states (polar day/night or below horizon)
    if (summary.polarState === 'polar-day') {
      this.altStatusEl.textContent = '极昼';
      this.altStatusEl.className = 'status-pill polar-day';
      this.altStatusEl.hidden = false;
    } else if (summary.polarState === 'polar-night') {
      this.altStatusEl.textContent = '极夜';
      this.altStatusEl.className = 'status-pill night';
      this.altStatusEl.hidden = false;
    } else if (!pos.isDaylight) {
      this.altStatusEl.textContent = '地平线下';
      this.altStatusEl.className = 'status-pill night';
      this.altStatusEl.hidden = false;
    } else {
      this.altStatusEl.hidden = true;
    }

    // Precision Telemetry Grid
    this.noonValEl.textContent = `${summary.noonAltitudeDeg.toFixed(1)}°`;
    this.shadowValEl.textContent =
      pos.shadowRatio !== null
        ? `${pos.shadowRatio.toFixed(2)}×`
        : pos.isDaylight
          ? '> 115×'
          : '--';

    if (summary.polarState === 'polar-day') {
      this.riseSetValEl.textContent = '全天不落';
    } else if (summary.polarState === 'polar-night') {
      this.riseSetValEl.textContent = '全天未升';
    } else if (summary.sunriseHour !== null && summary.sunsetHour !== null) {
      this.riseSetValEl.textContent = `${formatSolarTime(summary.sunriseHour)} / ${formatSolarTime(summary.sunsetHour)}`;
    } else {
      this.riseSetValEl.textContent = '--';
    }

    this.daylightValEl.textContent = formatDurationHours(summary.daylightHours);
    const declSign = pos.declinationDeg >= 0 ? '+' : '';
    this.declValEl.textContent = `${declSign}${pos.declinationDeg.toFixed(1)}°`;
    this.irradValEl.textContent = pos.isDaylight
      ? `${Math.round(pos.clearSkyIrradiance * 100)}%`
      : '0%';

    // Sliders & readouts
    this.latSlider.value = state.latitude.toFixed(1);
    this.latReadoutEl.textContent = formatLatitudeZh(state.latitude);
    this.daySlider.value = String(Math.round(state.dayOfYear));
    this.dayReadoutEl.textContent = dateInfo.labelZh;
    this.hourSlider.value = state.solarHour.toFixed(2);
    this.hourReadoutEl.textContent = formatSolarTime(state.solarHour);

    // Daylight band indicator along time slider track
    if (summary.polarState === 'polar-day') {
      this.daylightBarFill.style.left = '0%';
      this.daylightBarFill.style.width = '100%';
    } else if (summary.polarState === 'polar-night') {
      this.daylightBarFill.style.left = '0%';
      this.daylightBarFill.style.width = '0%';
    } else if (summary.sunriseHour !== null && summary.sunsetHour !== null) {
      const leftPct = (summary.sunriseHour / 24) * 100;
      const widthPct = ((summary.sunsetHour - summary.sunriseHour) / 24) * 100;
      this.daylightBarFill.style.left = `${leftPct}%`;
      this.daylightBarFill.style.width = `${Math.max(0, widthPct)}%`;
    }

    // Active chip states
    for (const preset of LATITUDE_PRESETS) {
      const btn = this.latButtons.get(preset.id);
      if (btn) btn.classList.toggle('is-active', Math.abs(preset.latitude - state.latitude) < 0.35);
    }

    for (const term of SOLAR_TERMS) {
      const btn = this.termButtons.get(term.id);
      if (btn) btn.classList.toggle('is-active', Math.abs(term.dayOfYear - state.dayOfYear) <= 1.2);
    }

    this.cameraButtons.forEach((btn, key) =>
      btn.classList.toggle('is-active', key === state.cameraPreset)
    );
    this.subjectButtons.forEach((btn, key) =>
      btn.classList.toggle('is-active', key === state.subjectMode)
    );
    this.speedButtons.forEach((btn, key) =>
      btn.classList.toggle('is-active', key === state.playSpeed)
    );

    this.layerBtns.protractor.classList.toggle('is-on', state.showProtractor);
    this.layerBtns.band.classList.toggle('is-on', state.showSolarBand);
    this.layerBtns.analemma.classList.toggle('is-on', state.showAnalemma);

    // Playback button states
    this.playDayBtn.classList.toggle('is-playing', state.playMode === 'day');
    this.playDayBtn.textContent = state.playMode === 'day' ? '❚❚ 日播放' : '▶ 日播放';
    this.playYearBtn.classList.toggle('is-playing', state.playMode === 'year');
    this.playYearBtn.textContent = state.playMode === 'year' ? '❚❚ 年播放' : '▶ 年播放';
    this.daytimeCheckbox.checked = state.daytimeOnlyLoop;

    // Synchronized 2D elevation curve
    this.altitudeChart.update(state.latitude, state.dayOfYear, state.solarHour);
  }
}
