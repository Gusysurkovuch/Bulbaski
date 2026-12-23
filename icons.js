/* Векторные иконки интерфейса (встроены, работают офлайн) */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  const wrap = function (body, view) {
    return '<svg viewBox="' + (view || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };

  WS.Icons = {
    drop: wrap('<path d="M12 2.5C12 2.5 5 10.3 5 15a7 7 0 0 0 14 0c0-4.7-7-12.5-7-12.5Z"/><path d="M9 15.5a3 3 0 0 0 3 3"/>'),
    coin: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M14.5 9.4c-.6-.8-1.5-1.2-2.6-1.2-1.4 0-2.4.7-2.4 1.8 0 2.5 5.2 1.2 5.2 3.8 0 1.1-1 1.9-2.6 1.9-1.2 0-2.2-.5-2.8-1.4"/>'),
    undo: wrap('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    shuffle: wrap('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'),
    plus: wrap('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    restart: wrap('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    settings: wrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
    quest: wrap('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M3 10h18"/><path d="m9 15 2 2 4-4"/>'),
    shop: wrap('<path d="M4 8h16l-1 13H5L4 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    lock: wrap('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1"/>'),
    close: wrap('<path d="M18 6 6 18"/><path d="M6 6l12 12"/>'),
    check: wrap('<path d="m5 13 4 4L19 7"/>'),
    flag: wrap('<path d="M5 21V4"/><path d="M5 5h13l-2.5 4L18 13H5"/>'),
    tube: wrap('<path d="M8 3h8"/><path d="M9 3v15a3 3 0 0 0 6 0V3"/><path d="M9 12h6"/>'),
    bolt: wrap('<path d="M13 2 4 14h7l-1 8 10-12h-7l0-8Z"/>'),
    star: wrap('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>'),
    play: wrap('<path d="m8 5 11 7-11 7V5Z"/>'),
    home: wrap('<path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>'),
    info: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
    volume: wrap('<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M17 9a4 4 0 0 1 0 6"/>'),
    phone: wrap('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'),
    share: wrap('<path d="M12 16V3"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    soundOff: wrap('<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 5 6"/><path d="m22 9-5 6"/>')
  };
})(window);
