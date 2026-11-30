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
      'Apartman ve site yöneticileri için otomatik FIFO aidat takibi, tek tıkla A5 PDF makbuz, KVKK maskeli pano icmali, sakin dekont onayı ve şifreli bulut arşivi. 14 gün ücretsiz deneyin.',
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
      { label: 'Özellikler', href: '/#ozellikler' },
      { label: 'Rol Bazlı Ürün Turu', href: '/#roller' },
      { label: 'Paket Bulucu', href: '/#paket-bulucu' },
      { label: 'Fiyatlandırma', href: '/#fiyatlandirma' },
      { label: 'Sıkça Sorulan Sorular', href: '/#sss' },
    ],
    tools: [
      { label: 'KMK Gecikme Tazminatı Hesapla', href: '/araclar/gecikme-tazminati' },
      { label: 'Daire Başı Maliyet Hesapla', href: '/#paket-bulucu' },
      { label: 'Paket Karşılaştırma Matrisi', href: '/#paket-karsilastirma' },
    ],
    company: [
      { label: 'Güvenlik & KVKK Mimarisi', href: '/guvenlik' },
      { label: 'İletişim & Kurumsal Teklif', href: '/iletisim' },
      { label: 'Panele Giriş Yap', href: 'https://yonetim.melihcanaz.tr/login' },
      { label: '14 Gün Ücretsiz Dene', href: 'https://yonetim.melihcanaz.tr/register' },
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
