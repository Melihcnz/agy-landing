(function () {
  var STORAGE_KEY = 'agyprop-theme';
  var root = document.documentElement;

  function getInitialTheme() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
    } catch (_) {
      // storage erişilemezse varsayılan açık tema kullanılır
    }
    return 'light';
  }

  function applyTheme(theme) {
    var isDark = theme === 'dark';
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#070B14' : '#F6FAFF');
    }

    var buttons = document.querySelectorAll('[data-theme-toggle]');
    buttons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute(
        'aria-label',
        isDark ? 'Açık temaya geç' : 'Koyu temaya geç'
      );
      btn.setAttribute(
        'title',
        isDark ? 'Açık temaya geç' : 'Koyu temaya geç'
      );
    });
  }

  // İlk boyamadan önce temayı uygula (FOUC engelleme)
  applyTheme(getInitialTheme());

  function bindGlobalControls() {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        try {
          window.localStorage.setItem(STORAGE_KEY, next);
        } catch (_) {
          // storage yazılamazsa sadece mevcut oturumda değiştir
        }
        applyTheme(next);
      });
    });

    // Tüm sayfalarda mobil menü linkine tıklanınca çekmeceyi kapat
    var mobileDetails = document.getElementById('mobile-nav-details');
    if (mobileDetails && mobileDetails.tagName === 'DETAILS') {
      mobileDetails.querySelectorAll('[data-mobile-link]').forEach(function (link) {
        link.addEventListener('click', function () {
          mobileDetails.removeAttribute('open');
        });
      });

      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && mobileDetails.hasAttribute('open')) {
          mobileDetails.removeAttribute('open');
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindGlobalControls, { once: true });
  } else {
    bindGlobalControls();
  }
})();
