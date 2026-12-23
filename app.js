/* Запуск приложения, PWA-установка, управление жизненным циклом и офлайн-кэш */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});
  const $ = function (id) { return document.getElementById(id); };

  function isIOS() {
    return /iP(hone|od|ad)/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
  }

  function boot() {
    WS.Storage.load().then(function (saved) {
      let deferredPrompt = null;
      const standalone = isStandalone();
      const ios = isIOS();

      const game = new WS.Game(saved, {
        save: function (state) { WS.Storage.save(state); }
      });

      const ui = new WS.UI(game, {
        isStandalone: standalone,
        install: function () {
          if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
          } else if (ios) {
            ui.showInstallGuide();
          } else {
            ui.toast('Откройте меню браузера и выберите «Установить приложение»');
          }
        },
        onModalOpen: function (name) {
          if (name === 'tutorial') {
            game.state.settings.tutorialSeen = true;
            game.save();
          }
        },
        onReset: function () {
          global.location.reload();
        }
      });

      game.init();
      ui.init();

      if (ios && !standalone && !game.state.settings.installHintDismissed) {
        $('installHint').hidden = false;
      }

      // Главное меню открывается при запуске; обучение показывается при первом входе в игру
      global.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
      });
      global.addEventListener('appinstalled', function () {
        deferredPrompt = null;
        $('installHint').hidden = true;
        ui.toast('Приложение установлено!');
      });

      function checkDaily() {
        const changed = WS.Daily.sync(game.state);
        if (changed) {
          game.save();
          ui.render();
          if (ui.currentModal === 'daily') ui.showDaily();
        }
      }

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          WS.Storage.flush(game.state);
        } else {
          checkDaily();
          ui.layout();
        }
      });
      global.addEventListener('pagehide', function () {
        WS.Storage.flush(game.state);
      });
      setInterval(checkDaily, 60000);
    });
  }

  // Регистрация Service Worker выполняется независимо от асинхронной загрузки сохранения
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').then(function (reg) {
      reg.addEventListener('updatefound', function () {
        const sw = reg.installing;
        if (sw) {
          sw.addEventListener('statechange', function () {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              sw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        }
      });
    }).catch(function () { /* игра работает и без SW */ });
  }

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    global.addEventListener('load', registerServiceWorker);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
