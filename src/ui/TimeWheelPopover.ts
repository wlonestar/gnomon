const ITEM_HEIGHT = 32;
const VISIBLE_ROWS = 5;
const PAD_ROWS = Math.floor(VISIBLE_ROWS / 2); // 2 rows above + 2 rows below center lens
const CYCLES = 3; // Repeat 0..N-1 three times so flicks wrap smoothly in both directions

export interface TimeWheelOpenOptions {
  title: string;
  subtitle?: string;
  hh: number;
  mm: number;
  anchorEl: HTMLElement;
  onChange: (hours: number) => void;
}

class WheelColumn {
  public readonly el: HTMLElement;
  private readonly count: number;
  private readonly items: HTMLElement[] = [];
  private value = 0;
  private onValueChange: (val: number) => void;
  private settleTimer: number | null = null;
  private suppressScrollEmit = false;

  // Desktop mouse pointer drag support (in addition to native touch flick & wheel)
  private mouseDragging = false;
  private dragMoved = false;
  private dragStartY = 0;
  private dragStartScrollTop = 0;

  constructor(count: number, ariaLabel: string, onValueChange: (val: number) => void) {
    this.count = count;
    this.onValueChange = onValueChange;

    this.el = document.createElement('div');
    this.el.className = 'wheel-col';
    this.el.setAttribute('role', 'listbox');
    this.el.setAttribute('aria-label', ariaLabel);
    this.el.tabIndex = 0;

    const topSpacer = document.createElement('div');
    topSpacer.className = 'wheel-spacer';
    topSpacer.style.height = `${PAD_ROWS * ITEM_HEIGHT}px`;
    this.el.appendChild(topSpacer);

    const total = count * CYCLES;
    for (let i = 0; i < total; i++) {
      const val = i % count;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'wheel-item';
      item.tabIndex = -1;
      item.dataset.idx = String(i);
      item.dataset.val = String(val);
      item.textContent = String(val).padStart(2, '0');
      item.addEventListener('click', () => {
        if (this.dragMoved) return;
        this.scrollToIndex(i, true);
      });
      this.el.appendChild(item);
      this.items.push(item);
    }

    const botSpacer = document.createElement('div');
    botSpacer.className = 'wheel-spacer';
    botSpacer.style.height = `${PAD_ROWS * ITEM_HEIGHT}px`;
    this.el.appendChild(botSpacer);

    this.bindEvents();
  }

  public setValue(val: number): void {
    const norm = ((Math.round(val) % this.count) + this.count) % this.count;
    this.value = norm;
    const midIdx = this.count + norm;
    this.suppressScrollEmit = true;
    this.el.scrollTop = midIdx * ITEM_HEIGHT;
    this.updateVisualDepth();
    window.requestAnimationFrame(() => {
      this.suppressScrollEmit = false;
      this.updateVisualDepth();
    });
  }

  public getValue(): number {
    return this.value;
  }

  private scrollToIndex(idx: number, smooth: boolean): void {
    this.el.scrollTo({
      top: idx * ITEM_HEIGHT,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }

  private recenterIfNearEdge(): void {
    const rawIdx = Math.round(this.el.scrollTop / ITEM_HEIGHT);
    const minSafe = Math.floor(this.count * 0.5);
    const maxSafe = Math.floor(this.count * 2.5);
    if (rawIdx < minSafe || rawIdx >= maxSafe) {
      const val = ((rawIdx % this.count) + this.count) % this.count;
      const midIdx = this.count + val;
      this.suppressScrollEmit = true;
      this.el.scrollTop = midIdx * ITEM_HEIGHT;
      this.updateVisualDepth();
      window.requestAnimationFrame(() => {
        this.suppressScrollEmit = false;
      });
    }
  }

  private updateVisualDepth(): void {
    const centerFloat = this.el.scrollTop / ITEM_HEIGHT;
    const minIdx = Math.max(0, Math.floor(centerFloat) - 4);
    const maxIdx = Math.min(this.items.length - 1, Math.ceil(centerFloat) + 4);

    for (let i = minIdx; i <= maxIdx; i++) {
      const item = this.items[i];
      const delta = i - centerFloat;
      const absD = Math.abs(delta);
      const isCentered = absD < 0.45;
      item.classList.toggle('is-centered', isCentered);

      if (absD < 0.08) {
        // Keep centered text completely untransformed for native crisp vector rendering
        item.style.transform = '';
        item.style.opacity = '1';
      } else {
        const clamped = Math.min(absD, 2.5);
        const scale = 1 - clamped * 0.07;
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
        this.updateVisualDepth();

        const rawIdx = Math.round(this.el.scrollTop / ITEM_HEIGHT);
        const nextVal = ((rawIdx % this.count) + this.count) % this.count;
        if (!this.suppressScrollEmit && nextVal !== this.value) {
          this.value = nextVal;
          this.onValueChange(nextVal);
        }

        if (this.settleTimer !== null) {
          window.clearTimeout(this.settleTimer);
        }
        this.settleTimer = window.setTimeout(() => {
          this.settleTimer = null;
          this.recenterIfNearEdge();
        }, 160);
      },
      { passive: true }
    );

    // Keyboard arrow support when column is focused
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = Math.round(this.el.scrollTop / ITEM_HEIGHT);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        this.scrollToIndex(curIdx + delta, true);
      }
    });

    // Desktop mouse-drag rolling (lets desktop users flick/drag just like on iPhone)
    this.el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouseDragging = true;
      this.dragMoved = false;
      this.dragStartY = e.clientY;
      this.dragStartScrollTop = this.el.scrollTop;
      this.el.classList.add('is-dragging');
      this.el.setPointerCapture(e.pointerId);
    });

    this.el.addEventListener('pointermove', (e) => {
      if (!this.mouseDragging) return;
      const dy = e.clientY - this.dragStartY;
      if (Math.abs(dy) > 3) {
        this.dragMoved = true;
      }
      this.el.scrollTop = this.dragStartScrollTop - dy;
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.mouseDragging) return;
      this.mouseDragging = false;
      this.el.classList.remove('is-dragging');
      if (this.el.hasPointerCapture(e.pointerId)) {
        this.el.releasePointerCapture(e.pointerId);
      }
      if (this.dragMoved) {
        const snappedIdx = Math.round(this.el.scrollTop / ITEM_HEIGHT);
        this.scrollToIndex(snappedIdx, true);
        // Reset dragMoved on next tick so subsequent click isn't eaten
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
 * Apple iOS 26 Liquid Glass Alarm-style two-column (HH : MM) drum wheel popover.
 * Works identically via touch momentum flick on iPhone/Android and wheel/drag/click on desktop.
 */
export class TimeWheelPopover {
  private readonly backdropEl: HTMLElement;
  private readonly cardEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private readonly hourCol: WheelColumn;
  private readonly minCol: WheelColumn;

  private isOpen = false;
  private currentOnChange: ((hours: number) => void) | null = null;
  private activeAnchor: HTMLElement | null = null;

  constructor(mountParent: HTMLElement) {
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'wheel-backdrop';
    this.backdropEl.hidden = true;

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'wheel-popover';
    this.cardEl.setAttribute('role', 'dialog');
    this.cardEl.setAttribute('aria-modal', 'true');
    this.cardEl.setAttribute('aria-label', '选择时间');

    const head = document.createElement('div');
    head.className = 'wheel-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'wheel-title-wrap';
    this.titleEl = document.createElement('span');
    this.titleEl.className = 'wheel-title';
    this.subEl = document.createElement('span');
    this.subEl.className = 'wheel-sub';
    titleWrap.append(this.titleEl, this.subEl);

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'wheel-done-btn';
    doneBtn.setAttribute('aria-label', '完成');
    doneBtn.innerHTML = `<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M4 9.5L7.5 13L14 5.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    doneBtn.addEventListener('click', () => this.close());

    head.append(titleWrap, doneBtn);

    const body = document.createElement('div');
    body.className = 'wheel-body';

    // Iconic Apple Liquid Glass center selection lens bar across both columns
    const lens = document.createElement('div');
    lens.className = 'wheel-lens';
    lens.setAttribute('aria-hidden', 'true');

    const sep = document.createElement('span');
    sep.className = 'wheel-colon';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = ':';

    this.hourCol = new WheelColumn(24, '小时', () => this.emitChange());
    this.minCol = new WheelColumn(60, '分钟', () => this.emitChange());

    body.append(lens, this.hourCol.el, sep, this.minCol.el);
    this.cardEl.append(head, body);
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

  public open(options: TimeWheelOpenOptions): void {
    this.titleEl.textContent = options.title;
    if (options.subtitle) {
      this.subEl.textContent = options.subtitle;
      this.subEl.hidden = false;
    } else {
      this.subEl.hidden = true;
    }

    this.currentOnChange = options.onChange;
    this.activeAnchor = options.anchorEl;
    this.isOpen = true;
    this.backdropEl.hidden = false;

    this.positionCard();

    // Initialize wheel scroll positions after layout is unhidden
    this.hourCol.setValue(options.hh);
    this.minCol.setValue(options.mm);
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdropEl.hidden = true;
    this.currentOnChange = null;
    this.activeAnchor = null;
  }

  private emitChange(): void {
    if (!this.currentOnChange) return;
    const h = this.hourCol.getValue();
    const m = this.minCol.getValue();
    this.currentOnChange(h + m / 60);
  }

  private positionCard(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // On mobile (<= 960px), center cleanly like Apple's native iOS 26 Calendar / Time popover
    if (vw <= 960 || !this.activeAnchor) {
      this.cardEl.style.left = '';
      this.cardEl.style.top = '';
      this.cardEl.classList.add('is-centered');
      return;
    }

    this.cardEl.classList.remove('is-centered');
    const rect = this.activeAnchor.getBoundingClientRect();
    const cardW = 192;
    const cardH = 216;
    const margin = 14;

    // Position neatly to the left of the floating rail or right above/below the anchor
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
