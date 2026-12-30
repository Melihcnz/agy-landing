import { SITE, buildRegisterUrl, type BillingCycle } from '../config/site';
import {
  FALLBACK_PLANS_DATA,
  buildingsToSlider,
  formatCurrencySymbol,
  formatKurusToAmount,
  formatLimitLabel,
  getMonthlyBasisKurus,
  getPlanDisplayMetrics,
  sliderToBuildings,
  sliderToUnits,
  unitsToSlider,
  type PublicPlan,
  type PublicPlansApiResponse,
  type PublicPlansPayload,
} from '../config/pricing';

const trDecimalFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const trRateFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const trIntFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function copyTextWithFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function flashButtonLabel(button: HTMLButtonElement, successText: string): void {
  const target = button.querySelector<HTMLElement>('[data-btn-label]') ?? button;
  const original = target.dataset.originalLabel ?? target.textContent ?? '';
  if (!target.dataset.originalLabel) {
    target.dataset.originalLabel = original;
  }
  target.textContent = successText;
  window.setTimeout(() => {
    target.textContent = target.dataset.originalLabel ?? original;
  }, 2200);
}

function initUtilityButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.dataset.copyText;
      if (!text) return;
      void copyTextWithFallback(text).then((ok) => {
        if (ok) flashButtonLabel(btn, 'Kopyalandı ✓');
      });
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-print-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.print();
    });
  });
}

/* ============================================================================
   0. YUMUŞAK SCROLL-REVEAL & NAVBAR AKTİF BÖLÜM VURGUSU
   ============================================================================ */
function initScrollReveal(): void {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (targets.length === 0) return;

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
    return;
  }

  function revealElement(el: HTMLElement): void {
    if (!el.classList.contains('reveal-ready')) return;
    el.classList.remove('reveal-ready');
    el.classList.add('reveal-animating');

    let cleaned = false;
    const cleanup = (): void => {
      if (cleaned) return;
      cleaned = true;
      el.classList.remove('reveal-animating');
      el.removeEventListener('transitionend', onTransitionEnd);
    };

    const onTransitionEnd = (event: TransitionEvent): void => {
      if (event.target !== el) return;
      if (event.propertyName === 'opacity' || event.propertyName === 'transform') {
        cleanup();
      }
    };

    el.addEventListener('transitionend', onTransitionEnd);
    // Güvenli temizlik (maks. gecikme 275ms + geçiş 480ms + pay)
    window.setTimeout(cleanup, 900);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        observer.unobserve(el);
        revealElement(el);
      }
    },
    { threshold: 0.04, rootMargin: '0px 0px -24px 0px' },
  );

  // Gözlemci alt eşiğiyle (-24px) hizalı katlama sınırı; görünür alandakileri asla gizleme
  const foldY = Math.max(0, window.innerHeight - 16);
  for (const el of targets) {
    if (el.getBoundingClientRect().top > foldY) {
      el.classList.add('reveal-ready');
      observer.observe(el);
    }
  }
}

function initNavbarScrollSpy(): void {
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-section]'));
  if (navLinks.length === 0) return;

  const sectionMap = new Map<string, HTMLAnchorElement>();
  const sections: HTMLElement[] = [];

  for (const link of navLinks) {
    const id = link.dataset.navSection;
    if (!id) continue;
    const sectionEl = document.getElementById(id);
    if (sectionEl) {
      sectionMap.set(id, link);
      sections.push(sectionEl);
    }
  }

  if (sections.length === 0) return;

  let rafScheduled = false;

  function syncActiveLink(): void {
    rafScheduled = false;
    const headerOffset = 104;
    const probeY = headerOffset + window.innerHeight * 0.22;
    let activeId: string | null = null;

    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom > headerOffset) {
        activeId = sec.id;
      }
    }

    for (const [id, link] of sectionMap.entries()) {
      link.classList.toggle('is-active', activeId !== null && id === activeId);
    }
  }

  function scheduleSync(): void {
    if (rafScheduled) return;
    rafScheduled = true;
    window.requestAnimationFrame(syncActiveLink);
  }

  window.addEventListener('scroll', scheduleSync, { passive: true });
  window.addEventListener('resize', scheduleSync, { passive: true });
  syncActiveLink();
}

/* ============================================================================
   1. GERÇEK ÜRÜN VİTRİNİ SEKMELERİ (Opacity Geçişli) & LIGHTBOX
   ============================================================================ */
function initProductShowcase(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-showcase-tab]'));
  const slides = Array.from(document.querySelectorAll<HTMLElement>('[data-showcase-slide]'));
  if (tabs.length === 0 || slides.length === 0) return;

  const descriptionEl = document.querySelector<HTMLElement>('[data-showcase-description]');
  const expandBtn = document.querySelector<HTMLButtonElement>('[data-showcase-expand]');
  const jumpLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-showcase-jump]'));

  function activateSlide(slideKey: string, centerTab = false): void {
    let activeTab: HTMLButtonElement | null = null;
    for (const tab of tabs) {
      const isSelected = tab.dataset.showcaseTab === slideKey;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.classList.toggle('capsule-active', isSelected);
      tab.classList.toggle('capsule-inactive', !isSelected);
      if (isSelected) activeTab = tab;
    }

    if (centerTab && activeTab && typeof activeTab.scrollIntoView === 'function') {
      activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    for (const slide of slides) {
      const isTarget = slide.dataset.showcaseSlide === slideKey;
      slide.classList.toggle('is-active', isTarget);
      slide.setAttribute('aria-hidden', String(!isTarget));
      const trigger = slide.querySelector<HTMLButtonElement>('[data-lightbox-trigger]');
      if (trigger) {
        trigger.tabIndex = isTarget ? 0 : -1;
      }

      if (isTarget) {
        const img = slide.querySelector<HTMLImageElement>('img');
        if (img && img.loading === 'lazy' && !img.complete) {
          img.loading = 'eager';
        }
        if (descriptionEl && slide.dataset.slideDescription) {
          descriptionEl.textContent = slide.dataset.slideDescription;
        }
        if (expandBtn) {
          if (slide.dataset.slideSrc) expandBtn.dataset.lightboxSrc = slide.dataset.slideSrc;
          if (slide.dataset.slideAlt) expandBtn.dataset.lightboxAlt = slide.dataset.slideAlt;
          if (slide.dataset.slideTitle) expandBtn.dataset.lightboxTitle = slide.dataset.slideTitle;
          if (slide.dataset.slideDescription) {
            expandBtn.dataset.lightboxSubtitle = slide.dataset.slideDescription;
          }
        }
      }
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.showcaseTab;
      if (key) activateSlide(key, true);
    });

    tab.addEventListener('keydown', (event) => {
      let nextIndex: number | null = null;
      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      }
      if (nextIndex === null) return;
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      const nextKey = nextTab?.dataset.showcaseTab;
      if (nextTab && nextKey) {
        activateSlide(nextKey, true);
        nextTab.focus();
      }
    });
  });

  jumpLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetTab = link.dataset.showcaseJump;
      if (!targetTab) return;
      event.preventDefault();
      activateSlide(targetTab, true);
      const showcaseAnchor = document.getElementById('ozellikler');
      showcaseAnchor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function initProductLightbox(): void {
  const modal = document.querySelector<HTMLElement>('[data-lightbox]');
  if (!modal) return;

  const imgEl = modal.querySelector<HTMLImageElement>('[data-lightbox-image]');
  const titleEl = modal.querySelector<HTMLElement>('[data-lightbox-title]');
  const subtitleEl = modal.querySelector<HTMLElement>('[data-lightbox-subtitle]');
  const closeBtn = modal.querySelector<HTMLButtonElement>('[data-lightbox-close]');
  const backdrop = modal.querySelector<HTMLElement>('[data-lightbox-backdrop]');
  const triggers = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-lightbox-trigger]'));

  if (!imgEl || triggers.length === 0) return;

  let activeTrigger: HTMLButtonElement | null = null;
  let closeTimer: number | null = null;

  const prefersReducedMotion = (): boolean =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function openLightbox(trigger: HTMLButtonElement): void {
    const src = trigger.dataset.lightboxSrc;
    if (!src || !modal || !imgEl) return;

    if (closeTimer !== null) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }

    activeTrigger = trigger;
    imgEl.src = src;
    imgEl.alt = trigger.dataset.lightboxAlt ?? '';
    if (titleEl) titleEl.textContent = trigger.dataset.lightboxTitle ?? '';
    if (subtitleEl) subtitleEl.textContent = trigger.dataset.lightboxSubtitle ?? '';

    modal.hidden = false;
    document.documentElement.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      modal.classList.add('is-open');
      closeBtn?.focus();
    });
  }

  function closeLightbox(): void {
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    document.documentElement.style.overflow = '';

    const finishClose = (): void => {
      modal.hidden = true;
      if (imgEl) imgEl.removeAttribute('src');
      activeTrigger?.focus();
      activeTrigger = null;
    };

    if (prefersReducedMotion()) {
      finishClose();
    } else {
      closeTimer = window.setTimeout(() => {
        closeTimer = null;
        finishClose();
      }, 220);
    }
  }

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => openLightbox(trigger));
  });

  closeBtn?.addEventListener('click', closeLightbox);
  backdrop?.addEventListener('click', closeLightbox);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) {
      event.preventDefault();
      closeLightbox();
    }
  });
}

/* ============================================================================
   1B. SEKMELİ PANELLER (Rol Bazlı Ürün Turu)
   ============================================================================ */
function initTabGroup(
  tabSelector: string,
  panelSelector: string,
  tabDataAttr: 'roleTab',
  panelDataAttr: 'rolePanel',
): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(tabSelector));
  const panels = Array.from(document.querySelectorAll<HTMLElement>(panelSelector));
  if (tabs.length === 0 || panels.length === 0) return;

  function activateTab(tabKey: string): void {
    for (const tab of tabs) {
      const isSelected = tab.dataset[tabDataAttr] === tabKey;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.classList.toggle('capsule-active', isSelected);
      tab.classList.toggle('capsule-inactive', !isSelected);
    }

    for (const panel of panels) {
      const isTarget = panel.dataset[panelDataAttr] === tabKey;
      panel.hidden = !isTarget;
      if (isTarget) {
        panel.classList.remove('mockup-panel-enter');
        void panel.offsetWidth;
        panel.classList.add('mockup-panel-enter');
      }
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset[tabDataAttr];
      if (key) activateTab(key);
    });

    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const nextIndex =
        event.key === 'ArrowRight'
          ? (index + 1) % tabs.length
          : (index - 1 + tabs.length) % tabs.length;
      const nextTab = tabs[nextIndex];
      const nextKey = nextTab?.dataset[tabDataAttr];
      if (nextTab && nextKey) {
        activateTab(nextKey);
        nextTab.focus();
      }
    });
  });
}

/* ============================================================================
   2. CANLI FİYATLANDIRMA & DAİRE BAŞI MALİYET / PAKET BULUCU
   ============================================================================ */
function isValidPlan(candidate: unknown): candidate is PublicPlan {
  if (!candidate || typeof candidate !== 'object') return false;
  const p = candidate as Record<string, unknown>;
  return (
    typeof p.code === 'string' &&
    p.code.trim().length > 0 &&
    typeof p.name === 'string' &&
    typeof p.monthlyPriceKurus === 'number' &&
    Number.isFinite(p.monthlyPriceKurus)
  );
}

function normalizePlan(raw: PublicPlan): PublicPlan {
  return {
    code: raw.code,
    name: raw.name,
    tagline: typeof raw.tagline === 'string' ? raw.tagline : '',
    maxBuildings: typeof raw.maxBuildings === 'number' ? raw.maxBuildings : null,
    maxUnits: typeof raw.maxUnits === 'number' ? raw.maxUnits : null,
    monthlyPriceKurus: raw.monthlyPriceKurus,
    yearlyPriceKurus:
      typeof raw.yearlyPriceKurus === 'number' && Number.isFinite(raw.yearlyPriceKurus) && raw.yearlyPriceKurus > 0
        ? raw.yearlyPriceKurus
        : raw.monthlyPriceKurus * 10,
    currency: typeof raw.currency === 'string' && raw.currency ? raw.currency : 'TRY',
    isRecommended: Boolean(raw.isRecommended),
    features: Array.isArray(raw.features)
      ? raw.features.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
  };
}

function createCheckIcon(isRecommended: boolean): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute(
    'class',
    isRecommended
      ? 'h-4 w-4 shrink-0 text-[var(--text-primary)] mt-0.5'
      : 'h-4 w-4 shrink-0 text-[var(--text-muted)] mt-0.5',
  );
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute(
    'd',
    'M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z',
  );
  path.setAttribute('clip-rule', 'evenodd');
  svg.appendChild(path);
  return svg;
}

function buildPlanCard(
  plan: PublicPlan,
  cycle: BillingCycle,
  trialDays: number,
  animatePrice: boolean,
  isCalculatorMatch: boolean,
): HTMLElement {
  const metrics = getPlanDisplayMetrics(plan, cycle);
  const isRecommended = plan.isRecommended;

  const card = document.createElement('article');
  card.setAttribute('data-plan-code', plan.code);
  card.className = isRecommended
    ? 'glass-card-featured relative flex flex-col rounded-3xl p-6 sm:p-7'
    : 'glass-card glass-card-hover relative flex flex-col rounded-3xl p-6 sm:p-7';

  if (isCalculatorMatch) {
    card.classList.add(
      'border-[var(--text-primary)]',
      'shadow-[0_0_0_4px_var(--accent-positive-soft)]',
    );
  }

  const content = document.createElement('div');
  content.className = 'flex flex-col flex-1';

  const header = document.createElement('div');
  const titleRow = document.createElement('div');
  titleRow.className = 'flex items-center justify-between gap-2';

  const title = document.createElement('h3');
  title.className = 'text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]';
  title.textContent = plan.name;
  titleRow.appendChild(title);

  if (isRecommended) {
    const recTag = document.createElement('span');
    recTag.className =
      'rounded-full bg-[var(--cta-bg)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--cta-text)] shrink-0';
    recTag.textContent = 'Önerilen';
    titleRow.appendChild(recTag);
  }
  header.appendChild(titleRow);

  const tagline = document.createElement('p');
  tagline.className = 'mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)] min-h-[2.25rem]';
  tagline.textContent = plan.tagline;
  header.appendChild(tagline);

  const limits = document.createElement('div');
  limits.className =
    'mt-4 inline-flex items-center glass-inner rounded-full px-3 py-1 mono-num text-[11px] font-medium text-[var(--text-secondary)]';
  limits.textContent = formatLimitLabel(plan.maxBuildings, plan.maxUnits);
  header.appendChild(limits);
  content.appendChild(header);

  const priceWrap = document.createElement('div');
  priceWrap.className = animatePrice
    ? 'mt-6 pb-6 border-b border-[var(--border-hairline)] pricing-swap'
    : 'mt-6 pb-6 border-b border-[var(--border-hairline)]';

  const priceRow = document.createElement('div');
  priceRow.className = 'flex items-baseline gap-1 flex-wrap';

  const currencySpan = document.createElement('span');
  currencySpan.className = 'mono-num text-lg font-normal text-[var(--text-secondary)]';
  currencySpan.textContent = metrics.symbol;
  priceRow.appendChild(currencySpan);

  const amountSpan = document.createElement('span');
  amountSpan.className = 'mono-num text-3xl sm:text-4xl font-light tracking-[-0.03em] text-[var(--text-primary)]';
  amountSpan.textContent = metrics.primaryAmount;
  priceRow.appendChild(amountSpan);

  const suffixSpan = document.createElement('span');
  suffixSpan.className = 'text-sm text-[var(--text-muted)]';
  suffixSpan.textContent = metrics.periodSuffix;
  priceRow.appendChild(suffixSpan);

  if (metrics.strikethroughAmount) {
    const strike = document.createElement('span');
    strike.className = 'ml-1.5 mono-num text-sm text-[var(--text-muted)] line-through opacity-70';
    strike.textContent = metrics.strikethroughAmount;
    priceRow.appendChild(strike);
  }
  priceWrap.appendChild(priceRow);

  const subRow = document.createElement('p');
  subRow.className = 'mt-2 text-xs text-[var(--text-muted)] min-h-[2.25rem] leading-relaxed';
  subRow.textContent = metrics.savingsBadge
    ? `${metrics.billingSubtext} · ${metrics.savingsBadge}`
    : metrics.billingSubtext;
  priceWrap.appendChild(subRow);
  content.appendChild(priceWrap);

  const featureList = document.createElement('ul');
  featureList.className = 'mt-6 space-y-3 flex-1';

  for (const feature of plan.features) {
    const li = document.createElement('li');
    li.className = 'flex items-start gap-2.5 text-sm text-[var(--text-secondary)]';
    li.appendChild(createCheckIcon(isRecommended));
    const text = document.createElement('span');
    text.textContent = feature;
    li.appendChild(text);
    featureList.appendChild(li);
  }
  content.appendChild(featureList);

  const ctaWrap = document.createElement('div');
  ctaWrap.className = 'mt-8';

  const cta = document.createElement('a');
  cta.href = buildRegisterUrl(plan.code, cycle);
  cta.className = isRecommended
    ? 'btn-primary inline-flex w-full items-center justify-center rounded-full px-4 py-3 text-sm font-semibold'
    : 'btn-soft inline-flex w-full items-center justify-center rounded-full px-4 py-3 text-sm font-medium';
  cta.textContent = `${trialDays} Gün Ücretsiz Başla`;
  ctaWrap.appendChild(cta);
  content.appendChild(ctaWrap);

  card.appendChild(content);
  return card;
}

function findCheapestFittingPlan(
  plans: PublicPlan[],
  buildings: number,
  units: number,
  cycle: BillingCycle,
): PublicPlan | null {
  const fitting = plans.filter((plan) => {
    const bLimit =
      plan.maxBuildings === null || plan.maxBuildings <= 0 ? Number.POSITIVE_INFINITY : plan.maxBuildings;
    const uLimit =
      plan.maxUnits === null || plan.maxUnits <= 0 ? Number.POSITIVE_INFINITY : plan.maxUnits;
    return bLimit >= buildings && uLimit >= units;
  });

  if (fitting.length === 0) return null;

  return fitting.sort((a, b) => {
    const priceA = cycle === 'YEARLY' ? a.yearlyPriceKurus : a.monthlyPriceKurus;
    const priceB = cycle === 'YEARLY' ? b.yearlyPriceKurus : b.monthlyPriceKurus;
    return priceA - priceB;
  })[0];
}

function initPricingAndCalculator(): void {
  const grid = document.getElementById('pricing-grid');
  if (!grid) return;
  const gridEl: HTMLElement = grid;

  const monthlyBtn = document.querySelector<HTMLButtonElement>('[data-cycle-btn="MONTHLY"]');
  const yearlyBtn = document.querySelector<HTMLButtonElement>('[data-cycle-btn="YEARLY"]');
  const trialDaySpans = document.querySelectorAll<HTMLElement>('[data-trial-days]');

  const buildingsInput = document.getElementById('calc-buildings-input') as HTMLInputElement | null;
  const buildingsRange = document.getElementById('calc-buildings-range') as HTMLInputElement | null;
  const unitsInput = document.getElementById('calc-units-input') as HTMLInputElement | null;
  const unitsRange = document.getElementById('calc-units-range') as HTMLInputElement | null;
  const calcPlanName = document.querySelector<HTMLElement>('[data-calc-plan-name]');
  const calcPlanLimits = document.querySelector<HTMLElement>('[data-calc-plan-limits]');
  const calcCycleBadge = document.querySelector<HTMLElement>('[data-calc-cycle-badge]');
  const calcPerUnit = document.querySelector<HTMLElement>('[data-calc-per-unit]');
  const calcPerUnitSuffix = document.querySelector<HTMLElement>('[data-calc-per-unit-suffix]');
  const calcTotalPrice = document.querySelector<HTMLElement>('[data-calc-total-price]');
  const calcTotalSuffix = document.querySelector<HTMLElement>('[data-calc-total-suffix]');
  const calcBillingNote = document.querySelector<HTMLElement>('[data-calc-billing-note]');
  const calcTimeSaved = document.querySelector<HTMLElement>('[data-calc-time-saved]');
  const calcCta = document.querySelector<HTMLAnchorElement>('[data-calc-cta]');
  const calcCtaLabel = document.querySelector<HTMLElement>('[data-calc-cta-label]');
  const presetBtns = document.querySelectorAll<HTMLButtonElement>('[data-calc-preset-buildings]');
  const solutionLinks = document.querySelectorAll<HTMLAnchorElement>('[data-solution-buildings]');

  let activeCycle: BillingCycle = 'YEARLY';
  let currentData: PublicPlansPayload = FALLBACK_PLANS_DATA;
  let buildingsCount = 1;
  let unitsCount = 48;
  let userTouchedCalculator = false;

  function updateToggleUI(): void {
    if (monthlyBtn && yearlyBtn) {
      const isMonthly = activeCycle === 'MONTHLY';
      monthlyBtn.setAttribute('aria-pressed', String(isMonthly));
      yearlyBtn.setAttribute('aria-pressed', String(!isMonthly));
      monthlyBtn.classList.toggle('capsule-active', isMonthly);
      monthlyBtn.classList.toggle('capsule-inactive', !isMonthly);
      yearlyBtn.classList.toggle('capsule-active', !isMonthly);
      yearlyBtn.classList.toggle('capsule-inactive', isMonthly);
    }
  }

  function syncPresetButtons(): void {
    presetBtns.forEach((btn) => {
      const b = Number(btn.dataset.calcPresetBuildings ?? '0');
      const u = Number(btn.dataset.calcPresetUnits ?? '0');
      const isActive = b === buildingsCount && u === unitsCount;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.classList.toggle('capsule-active', isActive);
      btn.classList.toggle('btn-soft', !isActive);
    });
  }

  function updateCalculatorUI(): PublicPlan | null {
    syncPresetButtons();
    const matched = findCheapestFittingPlan(currentData.plans, buildingsCount, unitsCount, activeCycle);

    const estimatedHours = Math.max(3, Math.round(unitsCount * 0.085 + buildingsCount * 0.9));
    if (calcTimeSaved) {
      calcTimeSaved.textContent = `~${trIntFormatter.format(estimatedHours)} saat / ay`;
    }

    if (calcCycleBadge) {
      calcCycleBadge.textContent =
        activeCycle === 'YEARLY' ? 'Yıllık · 2 Ay Ücretsiz' : 'Aylık · Taahhütsüz';
    }

    if (!matched) {
      if (calcPlanName) calcPlanName.textContent = 'Özel Kurumsal Ölçek';
      if (calcPlanLimits) {
        calcPlanLimits.textContent = `${trIntFormatter.format(buildingsCount)} Bina · ${trIntFormatter.format(unitsCount)} Daire`;
      }
      if (calcPerUnit) calcPerUnit.textContent = 'Özel Teklif';
      if (calcPerUnitSuffix) calcPerUnitSuffix.hidden = true;
      if (calcTotalPrice) calcTotalPrice.textContent = 'İletişime Geçin';
      if (calcTotalSuffix) calcTotalSuffix.hidden = true;
      if (calcBillingNote) calcBillingNote.textContent = 'Yüksek hacimli portföyler için özel plan';
      if (calcCta) calcCta.href = '/iletisim';
      if (calcCtaLabel) calcCtaLabel.textContent = 'Kurumsal Teklif Hazırla';
      return null;
    }

    const metrics = getPlanDisplayMetrics(matched, activeCycle);
    const monthlyKurusBasis = getMonthlyBasisKurus(matched, activeCycle);
    const perUnitLira = monthlyKurusBasis / 100 / Math.max(1, unitsCount);

    if (calcPlanName) calcPlanName.textContent = matched.name;
    if (calcPlanLimits) calcPlanLimits.textContent = formatLimitLabel(matched.maxBuildings, matched.maxUnits);
    if (calcPerUnit) calcPerUnit.textContent = `${metrics.symbol}${trDecimalFormatter.format(perUnitLira)}`;
    if (calcPerUnitSuffix) calcPerUnitSuffix.hidden = false;
    if (calcTotalPrice) {
      calcTotalPrice.textContent = `${metrics.symbol}${metrics.primaryAmount}`;
    }
    if (calcTotalSuffix) calcTotalSuffix.hidden = false;
    if (calcBillingNote) {
      calcBillingNote.textContent = metrics.savingsBadge
        ? `${metrics.billingSubtext} · ${metrics.savingsBadge}`
        : metrics.billingSubtext;
    }
    if (calcCta) {
      calcCta.href = buildRegisterUrl(matched.code, activeCycle);
    }
    if (calcCtaLabel) {
      calcCtaLabel.textContent = `${matched.name} ile ${currentData.trialDays} Gün Ücretsiz Başla`;
    }

    return matched;
  }

  function render(animatePrice: boolean): void {
    const matched = updateCalculatorUI();
    const matchedCode = userTouchedCalculator && matched ? matched.code : null;

    const fragment = document.createDocumentFragment();
    for (const plan of currentData.plans) {
      fragment.appendChild(
        buildPlanCard(plan, activeCycle, currentData.trialDays, animatePrice, plan.code === matchedCode),
      );
    }
    gridEl.replaceChildren(fragment);

    trialDaySpans.forEach((el) => {
      el.textContent = String(currentData.trialDays);
    });
  }

  function setCalculatorValues(nextBuildings: number, nextUnits: number): void {
    buildingsCount = Math.max(1, Math.min(10000, Math.round(nextBuildings)));
    unitsCount = Math.max(1, Math.min(200000, Math.round(nextUnits)));
    if (buildingsInput) buildingsInput.value = String(buildingsCount);
    if (buildingsRange) buildingsRange.value = String(buildingsToSlider(buildingsCount));
    if (unitsInput) unitsInput.value = String(unitsCount);
    if (unitsRange) unitsRange.value = String(unitsToSlider(unitsCount));
    userTouchedCalculator = true;
    render(false);
  }

  buildingsRange?.addEventListener('input', () => {
    const nextB = sliderToBuildings(Number(buildingsRange.value));
    buildingsCount = nextB;
    if (buildingsInput) buildingsInput.value = String(nextB);
    userTouchedCalculator = true;
    render(false);
  });

  buildingsInput?.addEventListener('input', () => {
    const raw = Number(buildingsInput.value);
    if (!Number.isFinite(raw) || raw < 1) return;
    buildingsCount = Math.min(10000, Math.round(raw));
    if (buildingsRange) buildingsRange.value = String(buildingsToSlider(buildingsCount));
    userTouchedCalculator = true;
    render(false);
  });

  buildingsInput?.addEventListener('change', () => {
    const raw = Number(buildingsInput.value);
    const normalized = !Number.isFinite(raw) || raw < 1 ? 1 : Math.min(10000, Math.round(raw));
    buildingsCount = normalized;
    buildingsInput.value = String(normalized);
    if (buildingsRange) buildingsRange.value = String(buildingsToSlider(buildingsCount));
    userTouchedCalculator = true;
    render(false);
  });

  unitsRange?.addEventListener('input', () => {
    const nextU = sliderToUnits(Number(unitsRange.value));
    unitsCount = nextU;
    if (unitsInput) unitsInput.value = String(nextU);
    userTouchedCalculator = true;
    render(false);
  });

  unitsInput?.addEventListener('input', () => {
    const raw = Number(unitsInput.value);
    if (!Number.isFinite(raw) || raw < 1) return;
    unitsCount = Math.min(200000, Math.round(raw));
    if (unitsRange) unitsRange.value = String(unitsToSlider(unitsCount));
    userTouchedCalculator = true;
    render(false);
  });

  unitsInput?.addEventListener('change', () => {
    const raw = Number(unitsInput.value);
    const normalized = !Number.isFinite(raw) || raw < 1 ? 1 : Math.min(200000, Math.round(raw));
    unitsCount = normalized;
    unitsInput.value = String(normalized);
    if (unitsRange) unitsRange.value = String(unitsToSlider(unitsCount));
    userTouchedCalculator = true;
    render(false);
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const b = Number(btn.dataset.calcPresetBuildings ?? '1');
      const u = Number(btn.dataset.calcPresetUnits ?? '48');
      setCalculatorValues(b, u);
    });
  });

  // "Kime Göre AgyProp?" kartlarından Paket Bulucu'ya preset doldurup kaydırma
  solutionLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const b = Number(link.dataset.solutionBuildings ?? '1');
      const u = Number(link.dataset.solutionUnits ?? '48');
      setCalculatorValues(b, u);

      const target = document.getElementById('paket-bulucu');
      if (target) {
        event.preventDefault();
        const prefersReduced =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      }
    });
  });

  monthlyBtn?.addEventListener('click', () => {
    if (activeCycle === 'MONTHLY') return;
    activeCycle = 'MONTHLY';
    updateToggleUI();
    render(true);
  });

  yearlyBtn?.addEventListener('click', () => {
    if (activeCycle === 'YEARLY') return;
    activeCycle = 'YEARLY';
    updateToggleUI();
    render(true);
  });

  if (buildingsRange) buildingsRange.value = String(buildingsToSlider(buildingsCount));
  if (unitsRange) unitsRange.value = String(unitsToSlider(unitsCount));
  updateCalculatorUI();

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6000);

  fetch(SITE.publicPlansEndpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: controller.signal,
  })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<PublicPlansApiResponse>;
    })
    .then((payload) => {
      if (
        !payload ||
        payload.success !== true ||
        !payload.data ||
        !Array.isArray(payload.data.plans) ||
        payload.data.plans.length === 0
      ) {
        return;
      }

      const validPlans = payload.data.plans.filter(isValidPlan).map(normalizePlan);
      if (validPlans.length === 0) return;

      const trialDays =
        typeof payload.data.trialDays === 'number' && payload.data.trialDays > 0
          ? payload.data.trialDays
          : FALLBACK_PLANS_DATA.trialDays;

      currentData = {
        trialDays,
        currency:
          typeof payload.data.currency === 'string' && payload.data.currency
            ? payload.data.currency
            : 'TRY',
        plans: validPlans,
      };
      render(false);
    })
    .catch(() => {
      // Ağ / CORS / zaman aşımı durumunda statik fallback fiyatlarıyla sorunsuz devam edilir.
    })
    .finally(() => {
      window.clearTimeout(timeoutId);
    });
}

/* ============================================================================
   3. KMK MADDE 20 — AİDAT GECİKME TAZMİNATI HESAPLAMA ARACI
   ============================================================================ */
function parseIsoDateUtc(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day, 12, 0, 0);
  return Number.isFinite(ms) ? ms : null;
}

function formatDateTr(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function formatIsoDateUtc(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function initKmkCalculator(): void {
  const root = document.getElementById('kmk-calculator');
  if (!root) return;

  const amountInput = document.getElementById('kmk-amount') as HTMLInputElement | null;
  const dueDateInput = document.getElementById('kmk-due-date') as HTMLInputElement | null;
  const payDateInput = document.getElementById('kmk-pay-date') as HTMLInputElement | null;
  const rateInput = document.getElementById('kmk-rate') as HTMLInputElement | null;

  const outDays = document.querySelector<HTMLElement>('[data-kmk-days]');
  const outDailyRate = document.querySelector<HTMLElement>('[data-kmk-daily-rate]');
  const outDailyAmount = document.querySelector<HTMLElement>('[data-kmk-daily-amount]');
  const outPrincipal = document.querySelector<HTMLElement>('[data-kmk-principal]');
  const outPenalty = document.querySelector<HTMLElement>('[data-kmk-penalty]');
  const outTotal = document.querySelector<HTMLElement>('[data-kmk-total]');
  const outPctIncrease = document.querySelector<HTMLElement>('[data-kmk-pct-increase]');
  const barPrincipal = document.querySelector<HTMLElement>('[data-kmk-bar-principal]');
  const barPenalty = document.querySelector<HTMLElement>('[data-kmk-bar-penalty]');
  const outFormula = document.querySelector<HTMLElement>('[data-kmk-formula]');
  const outStatus = document.querySelector<HTMLElement>('[data-kmk-status]');
  const summaryBox = document.getElementById('kmk-summary-text') as HTMLTextAreaElement | null;
  const copyBtn = document.getElementById('kmk-copy-btn') as HTMLButtonElement | null;
  const resetRateBtn = document.getElementById('kmk-reset-rate') as HTMLButtonElement | null;
  const setTodayBtn = document.getElementById('kmk-set-today') as HTMLButtonElement | null;
  const amountPresetBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-kmk-preset-amount]'),
  );
  const addDayBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-kmk-add-days]'));
  const projRows = Array.from(root.querySelectorAll<HTMLElement>('[data-kmk-proj-row]'));

  function syncAmountPresets(principal: number): void {
    amountPresetBtns.forEach((btn) => {
      const val = Number(btn.dataset.kmkPresetAmount ?? '0');
      const isMatch = Math.abs(val - principal) < 0.005;
      btn.classList.toggle('capsule-active', isMatch);
      btn.classList.toggle('btn-soft', !isMatch);
    });
  }

  function recalculate(): void {
    const principal = Math.max(0, Number(amountInput?.value.replace(',', '.') ?? '0') || 0);
    const monthlyRate = Math.max(0, Math.min(100, Number(rateInput?.value.replace(',', '.') ?? '5') || 0));
    const dueStr = dueDateInput?.value ?? '';
    const payStr = payDateInput?.value ?? '';

    const dueMs = parseIsoDateUtc(dueStr);
    const payMs = parseIsoDateUtc(payStr);

    const diffDays =
      dueMs !== null && payMs !== null ? Math.max(0, Math.round((payMs - dueMs) / 86400000)) : 0;
    const dailyRatePct = monthlyRate / 30;
    const dailyAmount = principal * (monthlyRate / 100 / 30);
    const rawPenalty = dailyAmount * diffDays;
    const penalty = Math.round(rawPenalty * 100) / 100;
    const total = Math.round((principal + penalty) * 100) / 100;
    const pctIncrease = principal > 0 ? (penalty / principal) * 100 : 0;

    syncAmountPresets(principal);

    if (outDays) outDays.textContent = `${trIntFormatter.format(diffDays)} gün`;
    if (outDailyRate) outDailyRate.textContent = `%${trRateFormatter.format(dailyRatePct)}`;
    if (outDailyAmount) outDailyAmount.textContent = `₺${trDecimalFormatter.format(dailyAmount)} / gün`;
    if (outPrincipal) outPrincipal.textContent = `₺${trDecimalFormatter.format(principal)}`;
    if (outPenalty) outPenalty.textContent = `₺${trDecimalFormatter.format(penalty)}`;
    if (outTotal) outTotal.textContent = `₺${trDecimalFormatter.format(total)}`;
    if (outPctIncrease) {
      outPctIncrease.textContent =
        penalty > 0 ? `+%${trDecimalFormatter.format(pctIncrease)} gecikme` : 'Gecikme yok';
    }

    if (barPrincipal && barPenalty) {
      if (total <= 0) {
        barPrincipal.style.width = '100%';
        barPenalty.style.width = '0%';
      } else {
        const penaltyShare = Math.min(100, Math.max(0, (penalty / total) * 100));
        const visualPenalty = penalty > 0 ? Math.max(2, penaltyShare) : 0;
        barPrincipal.style.width = `${(100 - visualPenalty).toFixed(2)}%`;
        barPenalty.style.width = `${visualPenalty.toFixed(2)}%`;
      }
    }

    // Canlı 15 / 30 / 60 / 90 günlük projeksiyon tablosunu güncelle
    projRows.forEach((row) => {
      const days = Number(row.dataset.kmkProjRow ?? '0');
      if (!Number.isFinite(days) || days <= 0) return;
      const rowRate = (monthlyRate / 30) * days;
      const rowPenalty = Math.round(principal * (monthlyRate / 100 / 30) * days * 100) / 100;
      const rowTotal = Math.round((principal + rowPenalty) * 100) / 100;
      const rateEl = row.querySelector<HTMLElement>('[data-proj-rate]');
      const penaltyEl = row.querySelector<HTMLElement>('[data-proj-penalty]');
      const totalEl = row.querySelector<HTMLElement>('[data-proj-total]');
      if (rateEl) rateEl.textContent = `%${trDecimalFormatter.format(rowRate)}`;
      if (penaltyEl) penaltyEl.textContent = `₺${trDecimalFormatter.format(rowPenalty)}`;
      if (totalEl) totalEl.textContent = `₺${trDecimalFormatter.format(rowTotal)}`;
    });

    if (outFormula) {
      outFormula.textContent = `₺${trDecimalFormatter.format(principal)} × (%${trRateFormatter.format(monthlyRate)} / 30) × ${diffDays} gün = ₺${trDecimalFormatter.format(penalty)}`;
    }

    if (outStatus) {
      if (dueMs !== null && payMs !== null && payMs <= dueMs) {
        outStatus.textContent = 'Ödeme tarihi son ödeme tarihini geçmediği için gecikme tazminatı ₺0,00 olarak hesaplandı.';
      } else {
        outStatus.textContent = `634 sayılı KMK m.20 gereği aylık %${trRateFormatter.format(monthlyRate)} oran üzerinden günlük hesaplama uygulandı.`;
      }
    }

    if (summaryBox) {
      summaryBox.value = [
        'Aidat Gecikme Tazminatı Hesap Özeti (KMK m.20)',
        `Aidat Anapara Tutarı: ₺${trDecimalFormatter.format(principal)}`,
        `Son Ödeme Tarihi: ${dueStr ? formatDateTr(dueStr) : '-'}`,
        `Hesaplama / Ödeme Tarihi: ${payStr ? formatDateTr(payStr) : '-'}`,
        `Geciken Gün Sayısı: ${diffDays} gün (Aylık %${trRateFormatter.format(monthlyRate)} · Günlük %${trRateFormatter.format(dailyRatePct)})`,
        `Gecikme Tazminatı: ₺${trDecimalFormatter.format(penalty)}`,
        `Toplam Ödenecek Tutar: ₺${trDecimalFormatter.format(total)}`,
      ].join('\n');
    }
  }

  [amountInput, dueDateInput, payDateInput, rateInput].forEach((input) => {
    input?.addEventListener('input', recalculate);
    input?.addEventListener('change', recalculate);
  });

  amountPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.kmkPresetAmount;
      if (amountInput && val) {
        amountInput.value = val;
        recalculate();
      }
    });
  });

  addDayBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const addDays = Number(btn.dataset.kmkAddDays ?? '0');
      if (!dueDateInput || !payDateInput || !Number.isFinite(addDays) || addDays <= 0) return;
      const baseMs = parseIsoDateUtc(dueDateInput.value) ?? Date.UTC(2026, 10, 1, 12, 0, 0);
      payDateInput.value = formatIsoDateUtc(baseMs + addDays * 86400000);
      recalculate();
    });
  });

  setTodayBtn?.addEventListener('click', () => {
    if (!payDateInput) return;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    payDateInput.value = `${y}-${m}-${day}`;
    recalculate();
  });

  resetRateBtn?.addEventListener('click', () => {
    if (rateInput) {
      rateInput.value = '5';
      recalculate();
    }
  });

  copyBtn?.addEventListener('click', () => {
    if (!summaryBox) return;
    void copyTextWithFallback(summaryBox.value).then((ok) => {
      if (ok) flashButtonLabel(copyBtn, 'Kopyalandı ✓');
    });
  });

  recalculate();
}

/* ============================================================================
   4. KMK ORTAK GİDER & ARSA PAYI DAĞITIM HESAPLAYICISI
   ============================================================================ */
type DistributionMode = 'SHARE' | 'EQUAL';

function initExpenseDistributionCalculator(): void {
  const root = document.getElementById('expense-calculator');
  if (!root) return;

  const titleInput = document.getElementById('exp-title') as HTMLInputElement | null;
  const totalInput = document.getElementById('exp-total') as HTMLInputElement | null;
  const shareBtn = root.querySelector<HTMLButtonElement>('[data-exp-mode="SHARE"]');
  const equalBtn = root.querySelector<HTMLButtonElement>('[data-exp-mode="EQUAL"]');
  const shareHint = root.querySelector<HTMLElement>('[data-exp-share-hint]');
  const rowsContainer = document.getElementById('exp-rows');
  const addRowBtn = document.getElementById('exp-add-row') as HTMLButtonElement | null;

  const totalDisplay = root.querySelector<HTMLElement>('[data-exp-total-display]');
  const countDisplay = root.querySelector<HTMLElement>('[data-exp-count]');
  const shareSumDisplay = root.querySelector<HTMLElement>('[data-exp-share-sum]');
  const footShare = root.querySelector<HTMLElement>('[data-exp-foot-share]');
  const footTotal = root.querySelector<HTMLElement>('[data-exp-foot-total]');
  const roundingNote = root.querySelector<HTMLElement>('[data-exp-rounding-note]');
  const resultBody = document.getElementById('exp-result-body');
  const summaryBox = document.getElementById('exp-summary-text') as HTMLTextAreaElement | null;
  const copyBtn = document.getElementById('exp-copy-btn') as HTMLButtonElement | null;

  if (!rowsContainer || !resultBody) return;
  const rowsEl: HTMLElement = rowsContainer;
  const bodyEl: HTMLElement = resultBody;

  let mode: DistributionMode = 'SHARE';

  function updateModeButtons(): void {
    const isShare = mode === 'SHARE';
    if (shareBtn && equalBtn) {
      shareBtn.setAttribute('aria-pressed', String(isShare));
      equalBtn.setAttribute('aria-pressed', String(!isShare));
      shareBtn.classList.toggle('capsule-active', isShare);
      shareBtn.classList.toggle('capsule-inactive', !isShare);
      equalBtn.classList.toggle('capsule-active', !isShare);
      equalBtn.classList.toggle('capsule-inactive', isShare);
    }

    if (shareHint) {
      shareHint.textContent = isShare
        ? 'Her dairenin arsa payını veya m² değerini girin.'
        : 'Eşit paylaşımda tüm dairelere aynı oran uygulanır.';
    }

    rowsEl.querySelectorAll<HTMLInputElement>('[data-exp-share]').forEach((input) => {
      input.disabled = !isShare;
      input.classList.toggle('opacity-50', !isShare);
    });
  }

  function recalculate(): void {
    const expenseTitle = titleInput?.value.trim() || 'Ortak Alan Gideri';
    const totalLira = Math.max(0, Number(totalInput?.value.replace(',', '.') ?? '0') || 0);
    const totalKurus = Math.round(totalLira * 100);

    const rowNodes = Array.from(rowsEl.querySelectorAll<HTMLElement>('[data-exp-row]'));
    const items = rowNodes.map((row, idx) => {
      const labelEl = row.querySelector<HTMLInputElement>('[data-exp-label]');
      const shareEl = row.querySelector<HTMLInputElement>('[data-exp-share]');
      const label = labelEl?.value.trim() || `D-${String(idx + 1).padStart(2, '0')}`;
      const rawShare = Math.max(0, Number(shareEl?.value.replace(',', '.') ?? '0') || 0);
      return { label, share: mode === 'EQUAL' ? 1 : rawShare };
    });

    const unitCount = items.length;
    const totalWeight = items.reduce((acc, item) => acc + item.share, 0);

    // Kuruş bazlı dağıtım + son satırda şeffaf yuvarlama dengelemesi
    const sharesKurus = items.map((item) => {
      if (totalWeight <= 0) return 0;
      return Math.round((totalKurus * item.share) / totalWeight);
    });

    const sumBeforeBalance = sharesKurus.reduce((acc, v) => acc + v, 0);
    const deltaKurus = totalWeight > 0 && unitCount > 0 ? totalKurus - sumBeforeBalance : 0;
    if (unitCount > 0 && deltaKurus !== 0) {
      sharesKurus[unitCount - 1] = Math.max(0, sharesKurus[unitCount - 1] + deltaKurus);
    }

    const totalDistributedKurus = sharesKurus.reduce((acc, v) => acc + v, 0);

    // Tablo satırlarını güvenli DOM API ile oluştur
    const fragment = document.createDocumentFragment();
    const summaryLines: string[] = [];

    items.forEach((item, index) => {
      const pct = totalWeight > 0 ? (item.share / totalWeight) * 100 : 0;
      const amountLira = sharesKurus[index] / 100;

      const tr = document.createElement('tr');

      const tdLabel = document.createElement('td');
      tdLabel.className = 'py-2.5 pl-4 pr-2 font-medium text-[var(--text-primary)]';
      tdLabel.textContent = item.label;
      tr.appendChild(tdLabel);

      const tdShare = document.createElement('td');
      tdShare.className = 'py-2.5 px-2 text-right mono-num text-[var(--text-secondary)]';
      tdShare.textContent = mode === 'EQUAL' ? 'Eşit' : trIntFormatter.format(item.share);
      tr.appendChild(tdShare);

      const tdPct = document.createElement('td');
      tdPct.className = 'py-2.5 px-2 text-right mono-num text-[var(--text-secondary)]';
      tdPct.textContent = `%${trDecimalFormatter.format(pct)}`;
      tr.appendChild(tdPct);

      const tdAmount = document.createElement('td');
      tdAmount.className = 'py-2.5 pl-2 pr-4 text-right mono-num font-semibold text-[var(--text-primary)]';
      tdAmount.textContent = `₺${trDecimalFormatter.format(amountLira)}`;
      tr.appendChild(tdAmount);

      fragment.appendChild(tr);

      const shareLabel = mode === 'EQUAL' ? `%${trDecimalFormatter.format(pct)}` : `Pay: ${item.share} · %${trDecimalFormatter.format(pct)}`;
      summaryLines.push(`- ${item.label} (${shareLabel}): ₺${trDecimalFormatter.format(amountLira)}`);
    });

    bodyEl.replaceChildren(fragment);

    const formattedTotal = `₺${trDecimalFormatter.format(totalDistributedKurus / 100)}`;
    if (totalDisplay) totalDisplay.textContent = `₺${trDecimalFormatter.format(totalKurus / 100)}`;
    if (countDisplay) countDisplay.textContent = trIntFormatter.format(unitCount);
    if (shareSumDisplay) {
      shareSumDisplay.textContent = mode === 'EQUAL' ? 'Eşit' : trIntFormatter.format(totalWeight);
    }
    if (footShare) {
      footShare.textContent = mode === 'EQUAL' ? `${unitCount} eşit` : trIntFormatter.format(totalWeight);
    }
    if (footTotal) footTotal.textContent = formattedTotal;

    const deltaSign = deltaKurus > 0 ? '+' : '-';
    const deltaFormatted = `${deltaSign}₺${trDecimalFormatter.format(Math.abs(deltaKurus) / 100)}`;

    if (roundingNote) {
      if (totalWeight <= 0) {
        roundingNote.textContent = 'Dağıtım hesaplamak için en az bir daireye 0’dan büyük pay değeri girin.';
      } else if (deltaKurus === 0) {
        roundingNote.textContent = 'Tüm daire payları tam kuruşa bölündü; yuvarlama farkı oluşmadı.';
      } else {
        roundingNote.textContent = `Kuruş yuvarlama farkı (${deltaFormatted}) toplam tutarın birebir eşleşmesi için son daire satırında şeffaf biçimde dengelendi.`;
      }
    }

    if (summaryBox) {
      const methodLabel =
        mode === 'EQUAL'
          ? `Eşit Paylaşım (${unitCount} Daire)`
          : `Arsa Payı / m² (Toplam Pay: ${trIntFormatter.format(totalWeight)})`;
      const balanceSuffix =
        deltaKurus === 0
          ? ''
          : ` (${deltaFormatted} kuruş yuvarlama farkı son satırda dengelendi)`;

      summaryBox.value = [
        'Ortak Gider Dağıtım Duyurusu (KMK m.20)',
        `Gider Kalemi: ${expenseTitle}`,
        `Toplam Tutar: ₺${trDecimalFormatter.format(totalKurus / 100)}`,
        `Dağıtım Yöntemi: ${methodLabel}`,
        '',
        ...summaryLines,
        '',
        `Toplam Dağıtılan: ${formattedTotal}${balanceSuffix}`,
      ].join('\n');
    }
  }

  function bindRowEvents(row: HTMLElement): void {
    row.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
      input.addEventListener('input', recalculate);
    });
    const removeBtn = row.querySelector<HTMLButtonElement>('[data-exp-remove]');
    removeBtn?.addEventListener('click', () => {
      const currentRows = rowsEl.querySelectorAll('[data-exp-row]');
      if (currentRows.length <= 1) return;
      row.remove();
      recalculate();
    });
  }

  function createNewRow(): HTMLElement {
    const nextNumber = rowsEl.querySelectorAll('[data-exp-row]').length + 1;
    const row = document.createElement('div');
    row.setAttribute('data-exp-row', '');
    row.className = 'grid grid-cols-12 gap-2 items-center';

    const labelInput = document.createElement('input');
    labelInput.type = 'text';
    labelInput.setAttribute('data-exp-label', '');
    labelInput.setAttribute('aria-label', 'Daire adı');
    labelInput.value = `D-${String(nextNumber).padStart(2, '0')}`;
    labelInput.className = 'glass-input col-span-6 rounded-xl px-3 py-2 text-xs';
    row.appendChild(labelInput);

    const shareInput = document.createElement('input');
    shareInput.type = 'number';
    shareInput.min = '0';
    shareInput.step = '1';
    shareInput.setAttribute('data-exp-share', '');
    shareInput.setAttribute('aria-label', 'Arsa payı veya metrekare');
    shareInput.value = '100';
    shareInput.disabled = mode === 'EQUAL';
    shareInput.className =
      mode === 'EQUAL'
        ? 'glass-input mono-num col-span-4 rounded-xl px-3 py-2 text-right text-xs opacity-50'
        : 'glass-input mono-num col-span-4 rounded-xl px-3 py-2 text-right text-xs';
    row.appendChild(shareInput);

    const btnWrap = document.createElement('div');
    btnWrap.className = 'col-span-2 flex justify-end';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.setAttribute('data-exp-remove', '');
    delBtn.setAttribute('aria-label', 'Daireyi kaldır');
    delBtn.className = 'btn-soft inline-flex h-8 w-8 items-center justify-center rounded-full text-xs cursor-pointer';
    delBtn.textContent = '×';
    btnWrap.appendChild(delBtn);
    row.appendChild(btnWrap);

    bindRowEvents(row);
    return row;
  }

  rowsEl.querySelectorAll<HTMLElement>('[data-exp-row]').forEach(bindRowEvents);

  addRowBtn?.addEventListener('click', () => {
    const newRow = createNewRow();
    rowsEl.appendChild(newRow);
    recalculate();
  });

  shareBtn?.addEventListener('click', () => {
    if (mode === 'SHARE') return;
    mode = 'SHARE';
    updateModeButtons();
    recalculate();
  });

  equalBtn?.addEventListener('click', () => {
    if (mode === 'EQUAL') return;
    mode = 'EQUAL';
    updateModeButtons();
    recalculate();
  });

  titleInput?.addEventListener('input', recalculate);
  totalInput?.addEventListener('input', recalculate);

  copyBtn?.addEventListener('click', () => {
    if (!summaryBox) return;
    void copyTextWithFallback(summaryBox.value).then((ok) => {
      if (ok) flashButtonLabel(copyBtn, 'Kopyalandı ✓');
    });
  });

  updateModeButtons();
  recalculate();
}

/* ============================================================================
   5. KURUMSAL İLETİŞİM & TEKLİF HAZIRLAYICI (Gerçek mailto + Kopyala)
   ============================================================================ */
function initContactBuilder(): void {
  const root = document.getElementById('contact-builder');
  if (!root) return;

  const nameInput = document.getElementById('contact-name') as HTMLInputElement | null;
  const orgInput = document.getElementById('contact-org') as HTMLInputElement | null;
  const buildingsInput = document.getElementById('contact-buildings') as HTMLInputElement | null;
  const unitsInput = document.getElementById('contact-units') as HTMLInputElement | null;
  const topicField = document.getElementById('contact-topic') as HTMLInputElement | HTMLSelectElement | null;
  const topicBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-contact-topic-btn]'));
  const notesInput = document.getElementById('contact-notes') as HTMLTextAreaElement | null;

  const previewEl = document.getElementById('contact-preview') as HTMLPreElement | null;
  const subjectPreviewEl = root.querySelector<HTMLElement>('[data-contact-subject-preview]');
  const mailtoBtn = document.getElementById('contact-mailto') as HTMLAnchorElement | null;
  const copyBtn = document.getElementById('contact-copy-btn') as HTMLButtonElement | null;
  const copyEmailBtn = document.getElementById('contact-copy-email') as HTMLButtonElement | null;

  function buildMessage(): { subject: string; body: string } {
    const name = nameInput?.value.trim() || '[Ad Soyad]';
    const org = orgInput?.value.trim() || '[Site / Yönetim Şirketi Adı]';
    const buildings = buildingsInput?.value.trim() || '1';
    const units = unitsInput?.value.trim() || '50';
    const topic = topicField?.value || 'Kurumsal Demo & Teklif Talebi';
    const notes = notesInput?.value.trim() || 'Belirtilmedi';

    const subject = `[AgyProp] ${topic} — ${org}`;
    const body = [
      'Merhaba AgyProp Ekibi,',
      '',
      `${topic} kapsamında bilgi almak istiyorum.`,
      '',
      `Ad Soyad: ${name}`,
      `Şirket / Site Adı: ${org}`,
      `Yönetilen Bina Sayısı: ${buildings}`,
      `Toplam Daire Sayısı: ${units}`,
      `Not / İhtiyaç: ${notes}`,
      '',
      'İyi çalışmalar.',
    ].join('\n');

    return { subject, body };
  }

  function updateComposer(): void {
    const { subject, body } = buildMessage();
    if (subjectPreviewEl) {
      subjectPreviewEl.textContent = subject;
    }
    if (previewEl) {
      previewEl.textContent = `Konu: ${subject}\n\n${body}`;
    }
    if (mailtoBtn) {
      mailtoBtn.href = `mailto:${SITE.company.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
  }

  topicBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.contactTopicBtn;
      if (!value) return;
      if (topicField) topicField.value = value;
      topicBtns.forEach((other) => {
        const isActive = other === btn;
        other.setAttribute('aria-pressed', String(isActive));
        other.classList.toggle('capsule-active', isActive);
        other.classList.toggle('btn-soft', !isActive);
        other.classList.toggle('font-medium', !isActive);
      });
      updateComposer();
    });
  });

  [nameInput, orgInput, buildingsInput, unitsInput, topicField, notesInput].forEach((field) => {
    field?.addEventListener('input', updateComposer);
    field?.addEventListener('change', updateComposer);
  });

  copyBtn?.addEventListener('click', () => {
    const { subject, body } = buildMessage();
    const fullText = `Alıcı: ${SITE.company.email}\nKonu: ${subject}\n\n${body}`;
    void copyTextWithFallback(fullText).then((ok) => {
      if (ok) flashButtonLabel(copyBtn, 'Taslak Kopyalandı ✓');
    });
  });

  copyEmailBtn?.addEventListener('click', () => {
    void copyTextWithFallback(SITE.company.email).then((ok) => {
      if (ok) flashButtonLabel(copyEmailBtn, 'Kopyalandı ✓');
    });
  });

  updateComposer();
}

export function initInteractiveFeatures(): void {
  initScrollReveal();
  initNavbarScrollSpy();
  initUtilityButtons();
  initProductShowcase();
  initProductLightbox();
  initTabGroup('[data-role-tab]', '[data-role-panel]', 'roleTab', 'rolePanel');
  initPricingAndCalculator();
  initKmkCalculator();
  initExpenseDistributionCalculator();
  initContactBuilder();
}

export { formatCurrencySymbol, formatKurusToAmount };
