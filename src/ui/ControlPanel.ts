import {
  computeDaySummary,
  dayOfYearToDate,
  daysInYear,
  formatDurationHours,
  formatLatitudeZh,
  formatSolarTime,
  getCurrentYear,
  getDefaultTimeZone,
  hoursToHM,
  isValidTimeZone,
  solarHourToLocalClock,
  type SolarPosition,
} from '../solar/astronomy';
import {
  searchLocalCities,
  searchRemoteCities,
  type WorldCity,
} from '../solar/cities';
import {
  DAY_SNAP_RADIUS_DAYS,
  getSolarTermDetents,
  LATITUDE_PRESETS,
  LATITUDE_SNAP_RADIUS_DEG,
  NOON_SNAP_RADIUS_HOURS,
  snapToDetent,
  type LatitudeDetent,
  type SolarTermDetent,
} from '../solar/presets';
import type { CameraPreset, SubjectMode } from '../scene/HeliodonScene';
import { AltitudeChart } from './AltitudeChart';
import { DateCalendarPopover } from './DateCalendarPopover';
import { TimeWheelPopover } from './TimeWheelPopover';

export type PlayMode = 'idle' | 'day' | 'year';

export interface AppState {
  year: number;
  latitude: number;
  longitude: number | null;
  timeZone: string | null;
  locationName: string | null;
  dayOfYear: number;
  solarHour: number;
  /** Fixed Mean Solar Time (clock-time anchor) so changing date moves the sun along a stationary analemma */
  meanSolarHour: number;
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
  onLocateMe: () => void;
  onDayInput: (day: number) => void;
  onDateSelect: (year: number, month: number, day: number) => void;
  onSolarTermSelect: (day: number) => void;
  onHourInput: (hour: number) => void;
  onLocalHourInput: (localHour: number) => void;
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

/** Exact CSS left position aligning with native range thumb center (capsule thumb width = 22px). */
function thumbAlignedLeft(fraction: number): string {
  return `calc(11px + (100% - 22px) * ${fraction.toFixed(5)})`;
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

  // Sliders & precision readouts
  private latSlider: HTMLInputElement;
  private latReadoutEl: HTMLElement;
  private daySlider: HTMLInputElement;
  private dateBtn: HTMLButtonElement;
  private termTagEl: HTMLElement;
  private termDotEl: HTMLElement;
  private termNameEl: HTMLElement;
  private dayNotchesEl: HTMLElement;
  private dayRulerEl: HTMLElement;
  private hourSlider: HTMLInputElement;
  private solarTimeBtn: HTMLButtonElement;
  private localClockRowEl: HTMLElement;
  private localTimeBtn: HTMLButtonElement;
  private localClockShiftEl: HTMLElement;
  private localClockOffsetEl: HTMLElement;
  private daylightBarFill: HTMLElement;
  private dateCalendar: DateCalendarPopover;
  private timeWheel: TimeWheelPopover;
  private lastDateState = { year: 2026, month: 12, day: 28, timeZone: 'Asia/Shanghai' };
  private lastSolarHM = { hh: 10, mm: 30 };
  private lastLocalHM = { hh: 10, mm: 46, offset: 'UTC+8' };

  // Dynamic year + timezone solar term state
  private currentSolarTerms: SolarTermDetent[] = [];
  private lastTermsKey = '';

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

  // Desktop inline combobox + Mobile top-pinned search sheet + GPS locate trigger
  private cityComboboxEl: HTMLElement;
  private cityInput: HTMLInputElement;
  private cityClearBtn: HTMLButtonElement;
  private cityListbox: HTMLElement;
  private cityLocateBtn: HTMLButtonElement;
  private mobileTriggerBtn: HTMLButtonElement;
  private citySheetEl: HTMLElement;
  private sheetInput: HTMLInputElement;
  private sheetClearBtn: HTMLButtonElement;
  private sheetCancelBtn: HTMLButtonElement;
  private sheetListEl: HTMLElement;

  private cityResults: WorldCity[] = [];
  private activeCityIndex = -1;
  private isCityListOpen = false;
  private isSheetOpen = false;
  private isSearchingRemote = false;
  private remoteDebounceId: number | null = null;
  private remoteAbortController: AbortController | null = null;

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
              <button type="button" class="layer-toggle is-on" data-layer="protractor">
                <span class="layer-dot" style="--dot-color: var(--accent-sun)"></span>测角扇面
              </button>
              <button type="button" class="layer-toggle is-on" data-layer="band">
                <span class="layer-dot" style="--dot-color: #e89c46"></span>扫掠带
              </button>
              <button type="button" class="layer-toggle is-on" data-layer="analemma">
                <span class="layer-dot" style="--dot-color: #5b687c"></span>日行迹
              </button>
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
              <div class="city-search-row">
                <button
                  type="button"
                  class="city-trigger-mobile"
                  data-city-mobile-trigger
                  aria-haspopup="dialog"
                >
                  <svg class="city-search-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.4" />
                    <path d="M10.7 10.7L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                  </svg>
                  <span>搜索全球城市</span>
                </button>

                <div class="city-input-wrap city-desktop-only">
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

                <button
                  type="button"
                  class="city-locate-btn"
                  data-city-locate
                  aria-label="定位当前城市与时间"
                  title="定位当前城市与时间"
                >
                  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M13.6 2.4L2.3 7.2L7.3 8.7L8.8 13.7L13.6 2.4Z"
                      stroke="currentColor"
                      stroke-width="1.45"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>
              </div>
              <div
                id="city-listbox"
                class="city-listbox city-desktop-only"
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
                <span class="date-readout-wrap">
                  <span class="term-tag" data-term-tag hidden>
                    <span class="detent-dot" data-term-dot></span>
                    <span data-term-name>夏至</span>
                  </span>
                  <button
                    type="button"
                    class="date-picker-trigger"
                    data-date-btn
                    aria-haspopup="dialog"
                    aria-label="选择年月日"
                  >2026/12/28</button>
                </span>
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
                  <button
                    type="button"
                    class="time-wheel-trigger is-primary"
                    data-solar-time-btn
                    aria-haspopup="dialog"
                    aria-label="滚动选择真太阳时"
                  >10:30</button>
                  <button type="button" class="inline-link-btn" data-jump-noon>正午</button>
                </span>
              </div>
              <div class="local-clock-row" data-local-clock-row hidden>
                <span class="local-clock-label">
                  当地时间<span class="local-clock-shift" data-local-clock-shift hidden></span>
                </span>
                <span class="local-clock-readout">
                  <button
                    type="button"
                    class="time-wheel-trigger is-secondary"
                    data-local-time-btn
                    aria-haspopup="dialog"
                    aria-label="滚动选择当地时间"
                  >10:46</button>
                  <span class="local-clock-offset" data-local-clock-offset>UTC+8</span>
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
                  max="1440"
                  step="1"
                  value="630"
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

      <div
        class="city-sheet"
        data-city-sheet
        role="dialog"
        aria-modal="true"
        aria-label="搜索全球城市"
        hidden
      >
        <div class="city-sheet-head">
          <div class="city-input-wrap city-sheet-input-wrap">
            <svg class="city-search-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.4" />
              <path d="M10.7 10.7L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
            </svg>
            <input
              type="search"
              enterkeyhint="search"
              class="city-input"
              data-sheet-input
              aria-label="搜索全球城市"
              placeholder="搜索全球城市"
              autocomplete="off"
              spellcheck="false"
            />
            <button
              type="button"
              class="city-clear-btn"
              data-sheet-clear
              aria-label="清空搜索"
              hidden
            >×</button>
          </div>
          <button type="button" class="city-sheet-cancel" data-sheet-cancel>取消</button>
        </div>
        <div class="city-sheet-list" data-sheet-list role="listbox" aria-label="城市列表"></div>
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
    this.dateBtn = q<HTMLButtonElement>('[data-date-btn]');
    this.termTagEl = q('[data-term-tag]');
    this.termDotEl = q('[data-term-dot]');
    this.termNameEl = q('[data-term-name]');
    this.dayNotchesEl = q('[data-day-notches]');
    this.dayRulerEl = q('[data-day-ruler]');
    this.hourSlider = q<HTMLInputElement>('[data-hour-slider]');
    this.solarTimeBtn = q<HTMLButtonElement>('[data-solar-time-btn]');
    this.localClockRowEl = q('[data-local-clock-row]');
    this.localTimeBtn = q<HTMLButtonElement>('[data-local-time-btn]');
    this.localClockShiftEl = q('[data-local-clock-shift]');
    this.localClockOffsetEl = q('[data-local-clock-offset]');
    this.daylightBarFill = q('[data-daylight-fill]');
    this.dateCalendar = new DateCalendarPopover(root);
    this.timeWheel = new TimeWheelPopover(root);

    this.dateBtn.addEventListener('click', () => {
      this.closeCityList();
      this.timeWheel.close();
      this.dateCalendar.open({
        year: this.lastDateState.year,
        month: this.lastDateState.month,
        day: this.lastDateState.day,
        timeZone: this.lastDateState.timeZone,
        anchorEl: this.dateBtn,
        onSelect: (y, m, d) => handlers.onDateSelect(y, m, d),
      });
    });

    this.solarTimeBtn.addEventListener('click', () => {
      this.closeCityList();
      this.dateCalendar.close();
      this.timeWheel.open({
        title: '真太阳时',
        hh: this.lastSolarHM.hh,
        mm: this.lastSolarHM.mm,
        anchorEl: this.solarTimeBtn,
        onChange: (hour) => handlers.onHourInput(hour),
      });
    });

    this.localTimeBtn.addEventListener('click', () => {
      this.closeCityList();
      this.dateCalendar.close();
      this.timeWheel.open({
        title: '当地时间',
        subtitle: this.lastLocalHM.offset,
        hh: this.lastLocalHM.hh,
        mm: this.lastLocalHM.mm,
        anchorEl: this.localTimeBtn,
        onChange: (localHour) => handlers.onLocalHourInput(localHour),
      });
    });
    this.playDayBtn = q<HTMLButtonElement>('[data-play-day]');
    this.playYearBtn = q<HTMLButtonElement>('[data-play-year]');
    this.daytimeCheckbox = q<HTMLInputElement>('[data-daytime-only]');

    this.cityComboboxEl = q('[data-city-combobox]');
    this.cityInput = q<HTMLInputElement>('[data-city-input]');
    this.cityClearBtn = q<HTMLButtonElement>('[data-city-clear]');
    this.cityListbox = q('[data-city-listbox]');
    this.cityLocateBtn = q<HTMLButtonElement>('[data-city-locate]');
    this.mobileTriggerBtn = q<HTMLButtonElement>('[data-city-mobile-trigger]');
    this.citySheetEl = q('[data-city-sheet]');
    this.sheetInput = q<HTMLInputElement>('[data-sheet-input]');
    this.sheetClearBtn = q<HTMLButtonElement>('[data-sheet-clear]');
    this.sheetCancelBtn = q<HTMLButtonElement>('[data-sheet-cancel]');
    this.sheetListEl = q('[data-sheet-list]');

    this.layerBtns = {
      protractor: q<HTMLButtonElement>('[data-layer="protractor"]'),
      band: q<HTMLButtonElement>('[data-layer="band"]'),
      analemma: q<HTMLButtonElement>('[data-layer="analemma"]'),
    };

    // Build proportional detent ticks & clickable ruler labels for Latitude, Date, and Solar Time
    this.buildLatitudeDetents(q('[data-lat-notches]'), q('[data-lat-ruler]'));
    this.syncDayDetents(getCurrentYear(), getDefaultTimeZone());
    this.buildHourNoonNotch(q('[data-hour-notches]'));

    // Bind desktop inline combobox and mobile search sheet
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
      if (frac <= 0.01) {
        labelBtn.classList.add('align-start');
        labelBtn.style.left = '0';
      } else if (frac >= 0.99) {
        labelBtn.classList.add('align-end');
        labelBtn.style.left = '100%';
      } else {
        labelBtn.style.left = pos;
      }
      labelBtn.textContent = preset.shortLabel;
      labelBtn.addEventListener('click', () => {
        this.closeCityList();
        this.handlers.onLatitudePreset(preset);
      });
      rulerEl.appendChild(labelBtn);
      this.latDetentLabels.set(preset.id, labelBtn);
    }
  }

  private syncDayDetents(year: number, timeZone: string): void {
    const key = `${year}|${timeZone}`;
    if (key === this.lastTermsKey) return;
    this.lastTermsKey = key;

    const totalDays = daysInYear(year);
    this.daySlider.max = String(totalDays);
    this.currentSolarTerms = getSolarTermDetents(year, timeZone);

    this.dayNotchesEl.innerHTML = '';
    this.dayRulerEl.innerHTML = '';
    this.dayDetentNotches.clear();
    this.dayDetentLabels.clear();

    const janLabel = document.createElement('span');
    janLabel.className = 'detent-static align-start';
    janLabel.style.left = thumbAlignedLeft(0);
    janLabel.textContent = '1月';
    this.dayRulerEl.appendChild(janLabel);

    const denom = totalDays - 1;
    for (const term of this.currentSolarTerms) {
      const frac = (term.dayOfYear - 1) / denom;
      const pos = thumbAlignedLeft(frac);

      const notch = document.createElement('span');
      notch.className = 'detent-notch';
      notch.style.left = pos;
      notch.style.setProperty('--notch-color', term.colorToken);
      this.dayNotchesEl.appendChild(notch);
      this.dayDetentNotches.set(term.id, notch);

      const labelBtn = document.createElement('button');
      labelBtn.type = 'button';
      labelBtn.className = 'detent-label';
      if (frac >= 0.94) labelBtn.classList.add('align-end');
      labelBtn.style.left = pos;
      labelBtn.style.setProperty('--notch-color', term.colorToken);
      labelBtn.title = `${term.name} · ${term.year}年${term.dateLabel} ${term.timeLabel} (${term.utcOffsetLabel})`;
      labelBtn.innerHTML = `<span class="detent-dot" style="background: ${term.colorToken}"></span>${term.name}`;
      labelBtn.addEventListener('click', () => this.handlers.onSolarTermSelect(term.dayOfYear));
      this.dayRulerEl.appendChild(labelBtn);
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
        const res = snapToDetent(
          raw,
          this.currentSolarTerms,
          (t) => t.dayOfYear,
          DAY_SNAP_RADIUS_DAYS
        );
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
    const noonMin = 720;
    const noonSnapMin = Math.round(NOON_SNAP_RADIUS_HOURS * 60);
    this.hourSlider.addEventListener('input', () => {
      const rawMin = Number(this.hourSlider.value);
      if (this.hourPointerActive && Math.abs(rawMin - noonMin) <= noonSnapMin) {
        this.hourSlider.value = String(noonMin);
        if (!this.lastHourSnapped) {
          this.lastHourSnapped = true;
          triggerHapticDetent();
        }
        this.handlers.onHourInput(12);
        return;
      }
      this.lastHourSnapped = false;
      this.handlers.onHourInput(rawMin / 60);
    });
  }

  private bindCitySearch(): void {
    // 1. Desktop inline combobox
    this.cityInput.addEventListener('focus', () => {
      this.openCityList();
      this.refreshCityResults(this.cityInput.value);
    });

    this.cityInput.addEventListener('click', () => {
      if (!this.isCityListOpen) {
        this.openCityList();
        this.refreshCityResults(this.cityInput.value);
      }
    });

    this.cityInput.addEventListener('input', () => {
      const query = this.cityInput.value;
      this.cityClearBtn.hidden = query.length === 0;
      this.openCityList();
      this.refreshCityResults(query);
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
          this.renderActiveCityLists();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.cityResults.length > 0) {
          this.activeCityIndex =
            (this.activeCityIndex - 1 + this.cityResults.length) % this.cityResults.length;
          this.renderActiveCityLists();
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
        this.closeCityList();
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
      if (!this.isCityListOpen) return;
      if (!this.cityComboboxEl.contains(e.target as Node)) {
        this.closeCityList();
      }
    });

    window.addEventListener(
      'keydown',
      (e) => {
        if ((e.key === 'Escape' || e.code === 'Escape') && this.isCityListOpen) {
          e.preventDefault();
          this.closeCityList();
          this.cityInput.blur();
        }
      },
      true
    );

    this.cityLocateBtn.addEventListener('click', () => {
      this.closeCityList();
      this.handlers.onLocateMe();
    });

    // 2. Mobile dedicated top-pinned search sheet (zero scroll fighting, list always visible on first tap)
    this.mobileTriggerBtn.addEventListener('click', () => {
      this.openMobileSheet();
    });

    this.sheetCancelBtn.addEventListener('click', () => {
      this.closeMobileSheet();
    });

    this.sheetInput.addEventListener('input', () => {
      const query = this.sheetInput.value;
      this.sheetClearBtn.hidden = query.length === 0;
      this.refreshCityResults(query);
    });

    this.sheetInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.cityResults.length > 0) {
        e.preventDefault();
        this.selectCity(this.cityResults[0]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeMobileSheet();
      }
    });

    this.sheetClearBtn.addEventListener('click', () => {
      this.sheetInput.value = '';
      this.sheetClearBtn.hidden = true;
      this.sheetInput.focus({ preventScroll: true });
      this.refreshCityResults('');
    });
  }

  private openCityList(): void {
    this.isCityListOpen = true;
    this.cityListbox.hidden = false;
    this.cityInput.setAttribute('aria-expanded', 'true');
  }

  private closeCityList(): void {
    this.isCityListOpen = false;
    this.cityListbox.hidden = true;
    this.cityInput.setAttribute('aria-expanded', 'false');
    this.activeCityIndex = -1;
    if (!this.isSheetOpen) {
      this.cancelRemoteSearch();
    }
  }

  private openMobileSheet(): void {
    this.isSheetOpen = true;
    this.sheetInput.value = '';
    this.sheetClearBtn.hidden = true;
    this.citySheetEl.hidden = false;
    this.refreshCityResults('');
    this.sheetListEl.scrollTop = 0;
    // Focus synchronously inside the user tap gesture so iOS opens the keyboard cleanly without scrolling the page behind
    this.sheetInput.focus({ preventScroll: true });
  }

  private closeMobileSheet(): void {
    this.isSheetOpen = false;
    this.citySheetEl.hidden = true;
    this.sheetInput.value = '';
    this.sheetClearBtn.hidden = true;
    this.sheetInput.blur();
    this.cancelRemoteSearch();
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
    const local = searchLocalCities(query, 12);
    this.cityResults = local;
    this.activeCityIndex = local.length > 0 ? 0 : -1;

    const hasExactLocal = local.some(
      (c) =>
        c.nameZh.toLowerCase() === query.toLowerCase() ||
        c.nameEn.toLowerCase() === query.toLowerCase()
    );
    if (query.length >= 2 && !hasExactLocal && local.length < 3) {
      this.isSearchingRemote = true;
      this.renderActiveCityLists();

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
          this.cityResults = merged.slice(0, 12);
          this.activeCityIndex = this.cityResults.length > 0 ? 0 : -1;
        } catch {
          // Offline or aborted: keep local results silently
        } finally {
          if (!controller.signal.aborted) {
            this.isSearchingRemote = false;
            this.renderActiveCityLists();
          }
        }
      }, 260);
    } else {
      this.isSearchingRemote = false;
      this.renderActiveCityLists();
    }
  }

  private selectCity(city: WorldCity): void {
    this.cityInput.value = '';
    this.cityClearBtn.hidden = true;
    this.closeCityList();
    this.closeMobileSheet();
    this.cityInput.blur();
    this.handlers.onCitySelect(city);
  }

  private renderActiveCityLists(): void {
    if (this.isCityListOpen) {
      this.populateCityContainer(this.cityListbox, true);
    }
    if (this.isSheetOpen) {
      this.populateCityContainer(this.sheetListEl, false);
    }
  }

  private populateCityContainer(container: HTMLElement, highlightActive: boolean): void {
    container.innerHTML = '';

    if (this.cityResults.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'city-empty';
      empty.textContent = this.isSearchingRemote ? '检索中...' : '无匹配城市';
      container.appendChild(empty);
      return;
    }

    this.cityResults.forEach((city, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-option';
      if (highlightActive && idx === this.activeCityIndex) {
        btn.classList.add('is-highlighted');
      }
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(highlightActive && idx === this.activeCityIndex));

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

      if (highlightActive) {
        btn.addEventListener('pointerdown', (e) => e.preventDefault());
        btn.addEventListener('pointerenter', () => {
          this.activeCityIndex = idx;
          container.querySelectorAll('.city-option').forEach((el, i) => {
            el.classList.toggle('is-highlighted', i === idx);
            el.setAttribute('aria-selected', String(i === idx));
          });
        });
      }
      btn.addEventListener('click', () => this.selectCity(city));

      container.appendChild(btn);
    });

    if (this.isSearchingRemote) {
      const loading = document.createElement('div');
      loading.className = 'city-empty';
      loading.textContent = '检索更多城市...';
      container.appendChild(loading);
    }
  }

  public setLocating(locating: boolean): void {
    this.cityLocateBtn.disabled = locating;
    this.cityLocateBtn.classList.toggle('is-locating', locating);
  }

  public render(state: AppState, pos: SolarPosition): void {
    const effectiveTz = isValidTimeZone(state.timeZone) ? state.timeZone : getDefaultTimeZone();
    this.syncDayDetents(state.year, effectiveTz);

    const summary = computeDaySummary(state.latitude, state.dayOfYear, state.year);
    const dateInfo = dayOfYearToDate(state.dayOfYear, state.year);

    const matchedLat = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - state.latitude) < 0.08);
    const matchedTerm = this.currentSolarTerms.find(
      (t) => Math.abs(t.dayOfYear - state.dayOfYear) <= 0.6
    );
    const isNoon = Math.abs(state.solarHour - 12) < 0.04;

    const localClock =
      state.longitude !== null && isValidTimeZone(state.timeZone)
        ? solarHourToLocalClock(
            state.solarHour,
            state.longitude,
            state.dayOfYear,
            state.year,
            state.timeZone
          )
        : null;

    const activeLabel = state.locationName ?? matchedLat?.name ?? null;
    const latStr = formatLatitudeZh(state.latitude);

    const subtitleDate = matchedTerm
      ? `${matchedTerm.name}\u00A0${dateInfo.fullLabelZh}`
      : dateInfo.fullLabelZh;
    const subtitleParts = [
      ...(activeLabel ? [activeLabel] : []),
      latStr,
      subtitleDate,
      formatSolarTime(state.solarHour),
      ...(localClock
        ? [
            `当地\u00A0${localClock.timeLabel}${
              localClock.dayShift > 0 ? '\u00A0+1日' : localClock.dayShift < 0 ? '\u00A0-1日' : ''
            }`,
          ]
        : []),
    ];
    this.plateSubtitleEl.replaceChildren();
    subtitleParts.forEach((part, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'subtitle-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = ' · ';
        this.plateSubtitleEl.appendChild(sep);
      }
      const chunk = document.createElement('span');
      chunk.className = 'subtitle-chunk';
      chunk.textContent = part;
      this.plateSubtitleEl.appendChild(chunk);
    });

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
    this.lastDateState = {
      year: dateInfo.year,
      month: dateInfo.month,
      day: dateInfo.day,
      timeZone: effectiveTz,
    };
    this.dateBtn.textContent = `${dateInfo.year}/${String(dateInfo.month).padStart(2, '0')}/${String(dateInfo.day).padStart(2, '0')}`;
    if (matchedTerm) {
      this.termTagEl.hidden = false;
      this.termDotEl.style.background = matchedTerm.colorToken;
      this.termNameEl.textContent = matchedTerm.name;
    } else {
      this.termTagEl.hidden = true;
    }

    this.hourSlider.value = String(Math.round(state.solarHour * 60));
    this.hourSlider.classList.toggle('is-snapped', isNoon);
    const solarHM = hoursToHM(state.solarHour);
    this.lastSolarHM = solarHM;
    this.solarTimeBtn.textContent = formatSolarTime(state.solarHour);

    if (localClock) {
      this.localClockRowEl.hidden = false;
      this.lastLocalHM = {
        hh: localClock.hh,
        mm: localClock.mm,
        offset: localClock.utcOffsetLabel,
      };
      this.localTimeBtn.textContent = localClock.timeLabel;
      this.localClockOffsetEl.textContent = localClock.utcOffsetLabel;
      if (localClock.dayShift !== 0) {
        this.localClockShiftEl.hidden = false;
        this.localClockShiftEl.textContent = localClock.dayShift > 0 ? ' +1日' : ' -1日';
      } else {
        this.localClockShiftEl.hidden = true;
      }
    } else {
      this.localClockRowEl.hidden = true;
    }

    // Highlight snapped detent notches & ruler labels
    for (const preset of LATITUDE_PRESETS) {
      const active = matchedLat?.id === preset.id;
      this.latDetentNotches.get(preset.id)?.classList.toggle('is-active', active);
      this.latDetentLabels.get(preset.id)?.classList.toggle('is-active', active);
    }

    for (const term of this.currentSolarTerms) {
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
    this.altitudeChart.update(state.latitude, state.dayOfYear, state.solarHour, state.year);
  }
}
