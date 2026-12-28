import { clamp, getMonthDays } from '../solar/astronomy';
import { getSolarTermDetents } from '../solar/presets';

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'] as const;
const WHEEL_ITEM_H = 32;
const WHEEL_PAD_ROWS = 2;

export interface DateCalendarOpenOptions {
  year: number;
  month: number;
  day: number;
  timeZone: string;
  anchorEl: HTMLElement;
  onSelect: (year: number, month: number, day: number) => void;
}

class BoundedWheelColumn {
  public readonly el: HTMLElement;
  private readonly items: HTMLElement[] = [];
  private readonly values: number[];
  private value: number;
  private onChange: (val: number) => void;
  private suppressEmit = false;
  private mouseDragging = false;
  private dragMoved = false;
  private dragStartY = 0;
  private dragStartScroll = 0;

  constructor(
    values: number[],
    formatLabel: (v: number) => string,
    ariaLabel: string,
    onChange: (val: number) => void
  ) {
    this.values = values;
    this.value = values[0];
    this.onChange = onChange;

    this.el = document.createElement('div');
    this.el.className = 'wheel-col';
    this.el.setAttribute('role', 'listbox');
    this.el.setAttribute('aria-label', ariaLabel);
    this.el.tabIndex = 0;

    const topSpacer = document.createElement('div');
    topSpacer.className = 'wheel-spacer';
    topSpacer.style.height = `${WHEEL_PAD_ROWS * WHEEL_ITEM_H}px`;
    this.el.appendChild(topSpacer);

    values.forEach((v, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wheel-item cal-ym-item';
      btn.tabIndex = -1;
      btn.textContent = formatLabel(v);
      btn.addEventListener('click', () => {
        if (this.dragMoved) return;
        this.el.scrollTo({ top: idx * WHEEL_ITEM_H, behavior: 'smooth' });
      });
      this.el.appendChild(btn);
      this.items.push(btn);
    });

    const botSpacer = document.createElement('div');
    botSpacer.className = 'wheel-spacer';
    botSpacer.style.height = `${WHEEL_PAD_ROWS * WHEEL_ITEM_H}px`;
    this.el.appendChild(botSpacer);

    this.bindEvents();
  }

  public setValue(val: number): void {
    const idx = Math.max(0, this.values.indexOf(val));
    this.value = this.values[idx];
    this.suppressEmit = true;
    this.el.scrollTop = idx * WHEEL_ITEM_H;
    this.updateDepth();
    window.requestAnimationFrame(() => {
      this.suppressEmit = false;
      this.updateDepth();
    });
  }

  private updateDepth(): void {
    const center = this.el.scrollTop / WHEEL_ITEM_H;
    const minI = Math.max(0, Math.floor(center) - 4);
    const maxI = Math.min(this.items.length - 1, Math.ceil(center) + 4);
    for (let i = minI; i <= maxI; i++) {
      const item = this.items[i];
      const delta = i - center;
      const absD = Math.abs(delta);
      item.classList.toggle('is-centered', absD < 0.45);

      if (absD < 0.08) {
        item.style.transform = '';
        item.style.opacity = '1';
      } else {
        const clamped = Math.min(absD, 2.5);
        const scale = 1 - clamped * 0.065;
        const opacity = Math.max(0.18, 1 - clamped * 0.34);
        item.style.transform = `scale(${scale.toFixed(3)})`;
        item.style.opacity = opacity.toFixed(3);
      }
    }
  }

  private bindEvents(): void {
    this.el.addEventListener(
      'scroll',
      () => {
        this.updateDepth();
        const idx = clamp(Math.round(this.el.scrollTop / WHEEL_ITEM_H), 0, this.values.length - 1);
        const nextVal = this.values[idx];
        if (!this.suppressEmit && nextVal !== this.value) {
          this.value = nextVal;
          this.onChange(nextVal);
        }
      },
      { passive: true }
    );

    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = Math.round(this.el.scrollTop / WHEEL_ITEM_H);
        const nextIdx = clamp(curIdx + (e.key === 'ArrowDown' ? 1 : -1), 0, this.values.length - 1);
        this.el.scrollTo({ top: nextIdx * WHEEL_ITEM_H, behavior: 'smooth' });
      }
    });

    this.el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouseDragging = true;
      this.dragMoved = false;
      this.dragStartY = e.clientY;
      this.dragStartScroll = this.el.scrollTop;
      this.el.classList.add('is-dragging');
      this.el.setPointerCapture(e.pointerId);
    });

    this.el.addEventListener('pointermove', (e) => {
      if (!this.mouseDragging) return;
      const dy = e.clientY - this.dragStartY;
      if (Math.abs(dy) > 3) this.dragMoved = true;
      this.el.scrollTop = this.dragStartScroll - dy;
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.mouseDragging) return;
      this.mouseDragging = false;
      this.el.classList.remove('is-dragging');
      if (this.el.hasPointerCapture(e.pointerId)) {
        this.el.releasePointerCapture(e.pointerId);
      }
      if (this.dragMoved) {
        const idx = clamp(Math.round(this.el.scrollTop / WHEEL_ITEM_H), 0, this.values.length - 1);
        this.el.scrollTo({ top: idx * WHEEL_ITEM_H, behavior: 'smooth' });
        window.setTimeout(() => {
          this.dragMoved = false;
        }, 40);
      }
    };

    this.el.addEventListener('pointerup', endDrag);
    this.el.addEventListener('pointercancel', endDrag);
  }
}

/**
 * Apple iOS 26 Liquid Glass Calendar Popover unified with `TimeWheelPopover`.
 * Supports day-grid selection, solar-term indicators, Year/Month drum wheel mode, and quick "今天" jump.
 */
export class DateCalendarPopover {
  private readonly backdropEl: HTMLElement;
  private readonly cardEl: HTMLElement;
  private readonly ymToggleBtn: HTMLButtonElement;
  private readonly ymTextEl: HTMLElement;
  private readonly navBtnsEl: HTMLElement;
  private readonly gridPanelEl: HTMLElement;
  private readonly daysGridEl: HTMLElement;
  private readonly ymPanelEl: HTMLElement;
  private readonly yearWheel: BoundedWheelColumn;
  private readonly monthWheel: BoundedWheelColumn;

  private isOpen = false;
  private mode: 'days' | 'ym' = 'days';
  private viewYear = 2026;
  private viewMonth = 12;
  private selectedYear = 2026;
  private selectedMonth = 12;
  private selectedDay = 28;
  private activeTimeZone = 'Asia/Shanghai';
  private activeAnchor: HTMLElement | null = null;
  private onSelectCb: ((year: number, month: number, day: number) => void) | null = null;

  constructor(mountParent: HTMLElement) {
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'wheel-backdrop';
    this.backdropEl.hidden = true;

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'cal-popover';
    this.cardEl.setAttribute('role', 'dialog');
    this.cardEl.setAttribute('aria-modal', 'true');
    this.cardEl.setAttribute('aria-label', '选择日期');

    // Header: "2026年12月 >" + prev/next month arrows
    const head = document.createElement('div');
    head.className = 'cal-head';

    this.ymToggleBtn = document.createElement('button');
    this.ymToggleBtn.type = 'button';
    this.ymToggleBtn.className = 'cal-ym-toggle';
    this.ymTextEl = document.createElement('span');
    this.ymTextEl.textContent = '2026年12月';
    const chev = document.createElement('span');
    chev.className = 'cal-ym-chevron';
    chev.setAttribute('aria-hidden', 'true');
    chev.innerHTML = `<svg viewBox="0 0 12 12" fill="none"><path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    this.ymToggleBtn.append(this.ymTextEl, chev);
    this.ymToggleBtn.addEventListener('click', () => this.toggleMode());

    this.navBtnsEl = document.createElement('div');
    this.navBtnsEl.className = 'cal-nav-group';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'cal-nav-btn';
    prevBtn.setAttribute('aria-label', '上个月');
    prevBtn.innerHTML = `<svg viewBox="0 0 14 14" fill="none"><path d="M8.5 3L4.5 7L8.5 11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    prevBtn.addEventListener('click', () => this.shiftMonth(-1));

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'cal-nav-btn';
    nextBtn.setAttribute('aria-label', '下个月');
    nextBtn.innerHTML = `<svg viewBox="0 0 14 14" fill="none"><path d="M5.5 3L9.5 7L5.5 11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    nextBtn.addEventListener('click', () => this.shiftMonth(1));

    this.navBtnsEl.append(prevBtn, nextBtn);
    head.append(this.ymToggleBtn, this.navBtnsEl);

    // Day-grid panel
    this.gridPanelEl = document.createElement('div');
    this.gridPanelEl.className = 'cal-grid-panel';

    const weekdaysRow = document.createElement('div');
    weekdaysRow.className = 'cal-weekdays';
    for (const wd of WEEKDAYS_ZH) {
      const span = document.createElement('span');
      span.textContent = wd;
      weekdaysRow.appendChild(span);
    }

    this.daysGridEl = document.createElement('div');
    this.daysGridEl.className = 'cal-days';
    this.gridPanelEl.append(weekdaysRow, this.daysGridEl);

    // Year + Month drum wheel panel (unified with TimeWheelPopover!)
    this.ymPanelEl = document.createElement('div');
    this.ymPanelEl.className = 'cal-ym-panel';
    this.ymPanelEl.hidden = true;

    const lens = document.createElement('div');
    lens.className = 'wheel-lens';
    lens.setAttribute('aria-hidden', 'true');

    const years: number[] = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) years.push(y);
    const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

    this.yearWheel = new BoundedWheelColumn(
      years,
      (y) => `${y}年`,
      '年份',
      (y) => this.applyYearMonthWheel(y, this.viewMonth)
    );
    this.monthWheel = new BoundedWheelColumn(
      months,
      (m) => `${m}月`,
      '月份',
      (m) => this.applyYearMonthWheel(this.viewYear, m)
    );
    this.ymPanelEl.append(lens, this.yearWheel.el, this.monthWheel.el);

    // Footer: "今天" glass pill + matching blue checkmark confirm pill
    const footer = document.createElement('div');
    footer.className = 'cal-footer';

    const todayBtn = document.createElement('button');
    todayBtn.type = 'button';
    todayBtn.className = 'cal-today-btn';
    todayBtn.textContent = '今天';
    todayBtn.addEventListener('click', () => {
      const now = new Date();
      this.selectDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
      this.setMode('days');
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'wheel-done-btn';
    doneBtn.setAttribute('aria-label', '完成');
    doneBtn.innerHTML = `<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M4 9.5L7.5 13L14 5.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    doneBtn.addEventListener('click', () => this.close());

    footer.append(todayBtn, doneBtn);

    this.cardEl.append(head, this.gridPanelEl, this.ymPanelEl, footer);
    this.backdropEl.appendChild(this.cardEl);
    mountParent.appendChild(this.backdropEl);

    this.backdropEl.addEventListener('pointerdown', (e) => {
      if (e.target === this.backdropEl) {
        this.close();
      }
    });

    window.addEventListener(
      'keydown',
      (e) => {
        if (this.isOpen && (e.key === 'Escape' || e.code === 'Escape')) {
          e.preventDefault();
          this.close();
        }
      },
      true
    );

    window.addEventListener('resize', () => {
      if (this.isOpen) {
        this.positionCard();
      }
    });
  }

  public open(options: DateCalendarOpenOptions): void {
    this.selectedYear = clamp(options.year, MIN_YEAR, MAX_YEAR);
    this.selectedMonth = clamp(options.month, 1, 12);
    this.selectedDay = options.day;
    this.viewYear = this.selectedYear;
    this.viewMonth = this.selectedMonth;
    this.activeTimeZone = options.timeZone;
    this.activeAnchor = options.anchorEl;
    this.onSelectCb = options.onSelect;
    this.isOpen = true;
    this.backdropEl.hidden = false;

    this.setMode('days');
    this.positionCard();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdropEl.hidden = true;
    this.activeAnchor = null;
    this.onSelectCb = null;
  }

  private toggleMode(): void {
    this.setMode(this.mode === 'days' ? 'ym' : 'days');
  }

  private setMode(next: 'days' | 'ym'): void {
    this.mode = next;
    this.ymToggleBtn.classList.toggle('is-open', next === 'ym');
    this.navBtnsEl.hidden = next === 'ym';
    this.gridPanelEl.hidden = next === 'ym';
    this.ymPanelEl.hidden = next === 'days';

    if (next === 'ym') {
      this.ymTextEl.textContent = `${this.viewYear}年${this.viewMonth}月`;
      this.yearWheel.setValue(this.viewYear);
      this.monthWheel.setValue(this.viewMonth);
    } else {
      this.renderMonthGrid();
    }
  }

  private shiftMonth(delta: number): void {
    let m = this.viewMonth + delta;
    let y = this.viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y < MIN_YEAR || y > MAX_YEAR) return;
    this.viewYear = y;
    this.viewMonth = m;
    this.renderMonthGrid();
  }

  private applyYearMonthWheel(year: number, month: number): void {
    this.viewYear = clamp(year, MIN_YEAR, MAX_YEAR);
    this.viewMonth = clamp(month, 1, 12);
    this.ymTextEl.textContent = `${this.viewYear}年${this.viewMonth}月`;
    const maxDay = getMonthDays(this.viewYear)[this.viewMonth - 1];
    const clampedDay = Math.min(this.selectedDay, maxDay);
    this.selectedYear = this.viewYear;
    this.selectedMonth = this.viewMonth;
    this.selectedDay = clampedDay;
    this.onSelectCb?.(this.selectedYear, this.selectedMonth, this.selectedDay);
  }

  private selectDate(year: number, month: number, day: number): void {
    this.selectedYear = clamp(year, MIN_YEAR, MAX_YEAR);
    this.selectedMonth = clamp(month, 1, 12);
    const maxDay = getMonthDays(this.selectedYear)[this.selectedMonth - 1];
    this.selectedDay = clamp(day, 1, maxDay);
    this.viewYear = this.selectedYear;
    this.viewMonth = this.selectedMonth;
    this.renderMonthGrid();
    this.onSelectCb?.(this.selectedYear, this.selectedMonth, this.selectedDay);
  }

  private renderMonthGrid(): void {
    this.ymTextEl.textContent = `${this.viewYear}年${this.viewMonth}月`;
    this.daysGridEl.replaceChildren();

    const firstWeekday = new Date(this.viewYear, this.viewMonth - 1, 1).getDay();
    const totalDays = getMonthDays(this.viewYear)[this.viewMonth - 1];

    const now = new Date();
    const todayY = now.getFullYear();
    const todayM = now.getMonth() + 1;
    const todayD = now.getDate();

    // Map solar terms falling in this month so exact equinox/solstice days show a subtle pigment dot
    const termDotByDay = new Map<number, { name: string; color: string }>();
    for (const term of getSolarTermDetents(this.viewYear, this.activeTimeZone)) {
      if (term.year === this.viewYear && term.month === this.viewMonth) {
        termDotByDay.set(term.day, { name: term.name, color: term.colorToken });
      }
    }

    for (let i = 0; i < firstWeekday; i++) {
      const blank = document.createElement('span');
      blank.className = 'cal-day-blank';
      this.daysGridEl.appendChild(blank);
    }

    for (let d = 1; d <= totalDays; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day-btn';
      btn.dataset.day = String(d);

      const isSelected =
        this.viewYear === this.selectedYear &&
        this.viewMonth === this.selectedMonth &&
        d === this.selectedDay;
      const isToday = this.viewYear === todayY && this.viewMonth === todayM && d === todayD;

      if (isSelected) btn.classList.add('is-selected');
      if (isToday) btn.classList.add('is-today');

      const num = document.createElement('span');
      num.textContent = String(d);
      btn.appendChild(num);

      const termInfo = termDotByDay.get(d);
      if (termInfo) {
        btn.title = termInfo.name;
        const dot = document.createElement('span');
        dot.className = 'cal-term-dot';
        dot.style.background = termInfo.color;
        btn.appendChild(dot);
      }

      btn.addEventListener('click', () => this.selectDate(this.viewYear, this.viewMonth, d));
      this.daysGridEl.appendChild(btn);
    }
  }

  private positionCard(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (vw <= 960 || !this.activeAnchor) {
      this.cardEl.style.left = '';
      this.cardEl.style.top = '';
      this.cardEl.classList.add('is-centered');
      return;
    }

    this.cardEl.classList.remove('is-centered');
    const rect = this.activeAnchor.getBoundingClientRect();
    const cardW = 248;
    const cardH = 296;
    const margin = 14;

    let left = rect.right - cardW;
    left = Math.max(margin, Math.min(vw - cardW - margin, left));

    let top = rect.bottom + 8;
    if (top + cardH > vh - margin) {
      top = Math.max(margin, rect.top - cardH - 8);
    }

    this.cardEl.style.left = `${Math.round(left)}px`;
    this.cardEl.style.top = `${Math.round(top)}px`;
  }
}
