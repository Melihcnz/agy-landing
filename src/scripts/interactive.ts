import { SITE, buildRegisterUrl, type BillingCycle } from '../config/site';
import {
  FALLBACK_PLANS_DATA,
  formatCurrencySymbol,
  formatKurusToAmount,
  formatLimitLabel,
  getPlanDisplayMetrics,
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
  const original = button.dataset.originalLabel ?? button.textContent ?? '';
  if (!button.dataset.originalLabel) {
    button.dataset.originalLabel = original;
  }
  button.textContent = successText;
  window.setTimeout(() => {
    button.textContent = button.dataset.originalLabel ?? original;
  }, 2200);
}

/* ============================================================================
   1. SEKMELİ PANELLER (Hero 3-Sekme & Rol Bazlı Ürün Turu)
   ============================================================================ */
function initTabGroup(
  tabSelector: string,
  panelSelector: string,
  tabDataAttr: 'mockupTab' | 'roleTab',
  panelDataAttr: 'mockupPanel' | 'rolePanel',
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
      ? 'h-4 w-4 shrink-0 text-[var(--accent-positive)] mt-0.5'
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
    ? 'glass-card-featured relative overflow-hidden flex flex-col rounded-[26px] p-6 sm:p-7'
    : 'glass-card glass-card-hover relative flex flex-col rounded-[26px] p-6 sm:p-7';

  if (isCalculatorMatch) {
    card.classList.add('ring-2', 'ring-[var(--accent-positive)]');
  }

  if (isRecommended) {
    const orbMint = document.createElement('div');
    orbMint.className = 'pointer-events-none absolute -top-12 -right-8 h-40 w-40 rounded-full aura-orb-mint opacity-70';
    orbMint.setAttribute('aria-hidden', 'true');
    card.appendChild(orbMint);

    const orbSand = document.createElement('div');
    orbSand.className = 'pointer-events-none absolute -bottom-10 -left-8 h-36 w-36 rounded-full aura-orb-sand opacity-65';
    orbSand.setAttribute('aria-hidden', 'true');
    card.appendChild(orbSand);
  }

  const content = document.createElement('div');
  content.className = 'relative z-10 flex flex-col flex-1';

  const header = document.createElement('div');
  const titleRow = document.createElement('div');
  titleRow.className = 'flex items-center justify-between gap-2';

  const title = document.createElement('h3');
  title.className = 'text-base font-semibold text-[var(--text-primary)]';
  title.textContent = plan.name;
  titleRow.appendChild(title);

  if (isRecommended) {
    const recTag = document.createElement('span');
    recTag.className =
      'rounded-full bg-[var(--warm-pill-bg)] px-3 py-0.5 text-[11px] font-semibold text-[var(--warm-pill-text)] shrink-0';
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
  amountSpan.className = 'mono-num text-3xl sm:text-4xl font-light tracking-tight text-[var(--text-primary)]';
  amountSpan.textContent = metrics.primaryAmount;
  priceRow.appendChild(amountSpan);

  const suffixSpan = document.createElement('span');
  suffixSpan.className = 'text-sm text-[var(--text-muted)]';
  suffixSpan.textContent = metrics.periodSuffix;
  priceRow.appendChild(suffixSpan);

  if (metrics.strikethroughAmount) {
    const strike = document.createElement('span');
    strike.className = 'ml-1.5 mono-num text-sm text-[var(--text-muted)] line-through opacity-75';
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

// Kademeli slider eşlemesi: küçük apartmanlarda ince ayar, büyük portföylerde tam aralık
function sliderToBuildings(pos: number): number {
  const clamped = Math.max(0, Math.min(100, pos));
  if (clamped <= 35) return Math.round(1 + (clamped / 35) * 9); // 1..10
  if (clamped <= 70) return Math.round(10 + ((clamped - 35) / 35) * 25); // 10..35
  return Math.round(35 + ((clamped - 70) / 30) * 165); // 35..200
}

function buildingsToSlider(val: number): number {
  const clamped = Math.max(1, Math.min(200, val));
  if (clamped <= 10) return Math.round(((clamped - 1) / 9) * 35);
  if (clamped <= 35) return Math.round(35 + ((clamped - 10) / 25) * 35);
  return Math.round(70 + ((clamped - 35) / 165) * 30);
}

function sliderToUnits(pos: number): number {
  const clamped = Math.max(0, Math.min(100, pos));
  if (clamped <= 35) return Math.round((10 + (clamped / 35) * 240) / 2) * 2; // 10..250
  if (clamped <= 70) return Math.round((250 + ((clamped - 35) / 35) * 1250) / 10) * 10; // 250..1500
  return Math.round((1500 + ((clamped - 70) / 30) * 13500) / 100) * 100; // 1500..15000
}

function unitsToSlider(val: number): number {
  const clamped = Math.max(10, Math.min(15000, val));
  if (clamped <= 250) return Math.round(((clamped - 10) / 240) * 35);
  if (clamped <= 1500) return Math.round(35 + ((clamped - 250) / 1250) * 35);
  return Math.round(70 + ((clamped - 1500) / 13500) * 30);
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

  // Hesaplayıcı elemanları
  const buildingsInput = document.getElementById('calc-buildings-input') as HTMLInputElement | null;
  const buildingsRange = document.getElementById('calc-buildings-range') as HTMLInputElement | null;
  const unitsInput = document.getElementById('calc-units-input') as HTMLInputElement | null;
  const unitsRange = document.getElementById('calc-units-range') as HTMLInputElement | null;
  const calcPlanName = document.querySelector<HTMLElement>('[data-calc-plan-name]');
  const calcPlanLimits = document.querySelector<HTMLElement>('[data-calc-plan-limits]');
  const calcCycleBadge = document.querySelector<HTMLElement>('[data-calc-cycle-badge]');
  const calcPerUnit = document.querySelector<HTMLElement>('[data-calc-per-unit]');
  const calcTotalPrice = document.querySelector<HTMLElement>('[data-calc-total-price]');
  const calcBillingNote = document.querySelector<HTMLElement>('[data-calc-billing-note]');
  const calcTimeSaved = document.querySelector<HTMLElement>('[data-calc-time-saved]');
  const calcCta = document.querySelector<HTMLAnchorElement>('[data-calc-cta]');
  const calcCtaLabel = document.querySelector<HTMLElement>('[data-calc-cta-label]');
  const presetBtns = document.querySelectorAll<HTMLButtonElement>('[data-calc-preset-buildings]');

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

  function updateCalculatorUI(): PublicPlan | null {
    const matched = findCheapestFittingPlan(currentData.plans, buildingsCount, unitsCount, activeCycle);

    // Excel/WhatsApp'a kıyasla makul tahmini aylık zaman tasarrufu (saat)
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
      if (calcTotalPrice) calcTotalPrice.textContent = 'İletişime Geçin';
      if (calcBillingNote) calcBillingNote.textContent = 'Yüksek hacimli portföyler için özel plan';
      if (calcCta) calcCta.href = '/iletisim';
      if (calcCtaLabel) calcCtaLabel.textContent = 'Kurumsal Teklif Hazırla';
      return null;
    }

    const metrics = getPlanDisplayMetrics(matched, activeCycle);
    const monthlyKurusBasis =
      activeCycle === 'YEARLY'
        ? Math.round((matched.yearlyPriceKurus > 0 ? matched.yearlyPriceKurus : matched.monthlyPriceKurus * 10) / 12)
        : matched.monthlyPriceKurus;
    const perUnitLira = monthlyKurusBasis / 100 / Math.max(1, unitsCount);

    if (calcPlanName) calcPlanName.textContent = matched.name;
    if (calcPlanLimits) calcPlanLimits.textContent = formatLimitLabel(matched.maxBuildings, matched.maxUnits);
    if (calcPerUnit) calcPerUnit.textContent = `${metrics.symbol}${trDecimalFormatter.format(perUnitLira)}`;
    if (calcTotalPrice) {
      calcTotalPrice.textContent = `${metrics.symbol}${metrics.primaryAmount}/ay`;
    }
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
    buildingsCount = Math.max(1, Math.min(200, Math.round(nextBuildings)));
    unitsCount = Math.max(10, Math.min(15000, Math.round(nextUnits)));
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
    buildingsCount = Math.min(200, Math.round(raw));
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
    unitsCount = Math.max(10, Math.min(15000, Math.round(raw)));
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

  // İlk slider pozisyonlarını senkronla
  if (buildingsRange) buildingsRange.value = String(buildingsToSlider(buildingsCount));
  if (unitsRange) unitsRange.value = String(unitsToSlider(unitsCount));
  updateCalculatorUI();

  // Canlı fiyatları tek doğru kaynaktan çek; aktif MONTHLY/YEARLY seçimini koruyarak güncelle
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

function initKmkCalculator(): void {
  const root = document.getElementById('kmk-calculator');
  if (!root) return;

  const amountInput = document.getElementById('kmk-amount') as HTMLInputElement | null;
  const dueDateInput = document.getElementById('kmk-due-date') as HTMLInputElement | null;
  const payDateInput = document.getElementById('kmk-pay-date') as HTMLInputElement | null;
  const rateInput = document.getElementById('kmk-rate') as HTMLInputElement | null;

  const outDays = document.querySelector<HTMLElement>('[data-kmk-days]');
  const outDailyRate = document.querySelector<HTMLElement>('[data-kmk-daily-rate]');
  const outPenalty = document.querySelector<HTMLElement>('[data-kmk-penalty]');
  const outTotal = document.querySelector<HTMLElement>('[data-kmk-total]');
  const outFormula = document.querySelector<HTMLElement>('[data-kmk-formula]');
  const outStatus = document.querySelector<HTMLElement>('[data-kmk-status]');
  const summaryBox = document.getElementById('kmk-summary-text') as HTMLTextAreaElement | null;
  const copyBtn = document.getElementById('kmk-copy-btn') as HTMLButtonElement | null;
  const resetRateBtn = document.getElementById('kmk-reset-rate') as HTMLButtonElement | null;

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
    const rawPenalty = principal * (monthlyRate / 100 / 30) * diffDays;
    const penalty = Math.round(rawPenalty * 100) / 100;
    const total = Math.round((principal + penalty) * 100) / 100;

    if (outDays) outDays.textContent = `${trIntFormatter.format(diffDays)} gün`;
    if (outDailyRate) outDailyRate.textContent = `%${trRateFormatter.format(dailyRatePct)}`;
    if (outPenalty) outPenalty.textContent = `₺${trDecimalFormatter.format(penalty)}`;
    if (outTotal) outTotal.textContent = `₺${trDecimalFormatter.format(total)}`;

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
   4. KURUMSAL İLETİŞİM & TEKLİF HAZIRLAYICI (Gerçek mailto + Kopyala)
   ============================================================================ */
function initContactBuilder(): void {
  const root = document.getElementById('contact-builder');
  if (!root) return;

  const nameInput = document.getElementById('contact-name') as HTMLInputElement | null;
  const orgInput = document.getElementById('contact-org') as HTMLInputElement | null;
  const buildingsInput = document.getElementById('contact-buildings') as HTMLInputElement | null;
  const unitsInput = document.getElementById('contact-units') as HTMLInputElement | null;
  const topicSelect = document.getElementById('contact-topic') as HTMLSelectElement | null;
  const notesInput = document.getElementById('contact-notes') as HTMLTextAreaElement | null;

  const previewEl = document.getElementById('contact-preview') as HTMLPreElement | null;
  const mailtoBtn = document.getElementById('contact-mailto') as HTMLAnchorElement | null;
  const copyBtn = document.getElementById('contact-copy-btn') as HTMLButtonElement | null;
  const copyEmailBtn = document.getElementById('contact-copy-email') as HTMLButtonElement | null;

  function buildMessage(): { subject: string; body: string } {
    const name = nameInput?.value.trim() || '[Ad Soyad]';
    const org = orgInput?.value.trim() || '[Site / Yönetim Şirketi Adı]';
    const buildings = buildingsInput?.value.trim() || '1';
    const units = unitsInput?.value.trim() || '50';
    const topic = topicSelect?.value || 'Kurumsal Demo & Teklif Talebi';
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
    if (previewEl) {
      previewEl.textContent = `Konu: ${subject}\n\n${body}`;
    }
    if (mailtoBtn) {
      mailtoBtn.href = `mailto:${SITE.company.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
  }

  [nameInput, orgInput, buildingsInput, unitsInput, topicSelect, notesInput].forEach((field) => {
    field?.addEventListener('input', updateComposer);
    field?.addEventListener('change', updateComposer);
  });

  copyBtn?.addEventListener('click', () => {
    const { subject, body } = buildMessage();
    const fullText = `Alıcı: ${SITE.company.email}\nKonu: ${subject}\n\n${body}`;
    void copyTextWithFallback(fullText).then((ok) => {
      if (ok) flashButtonLabel(copyBtn, 'Talep Metni Kopyalandı ✓');
    });
  });

  copyEmailBtn?.addEventListener('click', () => {
    void copyTextWithFallback(SITE.company.email).then((ok) => {
      if (ok) flashButtonLabel(copyEmailBtn, 'E-posta Kopyalandı ✓');
    });
  });

  updateComposer();
}

export function initInteractiveFeatures(): void {
  initTabGroup('[data-mockup-tab]', '[data-mockup-panel]', 'mockupTab', 'mockupPanel');
  initTabGroup('[data-role-tab]', '[data-role-panel]', 'roleTab', 'rolePanel');
  initPricingAndCalculator();
  initKmkCalculator();
  initContactBuilder();
}

// Re-export helpers so pricing utils remain tree-shakeable if imported directly
export { formatCurrencySymbol, formatKurusToAmount };
