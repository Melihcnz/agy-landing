/**
 * Akıllı Üst Navigasyon kontrolcüsü:
 * - Aşağı kaydırınca header'ı zarifçe gizler (.header-hidden -> translateY(-100%))
 * - Yukarı kaydırınca veya sayfa en üstündeyken geri getirir
 * - Kaydırma başlayınca ince cam arka planını etkinleştirir (.header-scrolled)
 * - Mobil menü açıkken veya header içinde klavye odağı varken asla gizlemez
 */

let bound = false;

export function initSmartHeader(): void {
  if (bound) return;
  const header = document.querySelector<HTMLElement>('[data-smart-header]');
  if (!header) return;
  bound = true;

  const mobileDetails = document.getElementById('mobile-nav-details');
  let lastY = window.scrollY;
  let rafPending = false;

  const update = (): void => {
    rafPending = false;
    const currentY = Math.max(0, window.scrollY);
    const delta = currentY - lastY;

    const isScrolled = currentY > 12;
    header.classList.toggle('header-scrolled', isScrolled);

    const isMenuOpen = mobileDetails instanceof HTMLDetailsElement && mobileDetails.open;
    const hasFocusInside = header.contains(document.activeElement);

    if (currentY <= 72 || isMenuOpen || hasFocusInside) {
      header.classList.remove('header-hidden');
    } else if (delta > 8) {
      header.classList.add('header-hidden');
    } else if (delta < -6) {
      header.classList.remove('header-hidden');
    }

    lastY = currentY;
  };

  const onScroll = (): void => {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('header-hidden'));
  update();
}
