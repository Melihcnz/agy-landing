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
      meta.setAttribute('content', isDark ? '#122733' : '#f4f6f1');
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

  function bindToggles() {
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindToggles, { once: true });
  } else {
    bindToggles();
  }
})();
