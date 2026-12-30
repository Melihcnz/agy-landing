export type BillingCycle = 'MONTHLY' | 'YEARLY';

/**
 * AgyProp tanıtım sitesi ve yasal sayfalar için tek doğru kaynak.
 *
 * TODO (PayTR / iyzico başvurusu öncesi):
 * Aşağıdaki `company` nesnesindeki köşeli parantezli alanları
 * resmi şirket/şahıs işletmesi bilgilerinizle doldurun.
 */
export const SITE = {
  brandName: 'AgyProp',
  productTagline: 'Modern Apartman & Site Yönetim Yazılımı',
  siteUrl: 'https://melihcanaz.tr',
  appUrl: 'https://yonetim.melihcanaz.tr',
  loginUrl: 'https://yonetim.melihcanaz.tr/login',
  registerUrl: 'https://yonetim.melihcanaz.tr/register',
  apiBaseUrl: 'https://apartman.melihcanaz.tr',
  publicPlansEndpoint: 'https://apartman.melihcanaz.tr/api/v1/billing/public-plans',
  defaultTrialDays: 14,
  locale: 'tr_TR',
  lang: 'tr',

  seo: {
    defaultTitle: 'AgyProp — Apartman ve Site Yönetim Yazılımı',
    defaultDescription:
      'Apartman ve site yöneticileri için banka ekstresi eşleştirme, çoklu kasa & FIFO aidat takibi, pay ölçer, 3 teklifli ihale, KMK icra dosyası, ziyaretçi-kargo, KVKK maskeli pano icmali ve Android/iOS uygulaması. 14 gün ücretsiz deneyin.',
    ogImage: '/og-image.png',
    ogImageAlt: 'AgyProp — Apartman ve Site Yönetim Yazılımı',
  },

  /**
   * TODO: PayTR / iyzico ve yasal uyum için firma bilgilerinizi buradan güncelleyin.
   * Tüm yasal sayfalar (/kvkk, /gizlilik-politikasi, /mesafeli-satis-sozlesmesi, /iptal-ve-iade),
   * iletişim sayfası ve footer bu nesneyi otomatik olarak kullanır.
   */
  company: {
    legalName: '[TODO: Şirket Ünvanı / Şahıs İşletmesi Adı]',
    tradeName: 'AgyProp',
    taxOffice: '[TODO: Vergi Dairesi]',
    taxNumber: '[TODO: Vergi Kimlik No / TCKN]',
    mersisNumber: '[TODO: MERSİS No (Varsa)]',
    address: '[TODO: Açık İşletme Adresi, İlçe / İl, Türkiye]',
    phone: '[TODO: +90 (5XX) XXX XX XX]',
    email: 'iletisim@melihcanaz.tr',
    supportEmail: 'iletisim@melihcanaz.tr',
    kvkkEmail: 'iletisim@melihcanaz.tr',
    workingHours: 'Pazartesi – Cuma, 09:00 – 18:00 (TSİ)',
    legalLastUpdated: '30 Kasım 2026',
  },

  navigation: [
    { label: 'Özellikler', href: '/#ozellikler' },
    { label: 'Fiyatlandırma', href: '/#fiyatlandirma' },
    { label: 'Güvenlik & KVKK', href: '/guvenlik' },
    { label: 'Gecikme Hesapla', href: '/araclar/gecikme-tazminati' },
    { label: 'İletişim', href: '/iletisim' },
  ],

  footerColumns: {
    product: [
      { label: 'Platform Vitrini', href: '/#ozellikler' },
      { label: 'Rol Bazlı Ürün Turu', href: '/#roller' },
      { label: 'Paket Bulucu', href: '/#paket-bulucu' },
      { label: 'Fiyatlandırma', href: '/#fiyatlandirma' },
      { label: 'Sıkça Sorulan Sorular', href: '/#sss' },
    ],
    tools: [
      { label: 'KMK Gecikme Tazminatı Hesapla', href: '/araclar/gecikme-tazminati' },
      { label: 'Ortak Gider & Arsa Payı Dağıtımı', href: '/araclar/gider-dagitim' },
      { label: 'Daire Başı Maliyet Hesapla', href: '/#paket-bulucu' },
      { label: 'Paket Karşılaştırma Matrisi', href: '/#paket-karsilastirma' },
    ],
    company: [
      { label: 'Güvenlik & KVKK Mimarisi', href: '/guvenlik' },
      { label: 'İletişim & Kurumsal Teklif', href: '/iletisim' },
      { label: 'Panele Giriş', href: 'https://yonetim.melihcanaz.tr/login' },
      { label: 'Ücretsiz Başla', href: 'https://yonetim.melihcanaz.tr/register' },
    ],
  },

  legalLinks: [
    { label: 'KVKK Aydınlatma Metni', href: '/kvkk' },
    { label: 'Gizlilik ve Çerez Politikası', href: '/gizlilik-politikasi' },
    { label: 'Mesafeli Satış Sözleşmesi', href: '/mesafeli-satis-sozlesmesi' },
    { label: 'İptal, İade ve Cayma Koşulları', href: '/iptal-ve-iade' },
  ],
} as const;

export function buildRegisterUrl(planCode?: string, cycle: BillingCycle = 'MONTHLY'): string {
  if (!planCode) {
    return SITE.registerUrl;
  }
  const params = new URLSearchParams({
    plan: planCode,
    cycle,
  });
  return `${SITE.registerUrl}?${params.toString()}`;
}

export interface VerifiedCompanyDetails {
  legalName?: string;
  taxOffice?: string;
  taxNumber?: string;
  mersisNumber?: string;
  address?: string;
  phone?: string;
}

export function isPlaceholderValue(value?: string | null): boolean {
  return !value || value.trim() === '' || value.trim().startsWith('[TODO:');
}

export function getDisplayLegalName(context: 'short' | 'formal' = 'short'): string {
  if (!isPlaceholderValue(SITE.company.legalName)) {
    return SITE.company.legalName.trim();
  }
  return context === 'formal'
    ? `${SITE.brandName} (${SITE.siteUrl.replace(/^https?:\/\//, '')})`
    : SITE.brandName;
}

export function getVerifiedCompanyDetails(): VerifiedCompanyDetails {
  const details: VerifiedCompanyDetails = {};
  if (!isPlaceholderValue(SITE.company.legalName)) {
    details.legalName = SITE.company.legalName.trim();
  }
  if (!isPlaceholderValue(SITE.company.taxOffice)) {
    details.taxOffice = SITE.company.taxOffice.trim();
  }
  if (!isPlaceholderValue(SITE.company.taxNumber)) {
    details.taxNumber = SITE.company.taxNumber.trim();
  }
  if (!isPlaceholderValue(SITE.company.mersisNumber)) {
    details.mersisNumber = SITE.company.mersisNumber.trim();
  }
  if (!isPlaceholderValue(SITE.company.address)) {
    details.address = SITE.company.address.trim();
  }
  if (!isPlaceholderValue(SITE.company.phone)) {
    details.phone = SITE.company.phone.trim();
  }
  return details;
}

export function hasPendingLegalDetails(): boolean {
  return [
    SITE.company.legalName,
    SITE.company.taxOffice,
    SITE.company.taxNumber,
    SITE.company.mersisNumber,
    SITE.company.address,
    SITE.company.phone,
  ].some((value) => isPlaceholderValue(value));
}
