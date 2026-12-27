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
  private latNoteEl: HTMLElement;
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
        <main id="main-viewport" class="stage" aria-label="3D 建筑日照仪天球穹顶与阴影画布">
          <div class="stage-canvas" data-stage-canvas></div>

          <div class="stage-header">
            <header class="plate-stamp">
              <div class="plate-code">PLATE 01 · GNOMON HELIODON</div>
              <h1 class="plate-title">圭表 · Gnomon</h1>
              <p class="plate-subtitle" data-plate-subtitle></p>
            </header>

            <div class="stage-toolbar" role="toolbar" aria-label="视角与模型切换">
              <div class="segmented-group" role="group" aria-label="相机视角">
                <button type="button" class="seg-btn is-active" data-cam="perspective">透视 3D</button>
                <button type="button" class="seg-btn" data-cam="elevation">正侧剖面</button>
                <button type="button" class="seg-btn" data-cam="plan">天顶俯视</button>
              </div>
              <div class="segmented-group" role="group" aria-label="地面受影对象">
                <button type="button" class="seg-btn is-active" data-subject="pavilion">建筑采光亭</button>
                <button type="button" class="seg-btn" data-subject="gnomon">纯立杆</button>
              </div>
            </div>
          </div>

          <div class="stage-footer">
            <div class="legend-strip" aria-label="图例与图层控制">
              <span class="legend-item"><span class="dot dot-current"></span>当日太阳弧</span>
              <span class="legend-item"><span class="dot dot-summer"></span>夏至</span>
              <span class="legend-item"><span class="dot dot-equinox"></span>春/秋分</span>
              <span class="legend-item"><span class="dot dot-winter"></span>冬至</span>
              <span class="legend-item"><span class="dot dot-shadow"></span>影端轨迹</span>
              <span class="legend-divider" aria-hidden="true"></span>
              <button type="button" class="layer-toggle is-on" data-layer="protractor">测角扇面</button>
              <button type="button" class="layer-toggle is-on" data-layer="band">全年扫掠带</button>
              <button type="button" class="layer-toggle is-on" data-layer="analemma">8字日行迹</button>
            </div>
            <div class="orbit-hint">拖拽旋转 · 滚轮缩放 · 空格播放</div>
          </div>
        </main>

        <aside class="rail" aria-label="天文参数与日照读数面板">
          <section class="rail-section">
            <div class="section-header">
              <span class="section-label">01 · 光线角度读数</span>
              <span class="section-label">TRUE SOLAR TIME</span>
            </div>

            <div class="hero-metrics">
              <div class="hero-metric">
                <div class="hero-metric-top">
                  <span class="metric-title">太阳高度角 α</span>
                  <span class="status-pill day" data-alt-status>白昼</span>
                </div>
                <div class="hero-number accent" data-alt-val>0.0°</div>
                <div class="hero-sub" data-zenith-sub>天顶角 90.0°</div>
              </div>
              <div class="hero-metric">
                <div class="hero-metric-top">
                  <span class="metric-title">太阳方位角 A</span>
                </div>
                <div class="hero-number" data-az-val>180.0°</div>
                <div class="hero-sub" data-az-sub>正南</div>
              </div>
            </div>

            <div class="telemetry-grid">
              <div class="telemetry-row">
                <span class="telemetry-key">正午最高角</span>
                <span class="telemetry-val" data-noon-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">立杆影长比</span>
                <span class="telemetry-val" data-shadow-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">日出 / 日落</span>
                <span class="telemetry-val" data-riseset-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">白昼时长</span>
                <span class="telemetry-val" data-daylight-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">太阳赤纬 δ</span>
                <span class="telemetry-val" data-decl-val>--</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-key">水平相对照度</span>
                <span class="telemetry-val" data-irrad-val>--</span>
              </div>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-header">
              <span class="section-label">02 · 观测纬度</span>
              <span class="section-value" data-lat-readout>39.9° N</span>
            </div>

            <div class="slider-block">
              <div class="range-track-wrap">
                <input
                  type="range"
                  class="draft-range"
                  data-lat-slider
                  min="-90"
                  max="90"
                  step="0.1"
                  value="39.9"
                  aria-label="观测纬度，单位度"
                />
              </div>
              <div class="scale-ticks">
                <span>90° S</span>
                <span>45° S</span>
                <span>0° 赤道</span>
                <span>45° N</span>
                <span>90° N</span>
              </div>
            </div>

            <div class="preset-grid" data-lat-presets></div>
            <p class="latitude-note" data-lat-note></p>
          </section>

          <section class="rail-section">
            <div class="section-header">
              <span class="section-label">03 · 日期、时刻与动画</span>
            </div>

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
                <label class="slider-label" for="hour-slider">时刻 (真太阳时)</label>
                <span class="slider-readout-wrap">
                  <span class="slider-readout" data-hour-readout>10:30</span>
                  <button type="button" class="inline-link-btn" data-jump-noon>正午 12:00</button>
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
                <span>日播放仅循环白天时段</span>
              </label>
              <span>年播放固定当前时刻</span>
            </div>
          </section>

          <section class="rail-section">
            <div class="section-header">
              <span class="section-label">04 · 日内太阳高度角剖面</span>
              <span class="section-label">拖拽曲线调时刻</span>
            </div>
            <div class="chart-wrap" data-alt-chart></div>
            <div class="chart-caption">
              <span>虚线：该纬度夏至 (上) 与冬至 (下) 边界</span>
              <span>纵轴 0°–90°</span>
            </div>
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
    this.latNoteEl = q('[data-lat-note]');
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
      btn.title = `${preset.name} (${formatLatitudeZh(preset.latitude)}): ${preset.note}`;
      btn.innerHTML = `
        <span class="chip-name">${preset.name.split(' · ')[0]}</span>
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

    // Matching preset (within 0.35 deg)
    const matchedPreset = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - state.latitude) < 0.35);
    const locLabel = matchedPreset ? matchedPreset.name : '自定义纬度';

    this.plateSubtitleEl.textContent = `${locLabel} · ${formatLatitudeZh(state.latitude)} · ${dateInfo.labelZh} · ${formatSolarTime(state.solarHour)}`;

    // Primary Hero Metrics
    this.altValueEl.textContent = `${pos.altitudeDeg.toFixed(1)}°`;
    this.zenithSubEl.textContent = `天顶角 ${pos.zenithDeg.toFixed(1)}°`;
    this.azValueEl.textContent = `${pos.azimuthDeg.toFixed(1)}°`;
    this.azSubEl.textContent = pos.azimuthLabelZh;

    // Status pill
    if (summary.polarState === 'polar-day') {
      this.altStatusEl.textContent = '极昼';
      this.altStatusEl.className = 'status-pill polar-day';
    } else if (summary.polarState === 'polar-night') {
      this.altStatusEl.textContent = '极夜';
      this.altStatusEl.className = 'status-pill night';
    } else if (!pos.isDaylight) {
      this.altStatusEl.textContent = '地平线下';
      this.altStatusEl.className = 'status-pill night';
    } else if (pos.altitudeDeg >= 60) {
      this.altStatusEl.textContent = '高角近直射';
      this.altStatusEl.className = 'status-pill day';
    } else if (pos.altitudeDeg >= 20) {
      this.altStatusEl.textContent = '白昼斜射';
      this.altStatusEl.className = 'status-pill day';
    } else {
      this.altStatusEl.textContent = '低角长影';
      this.altStatusEl.className = 'status-pill day';
    }

    // Precision Telemetry Grid
    this.noonValEl.textContent = `${summary.noonAltitudeDeg.toFixed(1)}°`;
    this.shadowValEl.textContent =
      pos.shadowRatio !== null
        ? pos.shadowRatio < 0.01
          ? '0.00× (无影)'
          : `${pos.shadowRatio.toFixed(2)}×`
        : pos.isDaylight
          ? '> 115×'
          : '无日照';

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
    this.dayReadoutEl.textContent = `${dateInfo.labelZh} (第 ${Math.round(state.dayOfYear)} 天)`;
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

    // Geographic note
    if (matchedPreset) {
      this.latNoteEl.textContent = matchedPreset.note;
    } else if (Math.abs(state.latitude) > 66.56) {
      this.latNoteEl.textContent = '极圈以内区域：夏季出现极昼午夜太阳，冬季出现极夜。';
    } else if (Math.abs(state.latitude) <= 23.44) {
      this.latNoteEl.textContent = '南北回归线之间：一年有两次太阳直射天顶，正午方位随季节南北转换。';
    } else if (state.latitude > 0) {
      this.latNoteEl.textContent = '北温带中纬区：正午太阳始终位于正南，建筑主要朝南采光。';
    } else {
      this.latNoteEl.textContent = '南温带中纬区：与北半球镜像对称，正午太阳始终位于正北天空。';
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
    this.playDayBtn.textContent = state.playMode === 'day' ? '❚❚ 暂停日播' : '▶ 日播放';
    this.playYearBtn.classList.toggle('is-playing', state.playMode === 'year');
    this.playYearBtn.textContent = state.playMode === 'year' ? '❚❚ 暂停年播' : '▶ 年播放';
    this.daytimeCheckbox.checked = state.daytimeOnlyLoop;

    // Synchronized 2D elevation curve
    this.altitudeChart.update(state.latitude, state.dayOfYear, state.solarHour);
  }
}
