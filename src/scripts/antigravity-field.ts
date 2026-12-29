/**
 * Antigravity tarzı akışkan nokta dalgası (<canvas>, sıfır bağımlılık).
 * - Sağ üst ve sol altta yoğunlaşan ışıklı zarif beyaz/buz-mavisi dalga şeritleri
 * - Elips halkaları ve çizgiler yok; yalnızca ince keskin nokta matrisi
 * - İmlece yumuşak yakınlık tepkisi ve sönümleme
 * - devicePixelRatio keskinliği, IntersectionObserver & visibility duraklatma
 * - prefers-reduced-motion: reduce altında tek statik kare (rAF yok)
 * - MutationObserver ile [data-theme] değişimine anında uyum
 */

interface DotNode {
  bx: number;
  by: number;
  nx: number;
  ny: number;
  clusterWeight: number;
  ribbonFactor: number;
  phase: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
}

interface DotPalette {
  rgbHighlight: string;
  rgbSubtle: string;
  maxAlpha: number;
}

const LIGHT_DOT_PALETTE: DotPalette = {
  rgbHighlight: '255, 255, 255',
  rgbSubtle: '98, 148, 228',
  maxAlpha: 0.78,
};

const DARK_DOT_PALETTE: DotPalette = {
  rgbHighlight: '226, 238, 255',
  rgbSubtle: '126, 174, 255',
  maxAlpha: 0.44,
};

class DotWaveCanvasController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly reducedMotionQuery: MediaQueryList;

  private width = 0;
  private height = 0;
  private dpr = 1;
  private dots: DotNode[] = [];
  private palette: DotPalette = LIGHT_DOT_PALETTE;

  private isVisible = true;
  private isDocHidden = false;
  private reducedMotion = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedSec = 0;

  private pointerActive = false;
  private pointerX = 0;
  private pointerY = 0;

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private themeObserver: MutationObserver | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }

    this.canvas = canvas;
    this.ctx = context;
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.reducedMotionQuery.matches;
    this.isDocHidden = document.hidden;

    this.syncThemePalette();
    this.measureAndBuildGrid();
    this.bindEvents();
    this.renderFrame(0);
    this.syncLoopState();
  }

  private syncThemePalette(): void {
    const theme = document.documentElement.getAttribute('data-theme');
    this.palette = theme === 'dark' ? DARK_DOT_PALETTE : LIGHT_DOT_PALETTE;
  }

  private measureAndBuildGrid(): void {
    const rect = this.canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    const changed = nextW !== this.width || nextH !== this.height || nextDpr !== this.dpr;
    if (!changed && this.dots.length > 0) return;

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    const spacing = this.width < 640 ? 18 : 16;
    const cols = Math.ceil(this.width / spacing) + 2;
    const rows = Math.ceil(this.height / spacing) + 2;
    const offsetX = (this.width - (cols - 1) * spacing) * 0.5;
    const offsetY = (this.height - (rows - 1) * spacing) * 0.5;

    const nodes: DotNode[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Hafif kavisli akışkan ızgara (Antigravity 3D nokta perdesi hissi)
        const baseNx = (offsetX + c * spacing) / Math.max(1, this.width);
        const baseNy = (offsetY + r * spacing) / Math.max(1, this.height);
        const bendY = Math.sin(baseNx * Math.PI * 1.45 - 0.4) * 26;
        const bendX = Math.cos(baseNy * Math.PI * 1.3) * 14;

        const bx = offsetX + c * spacing + bendX;
        const by = offsetY + r * spacing + bendY;
        const nx = bx / Math.max(1, this.width);
        const ny = by / Math.max(1, this.height);

        // Sağ üst (0.80, 0.14) ve sol alt (0.14, 0.86) akışkan nokta şeritleri
        const dxTR = (nx - 0.78) / 0.34;
        const dyTR = (ny - 0.16) / 0.42;
        const trGlow = Math.exp(-(dxTR * dxTR + dyTR * dyTR) * 1.35);

        const dxBL = (nx - 0.12) / 0.36;
        const dyBL = (ny - 0.88) / 0.40;
        const blGlow = Math.exp(-(dxBL * dxBL + dyBL * dyBL) * 1.4);

        const clusterWeight = Math.min(1, Math.max(trGlow, blGlow));
        if (clusterWeight < 0.09) continue;

        // Kavisli şerit yoğunluğu (bazı dalga bantları parlak beyaz, araları yumuşak)
        const ribbonWave = (Math.sin((nx * 6.5 - ny * 4.8) * Math.PI * 0.45) + 1) * 0.5;

        nodes.push({
          bx,
          by,
          nx,
          ny,
          clusterWeight,
          ribbonFactor: 0.45 + ribbonWave * 0.55,
          phase: nx * 5.2 + ny * 3.9,
          ox: 0,
          oy: 0,
          vx: 0,
          vy: 0,
        });
      }
    }

    this.dots = nodes;
  }

  private bindEvents(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.measureAndBuildGrid();
        if (this.reducedMotion || !this.isVisible) {
          this.renderFrame(0);
        }
      });
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', this.onWindowResize, { passive: true });
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isVisible = entry.isIntersecting;
          this.syncLoopState();
        },
        { threshold: 0.01 },
      );
      this.intersectionObserver.observe(this.canvas);
    }

    this.themeObserver = new MutationObserver(() => {
      this.syncThemePalette();
      if (this.reducedMotion || this.rafId === null) {
        this.renderFrame(0);
      }
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotionQuery.addEventListener('change', this.onReducedMotionChange);
  }

  private readonly onWindowResize = (): void => {
    this.measureAndBuildGrid();
    if (this.reducedMotion) this.renderFrame(0);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.reducedMotion || !this.isVisible || event.pointerType === 'touch') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerActive = true;
    this.pointerX = event.clientX - rect.left;
    this.pointerY = event.clientY - rect.top;
  };

  private readonly onPointerLeave = (): void => {
    this.pointerActive = false;
  };

  private readonly onVisibilityChange = (): void => {
    this.isDocHidden = document.hidden;
    this.syncLoopState();
  };

  private readonly onReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    this.syncLoopState();
    if (this.reducedMotion) {
      this.renderFrame(0);
    }
  };

  private syncLoopState(): void {
    const shouldRun = this.isVisible && !this.isDocHidden && !this.reducedMotion;
    if (shouldRun && this.rafId === null) {
      this.lastTimestamp = performance.now();
      this.rafId = window.requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly tick = (timestamp: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    this.elapsedSec += dt;

    this.renderFrame(dt);

    if (this.isVisible && !this.isDocHidden && !this.reducedMotion) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
    }
  };

  private renderFrame(dt: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    if (w <= 1 || h <= 1) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const interactionRadius = 150;
    const interactionRadiusSq = interactionRadius * interactionRadius;
    const damping = dt > 0 ? Math.pow(0.04, dt) : 1;
    const springStrength = 6.5;

    for (let i = 0; i < this.dots.length; i++) {
      const d = this.dots[i];

      const wave = (Math.sin(d.phase - this.elapsedSec * 0.9) + 1) * 0.5;
      const floatY = Math.sin(d.phase + this.elapsedSec * 0.8) * 3.8 * d.clusterWeight;
      const floatX = Math.cos(d.phase * 0.75 + this.elapsedSec * 0.55) * 2.2 * d.clusterWeight;

      const baseX = d.bx + floatX;
      const baseY = d.by + floatY;

      if (dt > 0) {
        d.vx += -d.ox * springStrength * dt;
        d.vy += -d.oy * springStrength * dt;

        if (this.pointerActive) {
          const curX = baseX + d.ox;
          const curY = baseY + d.oy;
          const dx = curX - this.pointerX;
          const dy = curY - this.pointerY;
          const distSq = dx * dx + dy * dy;

          if (distSq > 0.5 && distSq < interactionRadiusSq) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / interactionRadius;
            const force = falloff * falloff * 280 * dt;
            d.vx += (dx / dist) * force;
            d.vy += (dy / dist) * force;
          }
        }

        d.vx *= damping;
        d.vy *= damping;
        d.ox += d.vx * dt;
        d.oy += d.vy * dt;
      }

      const x = baseX + d.ox;
      const y = baseY + d.oy;

      const intensity = d.clusterWeight * d.ribbonFactor * (0.55 + wave * 0.45);
      if (intensity <= 0.05) continue;

      const radius = 0.8 + intensity * 1.15;
      const alpha = Math.min(this.palette.maxAlpha, intensity * this.palette.maxAlpha);
      const rgb = intensity > 0.28 ? this.palette.rgbHighlight : this.palette.rgbSubtle;

      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const initializedCanvases = new WeakSet<HTMLCanvasElement>();

export function initAntigravityFields(): void {
  const canvases = document.querySelectorAll<HTMLCanvasElement>('canvas[data-antigravity-field]');
  canvases.forEach((canvas) => {
    if (initializedCanvases.has(canvas)) return;
    initializedCanvases.add(canvas);
    try {
      new DotWaveCanvasController(canvas);
    } catch {
      // Canvas 2D desteklenmiyorsa yumuşak CSS mesh arka planı ile devam edilir
    }
  });
}
