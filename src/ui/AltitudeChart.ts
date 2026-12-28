import {
  computeDaySummary,
  computeSolarPosition,
  formatSolarTime,
  getCurrentYear,
  sampleDailyPath,
  type SolarPosition,
} from '../solar/astronomy';
import { getSolarTermDetents } from '../solar/presets';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export interface AltitudeChartCallbacks {
  onScrubHour: (hour: number) => void;
}

/**
 * Interactive synchronized 2D daytime solar altitude profile (00:00..24:00 vs 0..90 deg).
 * Shows summer/winter solstice reference envelopes alongside the selected date's daylight curve.
 */
export class AltitudeChart {
  private container: HTMLElement;
  private svg: SVGSVGElement;
  private summerPathEl: SVGPathElement;
  private winterPathEl: SVGPathElement;
  private currentAreaEl: SVGPathElement;
  private currentLineEl: SVGPathElement;
  private sunriseLineEl: SVGLineElement;
  private sunsetLineEl: SVGLineElement;
  private cursorLineEl: SVGLineElement;
  private sunDotEl: SVGCircleElement;
  private sunHaloEl: SVGCircleElement;
  private noonLabelEl: SVGTextElement;

  private readonly width = 340;
  private readonly height = 132;
  private readonly pad = { top: 14, right: 12, bottom: 22, left: 32 };
  private dragging = false;
  private callbacks: AltitudeChartCallbacks;

  private lastLat: number | null = null;
  private lastDay: number | null = null;
  private lastYear: number | null = null;

  constructor(container: HTMLElement, callbacks: AltitudeChartCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.svg = svgEl('svg', {
      viewBox: `0 0 ${this.width} ${this.height}`,
      role: 'img',
      'aria-label': '全天太阳高度角变化曲线，可拖动选择时刻',
    });

    this.buildStaticGrid();

    this.summerPathEl = svgEl('path', {
      fill: 'none',
      stroke: 'var(--curve-summer)',
      'stroke-width': 1.15,
      'stroke-dasharray': '3 3',
      opacity: 0.65,
    });
    this.winterPathEl = svgEl('path', {
      fill: 'none',
      stroke: 'var(--curve-winter)',
      'stroke-width': 1.15,
      'stroke-dasharray': '3 3',
      opacity: 0.65,
    });
    this.currentAreaEl = svgEl('path', {
      fill: 'oklch(0.64 0.18 42 / 0.18)',
      stroke: 'none',
    });
    this.currentLineEl = svgEl('path', {
      fill: 'none',
      stroke: 'var(--accent-sun)',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });

    this.sunriseLineEl = svgEl('line', {
      stroke: 'var(--curve-summer)',
      'stroke-width': 1,
      'stroke-dasharray': '2 2',
      opacity: 0.5,
    });
    this.sunsetLineEl = svgEl('line', {
      stroke: 'var(--curve-winter)',
      'stroke-width': 1,
      'stroke-dasharray': '2 2',
      opacity: 0.5,
    });

    this.cursorLineEl = svgEl('line', {
      stroke: 'var(--ink-primary)',
      'stroke-width': 1,
      'stroke-dasharray': '2 2',
      opacity: 0.55,
    });

    this.sunHaloEl = svgEl('circle', {
      r: 7.5,
      fill: 'oklch(0.62 0.19 42 / 0.26)',
    });
    this.sunDotEl = svgEl('circle', {
      r: 4,
      fill: 'var(--accent-sun)',
      stroke: 'oklch(1 0 0 / 0.96)',
      'stroke-width': 1.6,
    });

    this.noonLabelEl = svgEl('text', {
      'font-family': 'var(--font-num)',
      'font-size': 10,
      'font-weight': 500,
      fill: 'var(--ink-secondary)',
      'text-anchor': 'middle',
    });

    this.svg.append(
      this.summerPathEl,
      this.winterPathEl,
      this.currentAreaEl,
      this.sunriseLineEl,
      this.sunsetLineEl,
      this.currentLineEl,
      this.cursorLineEl,
      this.sunHaloEl,
      this.sunDotEl,
      this.noonLabelEl
    );

    container.appendChild(this.svg);
    this.bindPointerEvents();
  }

  private xOfHour(hour: number): number {
    const plotW = this.width - this.pad.left - this.pad.right;
    return this.pad.left + (hour / 24) * plotW;
  }

  private yOfAlt(altDeg: number): number {
    const plotH = this.height - this.pad.top - this.pad.bottom;
    const clamped = Math.max(0, Math.min(90, altDeg));
    return this.pad.top + (1 - clamped / 90) * plotH;
  }

  private buildStaticGrid(): void {
    const g = svgEl('g');
    const left = this.pad.left;
    const right = this.width - this.pad.right;
    const top = this.pad.top;
    const bottom = this.height - this.pad.bottom;

    // Horizontal altitude grid lines (0, 30, 60, 90 deg)
    for (const deg of [0, 30, 60, 90]) {
      const y = this.yOfAlt(deg);
      g.appendChild(
        svgEl('line', {
          x1: left,
          x2: right,
          y1: y,
          y2: y,
          stroke: deg === 0 ? 'var(--rule-strong)' : 'var(--rule-subtle)',
          'stroke-width': deg === 0 ? 1.2 : 0.9,
        })
      );
      const label = svgEl('text', {
        x: left - 6,
        y: y + 3.5,
        'text-anchor': 'end',
        'font-family': 'var(--font-num)',
        'font-size': 9.5,
        fill: 'var(--ink-muted)',
      });
      label.textContent = `${deg}°`;
      g.appendChild(label);
    }

    // Vertical hour ticks (0, 6, 12, 18, 24)
    for (const hr of [0, 6, 12, 18, 24]) {
      const x = this.xOfHour(hr);
      g.appendChild(
        svgEl('line', {
          x1: x,
          x2: x,
          y1: top,
          y2: bottom,
          stroke: hr === 12 ? 'var(--rule-strong)' : 'var(--rule-subtle)',
          'stroke-width': hr === 12 ? 1 : 0.8,
          'stroke-dasharray': hr === 12 ? '3 3' : 'none',
        })
      );
      const label = svgEl('text', {
        x,
        y: bottom + 14,
        'text-anchor': 'middle',
        'font-family': 'var(--font-num)',
        'font-size': 9.5,
        fill: 'var(--ink-muted)',
      });
      label.textContent = hr === 24 ? '24h' : `${String(hr).padStart(2, '0')}h`;
      g.appendChild(label);
    }

    this.svg.appendChild(g);
  }

  private buildAboveHorizonPath(samples: SolarPosition[]): string {
    let d = '';
    let drawing = false;
    for (const s of samples) {
      if (s.altitudeDeg >= 0) {
        const x = this.xOfHour(s.solarHour);
        const y = this.yOfAlt(s.altitudeDeg);
        d += drawing ? ` L ${x.toFixed(1)} ${y.toFixed(1)}` : ` M ${x.toFixed(1)} ${y.toFixed(1)}`;
        drawing = true;
      } else {
        drawing = false;
      }
    }
    return d.trim();
  }

  private buildShadedAreaPath(samples: SolarPosition[]): string {
    const baseY = this.yOfAlt(0);
    let d = '';
    let run: SolarPosition[] = [];

    const flush = () => {
      if (run.length < 2) return;
      const firstX = this.xOfHour(run[0].solarHour);
      const lastX = this.xOfHour(run[run.length - 1].solarHour);
      d += ` M ${firstX.toFixed(1)} ${baseY.toFixed(1)}`;
      for (const s of run) {
        d += ` L ${this.xOfHour(s.solarHour).toFixed(1)} ${this.yOfAlt(s.altitudeDeg).toFixed(1)}`;
      }
      d += ` L ${lastX.toFixed(1)} ${baseY.toFixed(1)} Z`;
    };

    for (const s of samples) {
      if (s.altitudeDeg >= 0) {
        run.push(s);
      } else {
        flush();
        run = [];
      }
    }
    flush();
    return d.trim();
  }

  public update(
    latitude: number,
    dayOfYear: number,
    solarHour: number,
    year = getCurrentYear()
  ): void {
    const latChanged = this.lastLat === null || Math.abs(latitude - this.lastLat) > 0.01;
    const dayChanged = this.lastDay === null || Math.abs(dayOfYear - this.lastDay) > 0.05;
    const yearChanged = this.lastYear !== year;

    if (latChanged || yearChanged) {
      const terms = getSolarTermDetents(year, 'UTC');
      const summerDay = terms.find((t) => t.id === 'summer')?.dayOfYear ?? 172;
      const winterDay = terms.find((t) => t.id === 'winter')?.dayOfYear ?? 355;
      const summer = sampleDailyPath(latitude, summerDay, 96, year);
      const winter = sampleDailyPath(latitude, winterDay, 96, year);
      this.summerPathEl.setAttribute('d', this.buildAboveHorizonPath(summer));
      this.winterPathEl.setAttribute('d', this.buildAboveHorizonPath(winter));
      this.lastLat = latitude;
      this.lastYear = year;
    }

    if (latChanged || dayChanged || yearChanged) {
      const today = sampleDailyPath(latitude, dayOfYear, 120, year);
      const summary = computeDaySummary(latitude, dayOfYear, year);
      this.currentLineEl.setAttribute('d', this.buildAboveHorizonPath(today));
      this.currentAreaEl.setAttribute('d', this.buildShadedAreaPath(today));

      const top = this.pad.top;
      const bottom = this.height - this.pad.bottom;
      if (summary.sunriseHour !== null && summary.sunsetHour !== null) {
        const xRise = this.xOfHour(summary.sunriseHour);
        const xSet = this.xOfHour(summary.sunsetHour);
        this.sunriseLineEl.setAttribute('x1', String(xRise));
        this.sunriseLineEl.setAttribute('x2', String(xRise));
        this.sunriseLineEl.setAttribute('y1', String(top));
        this.sunriseLineEl.setAttribute('y2', String(bottom));
        this.sunriseLineEl.style.display = '';

        this.sunsetLineEl.setAttribute('x1', String(xSet));
        this.sunsetLineEl.setAttribute('x2', String(xSet));
        this.sunsetLineEl.setAttribute('y1', String(top));
        this.sunsetLineEl.setAttribute('y2', String(bottom));
        this.sunsetLineEl.style.display = '';
      } else {
        this.sunriseLineEl.style.display = 'none';
        this.sunsetLineEl.style.display = 'none';
      }

      if (summary.noonAltitudeDeg > 0) {
        const ny = this.yOfAlt(summary.noonAltitudeDeg);
        this.noonLabelEl.setAttribute('x', String(this.xOfHour(12)));
        this.noonLabelEl.setAttribute('y', String(Math.max(this.pad.top + 9, ny - 6)));
        this.noonLabelEl.textContent = `${summary.noonAltitudeDeg.toFixed(1)}°`;
        this.noonLabelEl.style.display = '';
      } else {
        this.noonLabelEl.style.display = 'none';
      }

      this.lastDay = dayOfYear;
    }

    // Update live moving sun marker
    const pos = computeSolarPosition(latitude, dayOfYear, solarHour, year);
    const cx = this.xOfHour(solarHour);
    const cy = this.yOfAlt(pos.altitudeDeg);
    const bottom = this.height - this.pad.bottom;

    this.cursorLineEl.setAttribute('x1', String(cx));
    this.cursorLineEl.setAttribute('x2', String(cx));
    this.cursorLineEl.setAttribute('y1', String(this.pad.top));
    this.cursorLineEl.setAttribute('y2', String(bottom));

    this.sunDotEl.setAttribute('cx', String(cx));
    this.sunDotEl.setAttribute('cy', String(cy));
    this.sunHaloEl.setAttribute('cx', String(cx));
    this.sunHaloEl.setAttribute('cy', String(cy));

    const isDay = pos.isDaylight;
    this.sunDotEl.setAttribute('fill', isDay ? 'var(--accent-sun)' : 'var(--ink-muted)');
    this.sunHaloEl.style.display = isDay ? '' : 'none';
    this.svg.setAttribute(
      'aria-label',
      `全天太阳高度角曲线，当前时刻 ${formatSolarTime(solarHour)}，高度角 ${pos.altitudeDeg.toFixed(1)} 度`
    );
  }

  private scrubFromClientX(clientX: number): void {
    const rect = this.svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * this.width;
    const plotW = this.width - this.pad.left - this.pad.right;
    const frac = Math.max(0, Math.min(1, (svgX - this.pad.left) / plotW));
    this.callbacks.onScrubHour(frac * 24);
  }

  private bindPointerEvents(): void {
    this.container.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.container.setPointerCapture(e.pointerId);
      this.scrubFromClientX(e.clientX);
    });
    this.container.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.scrubFromClientX(e.clientX);
    });
    const end = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.container.hasPointerCapture(e.pointerId)) {
        this.container.releasePointerCapture(e.pointerId);
      }
    };
    this.container.addEventListener('pointerup', end);
    this.container.addEventListener('pointercancel', end);
  }
}
