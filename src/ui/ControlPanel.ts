import {
  computeDaySummary,
  dayOfYearToDate,
  formatDurationHours,
  formatLatitudeZh,
  formatSolarTime,
  type SolarPosition,
} from '../solar/astronomy';
import {
  searchLocalCities,
  searchRemoteCities,
  type WorldCity,
} from '../solar/cities';
import {
  DAY_SNAP_RADIUS_DAYS,
  LATITUDE_PRESETS,
  LATITUDE_SNAP_RADIUS_DEG,
  NOON_SNAP_RADIUS_HOURS,
  snapToDetent,
  SOLAR_TERMS,
  type LatitudeDetent,
} from '../solar/presets';
import type { CameraPreset, SubjectMode } from '../scene/HeliodonScene';
import { AltitudeChart } from './AltitudeChart';

export type PlayMode = 'idle' | 'day' | 'year';

export interface AppState {
  latitude: number;
  locationName: string | null;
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
  onLatitudeInput: (lat: number, snappedName: string | null) => void;
  onLatitudePreset: (preset: LatitudeDetent) => void;
  onCitySelect: (city: WorldCity) => void;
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

function triggerHapticDetent(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(6);
  }
}

/** Exact CSS left position aligning with native range thumb center (thumb width = 16px). */
function thumbAlignedLeft(fraction: number): string {
  return `calc(8px + (100% - 16px) * ${fraction.toFixed(5)})`;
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

  // Detent visuals & snap tracking (pointer drag snaps; keyboard arrows fine-step)
  private latPointerActive = false;
  private dayPointerActive = false;
  private hourPointerActive = false;
  private lastLatSnapId: string | null = null;
  private lastDaySnapId: string | null = null;
  private lastHourSnapped = false;

  private latDetentNotches: Map<string, HTMLElement> = new Map();
  private latDetentLabels: Map<string, HTMLButtonElement> = new Map();
  private dayDetentNotches: Map<string, HTMLElement> = new Map();
  private dayDetentLabels: Map<string, HTMLButtonElement> = new Map();
  private noonNotchEl!: HTMLElement;

  // City search combobox
  private workbenchEl: HTMLElement;
  private cityComboboxEl: HTMLElement;
  private cityInput: HTMLInputElement;
  private cityClearBtn: HTMLButtonElement;
  private cityListbox: HTMLElement;
  private cityResults: WorldCity[] = [];
  private activeCityIndex = -1;
  private isCityListOpen = false;
  private isSearchingRemote = false;
  private selectingCityOption = false;
  private remoteDebounceId: number | null = null;
  private remoteAbortController: AbortController | null = null;
  private revealTimerId: number | null = null;
  private blurTimerId: number | null = null;
  private debugHudEl: HTMLElement | null = null;
  private debugEvents: string[] = [];
  private debugStartMs = performance.now();

  // Interactive button sets
  private cameraButtons: Map<CameraPreset, HTMLButtonElement> = new Map();
  private subjectButtons: Map<SubjectMode, HTMLButtonElement> = new Map();
  private speedButtons: Map<number, HTMLButtonElement> = new Map();
  private playDayBtn: HTMLButtonElement;
  private playYearBtn: HTMLButtonElement;
  private daytimeCheckbox: HTMLInputElement;
  private layerBtns: Record<'protractor' | 'band' | 'analemma', HTMLButtonElement>;

  private handlers: UIHandlers;

  constructor(root: HTMLElement, handlers: UIHandlers) {
    this.handlers = handlers;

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
              <span class="section-value" data-lat-readout>北京 · 39.9° N</span>
            </div>

            <div class="slider-block">
              <div class="range-track-wrap">
                <div class="detent-notches" data-lat-notches aria-hidden="true"></div>
                <input
                  id="lat-slider"
                  type="range"
                  class="draft-range"
                  data-lat-slider
                  min="-90"
                  max="90"
                  step="0.01"
                  value="39.9"
                />
              </div>
              <div class="detent-ruler" data-lat-ruler></div>
            </div>

            <div class="city-combobox" data-city-combobox>
              <div class="city-input-wrap">
                <svg class="city-search-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.4" />
                  <path d="M10.7 10.7L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                </svg>
                <input
                  type="text"
                  class="city-input"
                  data-city-input
                  role="combobox"
                  aria-label="搜索全球城市"
                  aria-autocomplete="list"
                  aria-expanded="false"
                  aria-controls="city-listbox"
                  placeholder="搜索全球城市"
                  autocomplete="off"
                  spellcheck="false"
                />
                <button
                  type="button"
                  class="city-clear-btn"
                  data-city-clear
                  aria-label="清空搜索"
                  hidden
                >×</button>
              </div>
              <div
                id="city-listbox"
                class="city-listbox"
                data-city-listbox
                role="listbox"
                aria-label="城市列表"
                hidden
              ></div>
            </div>
          </section>

          <section class="rail-section">
            <div class="slider-block">
              <div class="slider-head">
                <label class="slider-label" for="day-slider">日期</label>
                <span class="slider-readout" data-day-readout>6月21日</span>
              </div>
              <div class="range-track-wrap">
                <div class="detent-notches" data-day-notches aria-hidden="true"></div>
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
              <div class="detent-ruler" data-day-ruler></div>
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
                <div class="detent-notches" data-hour-notches aria-hidden="true"></div>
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

    this.workbenchEl = q('.workbench');
    this.cityComboboxEl = q('[data-city-combobox]');
    this.cityInput = q<HTMLInputElement>('[data-city-input]');
    this.cityClearBtn = q<HTMLButtonElement>('[data-city-clear]');
    this.cityListbox = q('[data-city-listbox]');

    this.layerBtns = {
      protractor: q<HTMLButtonElement>('[data-layer="protractor"]'),
      band: q<HTMLButtonElement>('[data-layer="band"]'),
      analemma: q<HTMLButtonElement>('[data-layer="analemma"]'),
    };

    // Build proportional detent ticks & clickable ruler labels for Latitude, Date, and Solar Time
    this.buildLatitudeDetents(q('[data-lat-notches]'), q('[data-lat-ruler]'));
    this.buildDayDetents(q('[data-day-notches]'), q('[data-day-ruler]'));
    this.buildHourNoonNotch(q('[data-hour-notches]'));

    // Optional read-only diagnostic overlay gated behind ?debug=search
    this.initSearchDebugHud();

    // Bind searchable world city combobox
    this.bindCitySearch();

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

    // Bind sliders with magnetic detent snapping on pointer drag (keyboard arrows stay precise)
    this.bindMagneticSliders();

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

  private buildLatitudeDetents(notchesEl: HTMLElement, rulerEl: HTMLElement): void {
    for (const preset of LATITUDE_PRESETS) {
      const frac = (preset.latitude + 90) / 180;
      const pos = thumbAlignedLeft(frac);

      const notch = document.createElement('span');
      notch.className = 'detent-notch';
      notch.style.left = pos;
      notchesEl.appendChild(notch);
      this.latDetentNotches.set(preset.id, notch);

      const labelBtn = document.createElement('button');
      labelBtn.type = 'button';
      labelBtn.className = 'detent-label';
      if (frac <= 0.01) labelBtn.classList.add('align-start');
      else if (frac >= 0.99) labelBtn.classList.add('align-end');
      labelBtn.style.left = pos;
      labelBtn.textContent = preset.shortLabel;
      labelBtn.addEventListener('click', () => {
        this.closeCityList('lat-detent');
        this.handlers.onLatitudePreset(preset);
      });
      rulerEl.appendChild(labelBtn);
      this.latDetentLabels.set(preset.id, labelBtn);
    }
  }

  private buildDayDetents(notchesEl: HTMLElement, rulerEl: HTMLElement): void {
    // Subtle Jan 1 origin label at 0%
    const janLabel = document.createElement('span');
    janLabel.className = 'detent-static align-start';
    janLabel.style.left = thumbAlignedLeft(0);
    janLabel.textContent = '1月';
    rulerEl.appendChild(janLabel);

    for (const term of SOLAR_TERMS) {
      const frac = (term.dayOfYear - 1) / 364;
      const pos = thumbAlignedLeft(frac);

      const notch = document.createElement('span');
      notch.className = 'detent-notch';
      notch.style.left = pos;
      notch.style.setProperty('--notch-color', term.colorToken);
      notchesEl.appendChild(notch);
      this.dayDetentNotches.set(term.id, notch);

      const labelBtn = document.createElement('button');
      labelBtn.type = 'button';
      labelBtn.className = 'detent-label';
      if (frac >= 0.94) labelBtn.classList.add('align-end');
      labelBtn.style.left = pos;
      labelBtn.style.setProperty('--notch-color', term.colorToken);
      labelBtn.innerHTML = `<span class="detent-dot" style="background: ${term.colorToken}"></span>${term.name}`;
      labelBtn.addEventListener('click', () => this.handlers.onSolarTermSelect(term.dayOfYear));
      rulerEl.appendChild(labelBtn);
      this.dayDetentLabels.set(term.id, labelBtn);
    }
  }

  private buildHourNoonNotch(notchesEl: HTMLElement): void {
    const notch = document.createElement('span');
    notch.className = 'detent-notch';
    notch.style.left = thumbAlignedLeft(0.5);
    notchesEl.appendChild(notch);
    this.noonNotchEl = notch;
  }

  private bindMagneticSliders(): void {
    // Latitude slider: magnetic detent on pointer drag
    const endLatPointer = () => {
      this.latPointerActive = false;
    };
    this.latSlider.addEventListener('pointerdown', () => {
      this.latPointerActive = true;
    });
    this.latSlider.addEventListener('pointerup', endLatPointer);
    this.latSlider.addEventListener('pointercancel', endLatPointer);
    this.latSlider.addEventListener('keydown', () => {
      this.latPointerActive = false;
    });
    this.latSlider.addEventListener('input', () => {
      const raw = Number(this.latSlider.value);
      if (this.latPointerActive) {
        const res = snapToDetent(
          raw,
          LATITUDE_PRESETS,
          (p) => p.latitude,
          LATITUDE_SNAP_RADIUS_DEG
        );
        if (res.snapped) {
          this.latSlider.value = String(res.value);
          if (this.lastLatSnapId !== res.snapped.id) {
            this.lastLatSnapId = res.snapped.id;
            triggerHapticDetent();
          }
          this.handlers.onLatitudeInput(res.value, res.snapped.name);
          return;
        }
      }
      this.lastLatSnapId = null;
      this.handlers.onLatitudeInput(Number(raw.toFixed(1)), null);
    });

    // Date slider: magnetic detent on solar terms during pointer drag
    const endDayPointer = () => {
      this.dayPointerActive = false;
    };
    this.daySlider.addEventListener('pointerdown', () => {
      this.dayPointerActive = true;
    });
    this.daySlider.addEventListener('pointerup', endDayPointer);
    this.daySlider.addEventListener('pointercancel', endDayPointer);
    this.daySlider.addEventListener('keydown', () => {
      this.dayPointerActive = false;
    });
    this.daySlider.addEventListener('input', () => {
      const raw = Number(this.daySlider.value);
      if (this.dayPointerActive) {
        const res = snapToDetent(raw, SOLAR_TERMS, (t) => t.dayOfYear, DAY_SNAP_RADIUS_DAYS);
        if (res.snapped) {
          this.daySlider.value = String(res.value);
          if (this.lastDaySnapId !== res.snapped.id) {
            this.lastDaySnapId = res.snapped.id;
            triggerHapticDetent();
          }
          this.handlers.onDayInput(res.value);
          return;
        }
      }
      this.lastDaySnapId = null;
      this.handlers.onDayInput(raw);
    });

    // Time slider: subtle magnetic detent at Solar Noon (12:00) during pointer drag
    const endHourPointer = () => {
      this.hourPointerActive = false;
    };
    this.hourSlider.addEventListener('pointerdown', () => {
      this.hourPointerActive = true;
    });
    this.hourSlider.addEventListener('pointerup', endHourPointer);
    this.hourSlider.addEventListener('pointercancel', endHourPointer);
    this.hourSlider.addEventListener('keydown', () => {
      this.hourPointerActive = false;
    });
    this.hourSlider.addEventListener('input', () => {
      const raw = Number(this.hourSlider.value);
      if (this.hourPointerActive && Math.abs(raw - 12) <= NOON_SNAP_RADIUS_HOURS) {
        this.hourSlider.value = '12';
        if (!this.lastHourSnapped) {
          this.lastHourSnapped = true;
          triggerHapticDetent();
        }
        this.handlers.onHourInput(12);
        return;
      }
      this.lastHourSnapped = false;
      this.handlers.onHourInput(raw);
    });
  }

  private initSearchDebugHud(): void {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') !== 'search') return;

    const hud = document.createElement('div');
    hud.setAttribute('aria-hidden', 'true');
    hud.style.cssText =
      'position:fixed;top:4px;left:4px;right:4px;z-index:9999;pointer-events:none;' +
      'background:rgba(28,23,17,0.92);color:#f6f1e5;font:10.5px/1.35 ui-monospace,Menlo,monospace;' +
      'padding:6px 8px;border-radius:4px;white-space:pre-wrap;word-break:break-all;';
    document.body.appendChild(hud);
    this.debugHudEl = hud;

    window.addEventListener('error', (e) => this.logDebug(`ERR:${e.message}`));
    window.addEventListener('unhandledrejection', (e) =>
      this.logDebug(`REJ:${String(e.reason).slice(0, 60)}`)
    );
    this.logDebug('init');
  }

  private logDebug(event: string): void {
    if (!this.debugHudEl) return;
    const dt = Math.round(performance.now() - this.debugStartMs);
    this.debugEvents.push(`+${dt}ms ${event}`);
    if (this.debugEvents.length > 8) this.debugEvents.shift();
    this.renderDebugHud();
    window.setTimeout(() => this.renderDebugHud(), 420);
  }

  private renderDebugHud(): void {
    if (!this.debugHudEl) return;
    const cs = window.getComputedStyle(this.cityListbox);
    const lb = this.cityListbox.getBoundingClientRect();
    const inp = this.cityInput.getBoundingClientRect();
    const vv = window.visualViewport;
    const line1 =
      `probe=v1 open=${this.isCityListOpen} hid=${this.cityListbox.hidden} ` +
      `ch=${this.cityListbox.children.length} act=${document.activeElement === this.cityInput} ` +
      `wb=${this.workbenchEl.classList.contains('is-mobile-search-open')}`;
    const line2 =
      `disp=${cs.display} lb=${Math.round(lb.top)}..${Math.round(lb.bottom)}(${Math.round(lb.height)}) ` +
      `in=${Math.round(inp.top)}..${Math.round(inp.bottom)} sy=${Math.round(window.scrollY)} ` +
      `vv=${Math.round(vv?.height ?? 0)}@${Math.round(vv?.offsetTop ?? 0)}`;
    this.debugHudEl.textContent = `${line1}\n${line2}\n${this.debugEvents.join('\n')}`;
  }

  private bindCitySearch(): void {
    const revealDropdown = (source: string) => {
      if (this.blurTimerId !== null) {
        window.clearTimeout(this.blurTimerId);
        this.blurTimerId = null;
      }
      this.logDebug(`reveal(${source})`);
      this.openCityList();
      this.refreshCityResults(this.cityInput.value);
      this.scheduleMobileListReveal();
    };

    this.cityInput.addEventListener('touchstart', () => this.logDebug('in.touchstart'), {
      passive: true,
    });
    this.cityInput.addEventListener('focus', () => revealDropdown('focus'));

    this.cityInput.addEventListener('click', () => {
      this.logDebug(`in.click(open=${this.isCityListOpen})`);
      if (!this.isCityListOpen) {
        revealDropdown('click');
      } else {
        this.ensureCityListVisible();
      }
    });

    this.cityInput.addEventListener('blur', () => {
      this.logDebug('in.blur');
      if (this.blurTimerId !== null) window.clearTimeout(this.blurTimerId);
      // Delay slightly so touch/click selection on an option finishes before closing
      this.blurTimerId = window.setTimeout(() => {
        this.blurTimerId = null;
        if (!this.selectingCityOption && document.activeElement !== this.cityInput) {
          this.closeCityList('blur-timer');
        }
      }, 160);
    });

    // Re-position dropdown on iOS/Android soft-keyboard slide-up (visualViewport resize)
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        this.logDebug(
          `vv.resize(${Math.round(window.visualViewport?.height ?? 0)}@${Math.round(window.visualViewport?.offsetTop ?? 0)})`
        );
        if (this.isCityListOpen && document.activeElement === this.cityInput) {
          this.ensureCityListVisible();
        }
      });
    }

    this.cityInput.addEventListener('input', () => {
      const query = this.cityInput.value;
      this.cityClearBtn.hidden = query.length === 0;
      this.openCityList();
      this.refreshCityResults(query);
      this.ensureCityListVisible();
    });

    this.cityInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!this.isCityListOpen) {
          this.openCityList();
          this.refreshCityResults(this.cityInput.value);
          return;
        }
        if (this.cityResults.length > 0) {
          this.activeCityIndex = (this.activeCityIndex + 1) % this.cityResults.length;
          this.renderCityOptions();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.cityResults.length > 0) {
          this.activeCityIndex =
            (this.activeCityIndex - 1 + this.cityResults.length) % this.cityResults.length;
          this.renderCityOptions();
        }
      } else if (e.key === 'Enter') {
        if (this.isCityListOpen && this.cityResults.length > 0) {
          e.preventDefault();
          const idx = this.activeCityIndex >= 0 ? this.activeCityIndex : 0;
          const chosen = this.cityResults[idx];
          if (chosen) this.selectCity(chosen);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeCityList('escape');
        this.cityInput.blur();
      }
    });

    this.cityClearBtn.addEventListener('click', () => {
      this.cityInput.value = '';
      this.cityClearBtn.hidden = true;
      this.cityInput.focus();
      this.refreshCityResults('');
    });

    document.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      const inBox = target ? this.cityComboboxEl.contains(target) : false;
      this.logDebug(
        `doc.pdown(${target?.tagName ?? '?'}.${String(target?.className ?? '').slice(0, 12)} in=${inBox} open=${this.isCityListOpen})`
      );
      if (!this.isCityListOpen) return;
      if (!inBox) {
        this.closeCityList('outside-pointerdown');
      }
    });
  }

  private openCityList(): void {
    this.isCityListOpen = true;
    this.cityListbox.hidden = false;
    this.cityInput.setAttribute('aria-expanded', 'true');
    if (window.innerWidth <= 960) {
      this.workbenchEl.classList.add('is-mobile-search-open');
    }
    this.logDebug('open()');
  }

  private closeCityList(reason = 'unknown'): void {
    this.isCityListOpen = false;
    this.cityListbox.hidden = true;
    this.cityListbox.style.maxHeight = '';
    this.cityInput.setAttribute('aria-expanded', 'false');
    this.workbenchEl.classList.remove('is-mobile-search-open');
    this.activeCityIndex = -1;
    if (this.revealTimerId !== null) {
      window.clearTimeout(this.revealTimerId);
      this.revealTimerId = null;
    }
    this.cancelRemoteSearch();
    this.logDebug(`close(${reason})`);
  }

  private scheduleMobileListReveal(): void {
    if (window.innerWidth > 960) return;
    requestAnimationFrame(() => this.ensureCityListVisible());
    if (this.revealTimerId !== null) window.clearTimeout(this.revealTimerId);
    // Run again after iOS soft-keyboard animation settles (~300ms)
    this.revealTimerId = window.setTimeout(() => {
      this.revealTimerId = null;
      if (this.isCityListOpen && document.activeElement === this.cityInput) {
        this.ensureCityListVisible();
      }
    }, 320);
  }

  private ensureCityListVisible(): void {
    if (!this.isCityListOpen) return;
    if (window.innerWidth > 960) {
      this.cityListbox.style.maxHeight = '';
      return;
    }

    const vv = window.visualViewport;
    const vvHeight = vv?.height ?? window.innerHeight;
    const vvTop = vv?.offsetTop ?? 0;

    // First try scrolling the Latitude section to the top so slider + search + list stay visible
    const section = this.cityComboboxEl.closest('.rail-section') as HTMLElement | null;
    const sectionTarget = section ?? this.cityComboboxEl;
    const sectionRect = sectionTarget.getBoundingClientRect();
    const desiredSectionTop = vvTop + 8;
    if (sectionRect.top > desiredSectionTop + 12 || sectionRect.top < vvTop) {
      window.scrollBy({ top: sectionRect.top - desiredSectionTop, behavior: 'auto' });
    }

    // If remaining space below input above the soft keyboard is tight (e.g. shorter phones),
    // scroll the search box itself closer to the top of the visual viewport.
    let inputRect = this.cityInput.getBoundingClientRect();
    let availableBelow = Math.floor(vvTop + vvHeight - inputRect.bottom - 12);
    if (availableBelow < 168) {
      const desiredInputTop = vvTop + 12;
      if (inputRect.top > desiredInputTop + 4) {
        window.scrollBy({ top: inputRect.top - desiredInputTop, behavior: 'auto' });
        inputRect = this.cityInput.getBoundingClientRect();
        availableBelow = Math.floor(vvTop + vvHeight - inputRect.bottom - 12);
      }
    }

    this.cityListbox.style.maxHeight = `${Math.max(132, Math.min(236, availableBelow))}px`;
  }

  private cancelRemoteSearch(): void {
    if (this.remoteDebounceId !== null) {
      window.clearTimeout(this.remoteDebounceId);
      this.remoteDebounceId = null;
    }
    if (this.remoteAbortController) {
      this.remoteAbortController.abort();
      this.remoteAbortController = null;
    }
    this.isSearchingRemote = false;
  }

  private refreshCityResults(rawQuery: string): void {
    this.cancelRemoteSearch();
    const query = rawQuery.trim();
    const local = searchLocalCities(query, 10);
    this.cityResults = local;
    this.activeCityIndex = local.length > 0 ? 0 : -1;

    const hasExactLocal = local.some(
      (c) =>
        c.nameZh.toLowerCase() === query.toLowerCase() ||
        c.nameEn.toLowerCase() === query.toLowerCase()
    );
    if (query.length >= 2 && !hasExactLocal && local.length < 3) {
      this.isSearchingRemote = true;
      this.renderCityOptions();

      this.remoteDebounceId = window.setTimeout(async () => {
        const controller = new AbortController();
        this.remoteAbortController = controller;
        try {
          const remote = await searchRemoteCities(query, controller.signal);
          if (controller.signal.aborted) return;

          const merged = [...local];
          for (const rc of remote) {
            const dup = merged.some(
              (lc) =>
                (lc.nameZh.toLowerCase() === rc.nameZh.toLowerCase() ||
                  lc.nameEn.toLowerCase() === rc.nameEn.toLowerCase()) &&
                Math.abs(lc.lat - rc.lat) < 0.35
            );
            if (!dup) merged.push(rc);
          }
          this.cityResults = merged.slice(0, 10);
          this.activeCityIndex = this.cityResults.length > 0 ? 0 : -1;
        } catch {
          // Offline or aborted: keep local results silently
        } finally {
          if (!controller.signal.aborted) {
            this.isSearchingRemote = false;
            this.renderCityOptions();
          }
        }
      }, 260);
    } else {
      this.isSearchingRemote = false;
      this.renderCityOptions();
    }
  }

  private selectCity(city: WorldCity): void {
    this.selectingCityOption = false;
    this.cityInput.value = '';
    this.cityClearBtn.hidden = true;
    this.closeCityList('select');
    this.cityInput.blur();
    this.handlers.onCitySelect(city);
  }

  private renderCityOptions(): void {
    this.cityListbox.innerHTML = '';

    if (this.cityResults.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'city-empty';
      empty.textContent = this.isSearchingRemote ? '检索中...' : '无匹配城市';
      this.cityListbox.appendChild(empty);
      return;
    }

    this.cityResults.forEach((city, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-option';
      if (idx === this.activeCityIndex) {
        btn.classList.add('is-highlighted');
      }
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === this.activeCityIndex));

      const left = document.createElement('span');
      left.className = 'city-option-main';

      const name = document.createElement('span');
      name.className = 'city-option-name';
      name.textContent = city.nameZh;
      left.appendChild(name);

      if (city.countryZh) {
        const meta = document.createElement('span');
        meta.className = 'city-option-country';
        meta.textContent = city.countryZh;
        left.appendChild(meta);
      }

      const lat = document.createElement('span');
      lat.className = 'city-option-lat';
      lat.textContent = formatLatitudeZh(city.lat);

      btn.append(left, lat);

      btn.addEventListener('pointerdown', (e) => {
        this.selectingCityOption = true;
        e.preventDefault();
      });
      btn.addEventListener('pointerup', () => {
        window.setTimeout(() => {
          this.selectingCityOption = false;
        }, 0);
      });
      btn.addEventListener('pointercancel', () => {
        this.selectingCityOption = false;
      });
      btn.addEventListener('click', () => this.selectCity(city));
      btn.addEventListener('pointerenter', () => {
        this.activeCityIndex = idx;
        this.cityListbox.querySelectorAll('.city-option').forEach((el, i) => {
          el.classList.toggle('is-highlighted', i === idx);
          el.setAttribute('aria-selected', String(i === idx));
        });
      });

      this.cityListbox.appendChild(btn);
    });

    if (this.isSearchingRemote) {
      const loading = document.createElement('div');
      loading.className = 'city-empty';
      loading.textContent = '检索更多城市...';
      this.cityListbox.appendChild(loading);
    }
  }

  public render(state: AppState, pos: SolarPosition): void {
    const summary = computeDaySummary(state.latitude, state.dayOfYear);
    const dateInfo = dayOfYearToDate(state.dayOfYear);

    const matchedLat = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - state.latitude) < 0.08);
    const matchedTerm = SOLAR_TERMS.find((t) => Math.abs(t.dayOfYear - state.dayOfYear) <= 0.6);
    const isNoon = Math.abs(state.solarHour - 12) < 0.04;

    const activeLabel = state.locationName ?? matchedLat?.name ?? null;
    const latStr = formatLatitudeZh(state.latitude);

    const subtitleParts = [
      ...(activeLabel ? [activeLabel] : []),
      latStr,
      matchedTerm ? `${matchedTerm.name} · ${dateInfo.labelZh}` : dateInfo.labelZh,
      formatSolarTime(state.solarHour),
    ];
    this.plateSubtitleEl.textContent = subtitleParts.join(' · ');

    // Primary Hero Metrics
    this.altValueEl.textContent = `${pos.altitudeDeg.toFixed(1)}°`;
    this.zenithSubEl.textContent = `天顶角 ${pos.zenithDeg.toFixed(1)}°`;
    this.azValueEl.textContent = `${pos.azimuthDeg.toFixed(1)}°`;
    this.azSubEl.textContent = pos.azimuthLabelZh;

    // Show status pill only for boundary states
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
    this.latSlider.value = state.latitude.toFixed(2);
    this.latSlider.classList.toggle('is-snapped', Boolean(matchedLat));
    this.latReadoutEl.textContent = activeLabel ? `${activeLabel} · ${latStr}` : latStr;

    this.daySlider.value = String(Math.round(state.dayOfYear));
    this.daySlider.classList.toggle('is-snapped', Boolean(matchedTerm));
    this.dayReadoutEl.textContent = matchedTerm
      ? `${matchedTerm.name} · ${dateInfo.labelZh}`
      : dateInfo.labelZh;

    this.hourSlider.value = state.solarHour.toFixed(2);
    this.hourSlider.classList.toggle('is-snapped', isNoon);
    this.hourReadoutEl.textContent = formatSolarTime(state.solarHour);

    // Highlight snapped detent notches & ruler labels
    for (const preset of LATITUDE_PRESETS) {
      const active = matchedLat?.id === preset.id;
      this.latDetentNotches.get(preset.id)?.classList.toggle('is-active', active);
      this.latDetentLabels.get(preset.id)?.classList.toggle('is-active', active);
    }

    for (const term of SOLAR_TERMS) {
      const active = matchedTerm?.id === term.id;
      this.dayDetentNotches.get(term.id)?.classList.toggle('is-active', active);
      this.dayDetentLabels.get(term.id)?.classList.toggle('is-active', active);
    }

    this.noonNotchEl.classList.toggle('is-active', isNoon);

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
