/* Интерфейс, реалистичная анимация переливания, главное меню, монеты и окна */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});
  const $ = function (id) { return document.getElementById(id); };
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const BONUS_NAMES = { undo: 'Отмена', shuffle: 'Перемешивание', extra: 'Дополнительная колба' };
  const clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  const easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  const easeInOutCubic = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeInOutSine = function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; };

  function trailingRun(tube, color) {
    let n = 0;
    for (let i = tube.length - 1; i >= 0 && tube[i] === color; i--) n++;
    return n;
  }

  function quadPoint(sx, sy, cx, cy, ex, ey, u) {
    const m = 1 - u;
    return {
      x: m * m * sx + 2 * m * u * cx + u * u * ex,
      y: m * m * sy + 2 * m * u * cy + u * u * ey
    };
  }

  WS.UI = function (game, hooks) {
    this.game = game;
    this.hooks = hooks || {};
    this.selected = -1;
    this.busy = false;
    this.tubeEls = [];
    this.currentModal = null;
    this.modals = {};
    this.closeTimer = 0;
    this.pourRaf = 0;
    this.pourTimers = [];
    this.coinToken = 0;
    this.coinAnimating = false;
  };

  WS.UI.prototype.init = function () {
    const self = this;
    document.querySelectorAll('[data-icon]').forEach(function (el) {
      const name = el.getAttribute('data-icon');
      if (WS.Icons[name]) el.innerHTML = WS.Icons[name];
    });
    if ($('brandIcon')) $('brandIcon').innerHTML = WS.Icons.drop;
    if ($('menuBrandIcon')) $('menuBrandIcon').innerHTML = WS.Icons.drop;

    // Главное меню
    $('btnPlay').addEventListener('click', function () {
      WS.Audio.unlock();
      WS.Audio.play('select');
      self.showGame();
    });
    $('menuCoins').addEventListener('click', function () { WS.Audio.unlock(); self.showShop(); });
    $('btnMenuShop').addEventListener('click', function () { WS.Audio.unlock(); self.showShop(); });
    $('btnMenuDaily').addEventListener('click', function () { WS.Audio.unlock(); self.showDaily(); });
    $('btnMenuSettings').addEventListener('click', function () { WS.Audio.unlock(); self.showSettings(); });
    $('btnMenuInstall').addEventListener('click', function () { self.showInstallGuide(); });

    // Экран игры
    $('btnHome').addEventListener('click', function () {
      WS.Audio.play('select');
      self.showMenu();
    });
    $('btnShopHeader').addEventListener('click', function () { self.showShop(); });
    $('btnDaily').addEventListener('click', function () { self.showDaily(); });
    $('btnSettings').addEventListener('click', function () { self.showSettings(); });
    $('btnLevels').addEventListener('click', function () { self.showLevels(); });
    $('btnUndo').addEventListener('click', function () { self.useUndo(); });
    $('btnShuffle').addEventListener('click', function () { self.useShuffle(); });
    $('btnExtra').addEventListener('click', function () { self.useExtra(); });
    $('btnRestart').addEventListener('click', function () { self.confirmRestart(); });
    $('installHintClose').addEventListener('click', function () {
      $('installHint').hidden = true;
      self.game.state.settings.installHintDismissed = true;
      self.game.save();
    });

    $('board').addEventListener('click', function (e) {
      const btn = e.target.closest('.tube');
      if (!btn || self.busy) return;
      WS.Audio.unlock();
      self.onTubeClick(parseInt(btn.dataset.index, 10));
    });

    $('modalOverlay').addEventListener('click', function (e) {
      if (e.target === $('modalOverlay') && self.currentModal !== 'win' && self.currentModal !== 'tutorial') {
        self.closeModal();
      }
    });
    $('modal').addEventListener('click', function (e) {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      WS.Audio.unlock();
      self.handleAction(el.getAttribute('data-action'), el);
    });

    let resizeRaf = 0;
    global.addEventListener('resize', function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () { self.layout(); });
    });
    global.addEventListener('orientationchange', function () {
      setTimeout(function () { self.layout(); }, 180);
    });

    this.render();
  };

  /* === Переключение экранов === */
  WS.UI.prototype.showMenu = function () {
    const menu = $('menuScreen');
    const game = $('gameScreen');
    if (!menu.hidden) return;
    menu.hidden = false;
    game.hidden = true;
    menu.classList.remove('screen');
    void menu.offsetWidth;
    menu.classList.add('screen');
    this.selected = -1;
    this.dismissModal();
    this.render();
  };

  WS.UI.prototype.showGame = function () {
    const menu = $('menuScreen');
    const game = $('gameScreen');
    if (!game.hidden) return;
    menu.hidden = true;
    game.hidden = false;
    game.classList.remove('screen');
    void game.offsetWidth;
    game.classList.add('screen');
    this.render();
    this.layout();
    if (!this.game.state.settings.tutorialSeen) this.showTutorial();
  };

  WS.UI.prototype.setCoinDisplay = function (value) {
    $('coinCount').textContent = value;
    $('menuCoinCount').textContent = value;
    const balance = document.querySelector('.balance-num');
    if (balance) balance.textContent = value;
  };

  WS.UI.prototype.toast = function (text) {
    const host = $('toastHost');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    host.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 2100);
  };

  WS.UI.prototype.shake = function (index) {
    const el = this.tubeEls[index];
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { el.classList.remove('shake'); }, 380);
  };

  WS.UI.prototype.pulseElement = function (selector, cls) {
    const el = typeof selector === 'string' ? $(selector) : selector;
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 600);
  };

  WS.UI.prototype.pulseBoard = function () {
    const board = $('board');
    board.classList.remove('board-enter');
    void board.offsetWidth;
    board.classList.add('board-enter');
  };

  /* === Анимация получения монет === */
  WS.UI.prototype.countCoins = function (targetValue, startValue) {
    const self = this;
    const token = ++this.coinToken;
    const dur = 520;
    const t0 = performance.now();
    if (startValue === targetValue) {
      this.setCoinDisplay(targetValue);
      this.coinAnimating = false;
      return;
    }
    function step(now) {
      if (token !== self.coinToken) return;
      const p = clamp((now - t0) / dur);
      self.setCoinDisplay(Math.round(startValue + (targetValue - startValue) * easeOutCubic(p)));
      if (p < 1) requestAnimationFrame(step);
      else {
        self.setCoinDisplay(targetValue);
        self.coinAnimating = false;
      }
    }
    requestAnimationFrame(step);
  };

  WS.UI.prototype.animateCoins = function (amount, origin) {
    if (!amount || amount <= 0) return;
    const self = this;
    const target = $('menuScreen').hidden ? $('btnShopHeader') : $('menuCoins');
    if (!target) return;
    const tRect = target.getBoundingClientRect();
    const oRect = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : origin;
    const ox = oRect ? oRect.left + oRect.width / 2 : global.innerWidth / 2;
    const oy = oRect ? oRect.top + oRect.height / 2 : global.innerHeight / 2;
    const tx = tRect.left + tRect.width / 2;
    const ty = tRect.top + tRect.height / 2;
    const cur = this.game.state.coins;
    const startVal = Math.max(0, cur - amount);

    if (!this.game.state.settings.animations || !target.animate) {
      this.setCoinDisplay(cur);
      this.pulseElement(target, 'bump');
      this.pulseBalance();
      return;
    }

    this.coinAnimating = true;
    this.setCoinDisplay(startVal);
    const host = $('coinFxHost');
    const label = document.createElement('div');
    label.className = 'coin-gain-label';
    label.textContent = '+' + amount;
    label.style.left = ox + 'px';
    label.style.top = (oy - 12) + 'px';
    host.appendChild(label);
    setTimeout(function () { if (label.parentNode) label.parentNode.removeChild(label); }, 1100);

    const count = Math.min(8, Math.max(4, Math.round(amount / 8)));
    let landed = 0;
    for (let i = 0; i < count; i++) {
      const coin = document.createElement('div');
      coin.className = 'fly-coin';
      coin.innerHTML = WS.Icons.coin;
      coin.style.left = (ox - 13) + 'px';
      coin.style.top = (oy - 13) + 'px';
      host.appendChild(coin);
      const delay = i * 55;
      const duration = 620;
      const arcX = (ox - tx) * (0.18 + (i % 3) * 0.12) + (i % 2 ? 26 : -26);
      const arcY = Math.min(oy, ty) - 55 - (i % 3) * 18;
      const anim = coin.animate([
        { transform: 'translate(0px, 0px) scale(.55) rotate(0deg)', opacity: 0 },
        { transform: 'translate(' + (arcX * .5) + 'px, ' + (arcY - oy) + 'px) scale(1.08) rotate(180deg)', opacity: 1, offset: .45 },
        { transform: 'translate(' + (tx - ox) + 'px, ' + (ty - oy) + 'px) scale(.5) rotate(360deg)', opacity: .9 }
      ], { duration: duration, delay: delay, easing: 'cubic-bezier(.35,.05,.2,1)', fill: 'forwards' });
      anim.onfinish = function () {
        if (coin.parentNode) coin.parentNode.removeChild(coin);
        landed++;
        if (landed === count) {
          this.coinAnimating = false;
          this.pulseBalance();
          this.countCoins(cur, startVal);
        }
      }.bind(this);
    }
    const animToken = ++this.coinToken;
    setTimeout(function () {
      if (animToken === self.coinToken) {
        self.coinAnimating = false;
        self.setCoinDisplay(self.game.state.coins);
      }
    }, 1800);
  };

  WS.UI.prototype.pulseBalance = function () {
    ['menuCoins', 'btnShopHeader'].forEach(function (id) { this.pulseElement(id, 'bump'); }.bind(this));
    this.pulseElement(document.querySelector('.balance-banner'), 'bump');
  };

  /* === Рендер === */
  WS.UI.prototype.render = function () {
    const s = this.game.state;
    const b = s.board;
    const ld = s.levelData;
    if (!b || !ld) return;
    document.body.classList.toggle('no-animations', !s.settings.animations);
    WS.Audio.enabled = !!s.settings.sound;
    WS.Audio.vibration = !!s.settings.vibration;

    if (!this.coinAnimating) this.setCoinDisplay(s.coins);
    $('levelSubtitle').textContent = 'Уровень ' + s.level;
    const diff = $('difficultyChip');
    diff.textContent = ld.config.difficulty === 'hard' ? 'Сложный' : 'Лёгкий';
    diff.className = 'chip difficulty-chip ' + ld.config.difficulty;
    $('movesChip').textContent = 'Ходов: ' + b.moves;

    // Главное меню: прогресс и кнопка
    const done = Object.keys(s.completedLevels).length;
    $('menuLevelTitle').textContent = 'Уровень ' + s.level;
    $('menuProgressEyebrow').textContent = s.won ? 'Уровень пройден' : 'Продолжить игру';
    $('menuProgressMeta').textContent = 'Пройдено уровней: ' + done + ' · открыто: ' + s.maxLevel;
    $('menuDifficulty').textContent = ld.config.difficulty === 'hard' ? 'Сложный' : 'Лёгкий';
    $('menuDifficulty').className = 'chip difficulty-chip ' + ld.config.difficulty;
    $('btnPlayLabel').textContent = s.won ? 'Следующий уровень' : (b.moves > 0 ? 'Продолжить' : 'Играть');

    const ready = WS.Daily.readyCount(s);
    ['dailyBadge', 'menuDailyBadge'].forEach(function (id) {
      const badge = $(id);
      badge.hidden = ready === 0;
      badge.textContent = ready;
    });

    $('countUndo').textContent = s.bonuses.undo;
    $('countShuffle').textContent = s.bonuses.shuffle;
    $('countExtra').textContent = s.bonuses.extra;
    $('btnUndo').classList.toggle('disabled', s.bonuses.undo <= 0 || !b.history.length || s.won);
    $('btnShuffle').classList.toggle('disabled', s.bonuses.shuffle <= 0 || s.won);
    $('btnExtra').classList.toggle('disabled', s.bonuses.extra <= 0 || b.tubes.length >= 18 || s.won);

    const hint = $('keyHint');
    if (b.sealedLocked && ld.sealedIndex >= 0 && ld.keyColor >= 0) {
      const c = WS.getColor(ld.keyColor);
      hint.innerHTML = '<span class="key-dot" style="--c-main:' + c.main + '"></span>' +
        'Соберите <b>' + c.name + '</b>, чтобы открыть запечатанную колбу';
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }

    this.renderBoard();
    if (!$('gameScreen').hidden) this.layout();
  };

  WS.UI.prototype.segmentsHTML = function (tube, cap, animateTop) {
    let html = '';
    let i = 0;
    const count = tube.length;
    while (i < count) {
      const c = tube[i];
      let j = i + 1;
      while (j < count && tube[j] === c) j++;
      const run = j - i;
      const pal = WS.getColor(c);
      const isTop = j === count;
      const cls = 'tube-segment' + (animateTop && isTop ? ' entering' : '');
      html += '<div class="' + cls + '" style="height:' + ((run / cap) * 100).toFixed(4) + '%;' +
        '--c-light:' + pal.light + ';--c-main:' + pal.main + ';--c-dark:' + pal.dark + '"></div>';
      i = j;
    }
    return html;
  };

  WS.UI.prototype.renderBoard = function (tubesOverride, animateTopIndex, animateNew) {
    const s = this.game.state;
    const b = s.board;
    const ld = s.levelData;
    const tubes = tubesOverride || b.tubes;
    const cap = ld.capacity;
    const board = $('board');

    if (this.tubeEls.length !== tubes.length) {
      const growing = animateNew && tubes.length > this.tubeEls.length;
      const firstNew = this.tubeEls.length;
      board.innerHTML = '';
      this.tubeEls = [];
      for (let i = 0; i < tubes.length; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tube' + (growing && i >= firstNew ? ' tube-spawn' : '');
        btn.dataset.index = String(i);
        btn.setAttribute('aria-label', 'Колба ' + (i + 1));
        btn.innerHTML = '<div class="tube-glass"><div class="tube-liquid"></div><div class="tube-gloss"></div></div><div class="tube-rim"></div>';
        board.appendChild(btn);
        this.tubeEls.push(btn);
      }
      if (growing) {
        setTimeout(function () {
          this.tubeEls.forEach(function (el) { el.classList.remove('tube-spawn'); });
        }.bind(this), 450);
      }
    }

    for (let i = 0; i < tubes.length; i++) {
      const el = this.tubeEls[i];
      const t = tubes[i];
      const liquid = el.querySelector('.tube-liquid');
      const sig = t.join(',') + '|' + cap + '|' + (animateTopIndex === i ? 'a' : '');
      if (el.dataset.sig !== sig) {
        liquid.innerHTML = this.segmentsHTML(t, cap, animateTopIndex === i);
        el.dataset.sig = sig;
      }

      const isSealed = b.sealedLocked && i === ld.sealedIndex;
      const isComplete = t.length === cap && WS.isUniform(t);
      el.classList.toggle('locked', isSealed);
      el.classList.toggle('complete', isComplete);
      el.classList.toggle('selected', this.selected === i);
      el.setAttribute('aria-disabled', isSealed ? 'true' : 'false');

      let seal = el.querySelector('.tube-seal');
      if (isSealed) {
        if (!seal) {
          seal = document.createElement('div');
          seal.className = 'tube-seal';
          const keyPal = WS.getColor(ld.keyColor);
          seal.innerHTML = WS.Icons.lock + '<span class="seal-dot" style="--c-main:' + keyPal.main + '"></span>';
          el.appendChild(seal);
        }
      } else if (seal) {
        seal.remove();
      }
    }
    if (!$('gameScreen').hidden) this.layout();
  };

  WS.UI.prototype.layout = function () {
    const area = $('playArea');
    const board = $('board');
    const n = this.tubeEls.length;
    if (!n || !area || $('gameScreen').hidden) return;
    const areaRect = area.getBoundingClientRect();
    const keyVisible = !$('keyHint').hidden;
    const W = Math.max(220, areaRect.width - 8);
    const H = Math.max(150, areaRect.height - (keyVisible ? 46 : 8));
    const gap = Math.max(8, Math.min(18, Math.round(W / 42)));
    const maxCols = Math.min(n, Math.max(4, Math.floor((W + gap) / 50)));

    let best = null;
    for (let cols = 1; cols <= maxCols; cols++) {
      const rows = Math.ceil(n / cols);
      const byWidth = (W - (cols - 1) * gap) / cols;
      const byHeight = ((H - (rows - 1) * gap) / rows) / 1.74;
      const w = Math.min(byWidth, byHeight, 100);
      if (w < 40) continue;
      const score = w - rows * 1.5 - (cols > n ? 5 : 0);
      if (!best || score > best.score) best = { cols: cols, w: w, h: w * 1.74, gap: gap, score: score };
    }
    if (!best) {
      const cols = maxCols;
      const rows = Math.ceil(n / cols);
      best = {
        cols: cols,
        w: Math.max(32, Math.min((W - (cols - 1) * gap) / cols, ((H - (rows - 1) * gap) / rows) / 1.74)),
        h: 0,
        gap: gap,
        score: 0
      };
      best.h = best.w * 1.74;
    }
    board.style.setProperty('--tube-w', Math.floor(best.w) + 'px');
    board.style.setProperty('--tube-h', Math.floor(best.h) + 'px');
    board.style.gridTemplateColumns = 'repeat(' + best.cols + ', var(--tube-w))';
    board.style.gap = best.gap + 'px';
  };

  WS.UI.prototype.onTubeClick = function (index) {
    const g = this.game;
    const s = g.state;
    const b = s.board;
    const ld = s.levelData;
    if (s.won || b.won) return;
    if (this.selected === -1) {
      if (b.sealedLocked && index === ld.sealedIndex) {
        WS.Audio.play('error');
        WS.Audio.vibrate(20);
        this.shake(index);
        const c = WS.getColor(ld.keyColor);
        this.toast('Соберите ' + c.name + ' в обычной колбе, чтобы открыть эту');
        return;
      }
      if (!b.tubes[index].length) {
        WS.Audio.play('error');
        this.shake(index);
        this.toast('Эта колба пуста');
        return;
      }
      if (b.tubes[index].length === ld.capacity && WS.isUniform(b.tubes[index])) {
        WS.Audio.play('error');
        this.shake(index);
        this.toast('Эта колба уже собрана');
        return;
      }
      this.selected = index;
      WS.Audio.play('select');
      this.renderBoard();
      return;
    }

    if (this.selected === index) {
      this.selected = -1;
      WS.Audio.play('deselect');
      this.renderBoard();
      return;
    }

    const check = g.canPour(this.selected, index);
    if (check.ok) {
      this.startPour(this.selected, index);
      return;
    }

    if (g.isSelectable(index)) {
      this.selected = index;
      WS.Audio.play('select');
      this.renderBoard();
    } else {
      WS.Audio.play('error');
      WS.Audio.vibrate(18);
      this.shake(index);
      if (check.reason === 'sealed') {
        const c = WS.getColor(ld.keyColor);
        this.toast('Сначала соберите ' + c.name + ', чтобы открыть колбу');
      } else if (check.reason === 'color') {
        this.toast('Переливать можно только на такой же цвет');
      } else if (check.reason === 'fullTarget') {
        this.toast('Колба заполнена');
      }
    }
  };

  /* === Реалистичное переливание: наклон + поток + плавный уровень в обеих колбах === */
  WS.UI.prototype.startPour = function (from, to) {
    const before = this.game.snapshot();
    const result = this.game.pour(from, to);
    if (!result.ok) {
      this.selected = -1;
      this.render();
      return;
    }
    this.selected = -1;
    this.busy = true;

    const animate = !!this.game.state.settings.animations;
    if (!animate) {
      this.render();
      WS.Audio.play('pour');
      this.busy = false;
      this.afterPour(result);
      return;
    }

    const board = $('board');
    const boardRect = board.getBoundingClientRect();
    const fromRect = this.tubeEls[from].getBoundingClientRect();
    const toRect = this.tubeEls[to].getBoundingClientRect();
    const cap = this.game.state.levelData.capacity;
    const sign = (toRect.left + toRect.width / 2) >= (fromRect.left + fromRect.width / 2) ? 1 : -1;
    const w = fromRect.width, h = fromRect.height, tw = toRect.width;
    const pal = WS.getColor(result.color);

    this.renderBoard(before.tubes);
    const fEl = this.tubeEls[from];
    const tEl = this.tubeEls[to];
    fEl.classList.add('pouring-from');
    tEl.classList.add('pouring-to');
    fEl.style.transformOrigin = (sign > 0 ? '100% 85%' : '0% 85%');

    // Подготовка верхнего слоя источника: уменьшаем только его высоту
    const srcRun = trailingRun(before.tubes[from], result.color);
    const srcSegs = fEl.querySelectorAll('.tube-segment');
    const srcTop = srcSegs[srcSegs.length - 1];
    if (srcTop) {
      srcTop.classList.add('anim-seg');
      srcTop.style.transform = 'scaleY(1)';
    }

    // Подготовка верхнего слоя цели: наращиваем только верхний слой нужного цвета
    const dstRun = trailingRun(before.tubes[to], result.color);
    const dstLiquid = tEl.querySelector('.tube-liquid');
    let dstTop;
    if (dstRun > 0) {
      const segs = dstLiquid.querySelectorAll('.tube-segment');
      dstTop = segs[segs.length - 1];
      dstTop.style.height = (((dstRun + result.amount) / cap) * 100).toFixed(4) + '%';
      dstTop.classList.add('anim-seg');
      dstTop.style.transform = 'scaleY(' + (dstRun / (dstRun + result.amount)).toFixed(4) + ')';
    } else {
      dstTop = document.createElement('div');
      dstTop.className = 'tube-segment anim-seg';
      dstTop.style.height = ((result.amount / cap) * 100).toFixed(4) + '%';
      dstTop.style.setProperty('--c-light', pal.light);
      dstTop.style.setProperty('--c-main', pal.main);
      dstTop.style.setProperty('--c-dark', pal.dark);
      dstTop.style.transform = 'scaleY(0.0001)';
      dstLiquid.appendChild(dstTop);
    }

    // Геометрия: точка губы наклонённой колбы и устье целевой колбы
    const fLeft = fromRect.left - boardRect.left, fTop = fromRect.top - boardRect.top;
    const tLeft = toRect.left - boardRect.left, tTop = toRect.top - boardRect.top;
    const tiltDeg = 52;
    const rad = sign * tiltDeg * Math.PI / 180;
    const originX = sign > 0 ? w : 0;
    const originY = h * 0.85;
    const lipX = sign > 0 ? w * 0.94 : w * 0.06;
    const dx = lipX - originX, dy = 5 - originY;
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
    const sx = tLeft + tw * 0.5 - sign * tw * 0.08;
    const sy = tTop - Math.min(26, h * 0.16);
    const tx = sx - (fLeft + originX + rx);
    const ty = sy - (fTop + originY + ry);
    const ex = tLeft + tw * 0.5;
    const ey = tTop + 9;
    const cx = sx + (ex - sx) * 0.55;
    const cy = sy + (ey - sy) * 0.06;
    const d = 'M ' + sx.toFixed(1) + ' ' + sy.toFixed(1) +
      ' Q ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);

    // SVG-слой потока, капель и всплеска
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'pour-fx');
    svg.setAttribute('width', boardRect.width);
    svg.setAttribute('height', boardRect.height);
    svg.setAttribute('viewBox', '0 0 ' + boardRect.width + ' ' + boardRect.height);
    const defs = document.createElementNS(SVG_NS, 'defs');
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    grad.setAttribute('id', 'wsPourGrad');
    grad.setAttribute('gradientUnits', 'userSpaceOnUse');
    grad.setAttribute('x1', sx); grad.setAttribute('y1', sy);
    grad.setAttribute('x2', ex); grad.setAttribute('y2', ey);
    [['0%', pal.light], ['45%', pal.main], ['100%', pal.dark]].forEach(function (st) {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', st[0]);
      stop.setAttribute('stop-color', st[1]);
      grad.appendChild(stop);
    });
    defs.appendChild(grad);
    svg.appendChild(defs);

    const makePath = function (cls, stroke, width) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('class', cls);
      p.setAttribute('d', d);
      p.setAttribute('stroke', stroke);
      p.setAttribute('stroke-width', width);
      p.setAttribute('stroke-opacity', '0');
      svg.appendChild(p);
      return p;
    };
    const streamW = Math.max(6, Math.min(11, w * 0.1));
    const glow = makePath('pour-stream-main', 'url(#wsPourGrad)', streamW + 5);
    const main = makePath('pour-stream-main', 'url(#wsPourGrad)', streamW);
    const shine = makePath('pour-stream-shine', 'rgba(255,255,255,.72)', 2);
    shine.setAttribute('stroke-dasharray', '9 15');

    const splash = document.createElementNS(SVG_NS, 'ellipse');
    splash.setAttribute('class', 'pour-splash');
    splash.setAttribute('cx', ex);
    splash.setAttribute('cy', ey + 2);
    splash.setAttribute('rx', tw * .2);
    splash.setAttribute('ry', 3.5);
    splash.setAttribute('fill', pal.light);
    svg.appendChild(splash);

    const drops = [];
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('class', 'pour-drop');
      c.setAttribute('r', Math.max(2, streamW * .3));
      c.setAttribute('fill', pal.main);
      svg.appendChild(c);
      drops.push(c);
    }
    board.appendChild(svg);
    const len = main.getTotalLength ? main.getTotalLength() : Math.hypot(ex - sx, ey - sy) * 1.1;
    main.setAttribute('stroke-dasharray', len + ' ' + len);
    main.setAttribute('stroke-dashoffset', len);
    glow.setAttribute('stroke-dasharray', len + ' ' + len);
    glow.setAttribute('stroke-dashoffset', len);

    const DURATION = 920;
    const LIFT_END = 230;
    const FLOW_START = 185;
    const FLOW_END = 715;
    const RETURN_START = 700;
    const t0 = performance.now();
    let soundPlayed = false;
    let finished = false;
    const self = this;

    function finish() {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(self.pourRaf);
      self.pourTimers.forEach(clearTimeout);
      self.pourTimers = [];
      if (svg.parentNode) svg.parentNode.removeChild(svg);
      fEl.classList.remove('pouring-from');
      tEl.classList.remove('pouring-to');
      fEl.style.transform = '';
      fEl.style.transformOrigin = '';
      tEl.style.transform = '';
      if (srcTop) srcTop.classList.remove('anim-seg');
      if (dstTop) dstTop.classList.remove('anim-seg');
      self.busy = false;
      self.render();
      self.afterPour(result);
    }

    function frame(now) {
      const t = Math.min(DURATION, now - t0);
      if (!soundPlayed && t >= FLOW_START) {
        soundPlayed = true;
        WS.Audio.play('pour');
        WS.Audio.vibrate(10);
      }
      const lift = easeOutCubic(clamp(t / LIFT_END));
      const ret = easeInOutCubic(clamp((t - RETURN_START) / (DURATION - RETURN_START)));
      const f = lift * (1 - ret);
      fEl.style.transform = 'translate(' + (tx * f).toFixed(2) + 'px,' + (ty * f).toFixed(2) + 'px) rotate(' + (sign * tiltDeg * f).toFixed(2) + 'deg)';
      tEl.style.transform = 'translateY(' + (-6 * f).toFixed(2) + 'px) scale(' + (1 + .03 * f).toFixed(3) + ')';

      const flow = easeInOutSine(clamp((t - FLOW_START) / (FLOW_END - FLOW_START)));
      if (srcTop) srcTop.style.transform = 'scaleY(' + Math.max(0, 1 - flow * (result.amount / srcRun)).toFixed(4) + ')';
      if (dstTop) {
        const dstScale = dstRun > 0
          ? (dstRun + flow * result.amount) / (dstRun + result.amount)
          : Math.max(.0001, flow);
        dstTop.style.transform = 'scaleY(' + dstScale.toFixed(4) + ')';
      }

      const appear = clamp((t - (FLOW_START - 35)) / 100);
      const fade = 1 - clamp((t - (FLOW_END - 25)) / 105);
      const alpha = appear * fade;
      const reveal = easeOutCubic(clamp((t - (FLOW_START - 40)) / 120));
      main.setAttribute('stroke-opacity', alpha.toFixed(3));
      glow.setAttribute('stroke-opacity', (alpha * .3).toFixed(3));
      shine.setAttribute('stroke-opacity', (alpha * .7).toFixed(3));
      main.setAttribute('stroke-dashoffset', (len * (1 - reveal)).toFixed(1));
      glow.setAttribute('stroke-dashoffset', (len * (1 - reveal)).toFixed(1));
      shine.setAttribute('stroke-dashoffset', (-(t * .09) % 24).toFixed(1));

      splash.setAttribute('opacity', (alpha * .5).toFixed(2));
      splash.setAttribute('rx', (tw * (.14 + .08 * Math.pow(Math.sin(flow * Math.PI * 7), 2))).toFixed(1));
      drops.forEach(function (c, i) {
        const u = (flow * 2.5 + i / 3) % 1;
        const p = quadPoint(sx, sy, cx, cy, ex, ey, u);
        c.setAttribute('cx', p.x.toFixed(1));
        c.setAttribute('cy', p.y.toFixed(1));
        c.setAttribute('opacity', (alpha * (flow > .02 && flow < .98 ? .9 : 0)).toFixed(2));
      });

      if (t < DURATION) self.pourRaf = requestAnimationFrame(frame);
      else finish();
    }
    this.pourRaf = requestAnimationFrame(frame);
  };

  WS.UI.prototype.popSeal = function (index) {
    const el = this.tubeEls[index];
    if (!el) return;
    const ghost = document.createElement('div');
    ghost.className = 'tube-seal seal-pop';
    ghost.innerHTML = WS.Icons.lock;
    el.appendChild(ghost);
    const burst = document.createElement('div');
    burst.className = 'seal-burst';
    const bw = el.offsetWidth * 1.35;
    burst.style.width = bw + 'px';
    burst.style.height = bw + 'px';
    burst.style.left = '50%';
    burst.style.top = '50%';
    el.appendChild(burst);
    this.pulseElement(el, 'bonus-flash');
    setTimeout(function () {
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (burst.parentNode) burst.parentNode.removeChild(burst);
    }, 620);
  };

  WS.UI.prototype.afterPour = function (result) {
    if (result.unlocked) {
      WS.Audio.play('unlock');
      WS.Audio.vibrate([15, 40, 15]);
      this.popSeal(result.unlocked.index);
      this.toast('Запечатанная колба открыта!');
    } else if (result.tubeCompleted && !result.win) {
      WS.Audio.play('coin');
      this.pulseElement(this.tubeEls[result.to], 'complete-pop');
    }
    if (result.win) {
      setTimeout(function () { this.showWin(result); }.bind(this), 320);
    } else if (!this.game.hasLegalMoves()) {
      setTimeout(function () { this.showNoMoves(); }.bind(this), 360);
    }
  };

  WS.UI.prototype.useUndo = function () {
    if (this.busy) return;
    const res = this.game.undo();
    if (!res.ok) {
      WS.Audio.play('error');
      if (res.reason === 'noBonus') this.toast('Бонусы «Отмена» закончились. Пополните в магазине');
      else if (res.reason === 'noHistory') this.toast('Нет ходов для отмены');
      else this.toast('Отмена недоступна');
      return;
    }
    WS.Audio.play('undo');
    this.pulseElement('btnUndo', 'used');
    this.selected = -1;
    this.render();
    this.pulseBoard();
    this.toast('Ход отменён');
  };

  WS.UI.prototype.useShuffle = function () {
    if (this.busy || this.game.state.won) return;
    const res = this.game.shuffle();
    if (!res.ok) {
      WS.Audio.play('error');
      if (res.reason === 'noBonus') this.toast('Бонусы «Перемешивание» закончились. Пополните в магазине');
      else this.toast('Не удалось перемешать колбы');
      return;
    }
    WS.Audio.play('shuffle');
    this.pulseElement('btnShuffle', 'used');
    this.selected = -1;
    this.render();
    if (this.game.state.settings.animations) {
      this.tubeEls.forEach(function (el, i) {
        setTimeout(function () {
          el.classList.add('shake', 'bonus-flash');
          setTimeout(function () { el.classList.remove('shake', 'bonus-flash'); }, 420);
        }, i * 35);
      });
    }
    this.toast('Колбы перемешаны (решение гарантировано)');
    if (res.unlocked) {
      WS.Audio.play('unlock');
      this.popSeal(res.unlocked.index);
      this.toast('Запечатанная колба открыта!');
    }
  };

  WS.UI.prototype.useExtra = function () {
    if (this.busy || this.game.state.won) return;
    const res = this.game.extraTube();
    if (!res.ok) {
      WS.Audio.play('error');
      if (res.reason === 'noBonus') this.toast('Бонусы «+ Колба» закончились. Пополните в магазине');
      else if (res.reason === 'limit') this.toast('Достигнут максимум колб');
      return;
    }
    WS.Audio.play('bonus');
    this.pulseElement('btnExtra', 'used');
    this.selected = -1;
    this.renderBoard(null, -1, true);
    this.render();
    this.toast('Добавлена пустая колба');
  };

  WS.UI.prototype.confirmRestart = function () {
    if (this.busy) return;
    this.showConfirm('Начать уровень заново?', 'Текущий прогресс этого уровня будет сброшен, а колбы вернутся в исходное положение. Потраченные бонусы не возвращаются.', 'Начать заново', function () {
      this.game.restart();
      this.selected = -1;
      this.closeModal();
      this.render();
      this.pulseBoard();
      this.toast('Уровень сброшен');
    }.bind(this));
  };

  /* === Модальные окна === */
  WS.UI.prototype.showModal = function (name, html, closable) {
    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = 0;
      $('modalOverlay').classList.remove('closing');
    }
    this.currentModal = name;
    this.modals[name] = true;
    const overlay = $('modalOverlay');
    const modal = $('modal');
    modal.innerHTML = html;
    overlay.hidden = false;
    overlay.dataset.closable = closable === false ? '0' : '1';
    modal.classList.remove('modal');
    void modal.offsetWidth;
    modal.classList.add('modal');
    this.hooks.onModalOpen && this.hooks.onModalOpen(name);
  };

  WS.UI.prototype.closeModal = function () {
    if (this.currentModal === 'win') return;
    this.dismissModal();
  };

  WS.UI.prototype.dismissModal = function () {
    const overlay = $('modalOverlay');
    if (overlay.hidden && !this.closeTimer) {
      this.currentModal = null;
      return;
    }
    this.currentModal = null;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    if (!this.game.state.settings.animations || !overlay.animate) {
      overlay.hidden = true;
      $('modal').innerHTML = '';
      overlay.classList.remove('closing');
      return;
    }
    overlay.classList.remove('closing');
    void overlay.offsetWidth;
    overlay.classList.add('closing');
    this.closeTimer = setTimeout(function () {
      overlay.hidden = true;
      overlay.classList.remove('closing');
      $('modal').innerHTML = '';
      this.closeTimer = 0;
    }.bind(this), 175);
  };

  WS.UI.prototype.closeButton = function () {
    return '<button class="modal-close" data-action="close" type="button" aria-label="Закрыть">' + WS.Icons.close + '</button>';
  };

  WS.UI.prototype.balanceBannerHTML = function () {
    return '<div class="balance-banner"><span class="balance-label">Ваш баланс</span>' +
      '<span class="balance-value">' + WS.Icons.coin + '<span class="balance-num">' + this.game.state.coins + '</span></span></div>';
  };

  WS.UI.prototype.showWin = function (result) {
    WS.Audio.play('win');
    WS.Audio.vibrate([25, 50, 25, 50, 40]);
    const s = this.game.state;
    const html = '<div class="win-hero">' +
        '<div class="win-badge">' + WS.Icons.star + '</div>' +
        '<h2>Уровень ' + s.level + ' пройден!</h2>' +
        '<p class="subtitle">Все цвета аккуратно разлиты по колбам</p>' +
        '<div class="win-reward">' + WS.Icons.coin + ' +' + result.reward + ' монет' +
          (result.firstClear ? '' : ' <span style="font-size:11px;opacity:.7">(повтор)</span>') + '</div>' +
        '<div class="win-stats"><div><b>' + s.board.moves + '</b>ходов</div><div><b>' + s.coins + '</b>монет</div><div><b>' + s.stats.levelsWon + '</b>пройдено</div></div>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-primary" data-action="next-level" type="button">' + WS.Icons.play + ' Следующий уровень</button>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-soft" data-action="levels" type="button">Уровни</button>' +
        '<button class="btn btn-soft" data-action="replay-level" type="button">Переиграть</button>' +
      '</div>';
    this.showModal('win', html, false);
    if (result.reward > 0) {
      this.animateCoins(result.reward, $('modal').querySelector('.win-reward'));
    }
  };

  WS.UI.prototype.showNoMoves = function () {
    if (this.currentModal || this.game.state.won) return;
    const html = this.closeButton() +
      '<h2>Нет доступных ходов</h2>' +
      '<p class="subtitle">Жидкость нельзя перелить ни в одну колбу. Попробуйте отменить ход или перемешать.</p>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-primary" data-action="no-moves-undo" type="button">' + WS.Icons.undo + ' Отменить (' + this.game.state.bonuses.undo + ')</button>' +
        '<button class="btn btn-soft" data-action="no-moves-shuffle" type="button">' + WS.Icons.shuffle + ' Перемешать (' + this.game.state.bonuses.shuffle + ')</button>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-soft btn-block" data-action="close" type="button">Продолжить</button></div>';
    this.showModal('nomoves', html, true);
  };

  WS.UI.prototype.showShop = function (flashId) {
    const s = this.game.state;
    let rows = '';
    WS.SHOP_ITEMS.forEach(function (item) {
      const can = s.coins >= item.price;
      const icon = item.type === 'undo' ? 'undo' : item.type === 'shuffle' ? 'shuffle' : 'plus';
      rows += '<div class="card-row' + (flashId === item.id ? ' purchase-flash' : '') + '" data-row="' + item.id + '">' +
        '<div class="card-icon' + (item.type === 'extra' ? ' gold-icon' : '') + '">' + WS.Icons[icon] + '</div>' +
        '<div class="card-body"><div class="card-title">' + BONUS_NAMES[item.type] + ' ×' + item.amount + '</div>' +
        '<div class="card-desc">У вас: ' + s.bonuses[item.type] + ' шт.</div></div>' +
        '<div class="card-side"><span class="price' + (can ? '' : ' short') + '">' + WS.Icons.coin + ' ' + item.price + '</span>' +
        '<button class="mini-btn' + (can ? '' : ' cant-afford') + '" type="button" data-action="buy" data-id="' + item.id + '">Купить</button></div>' +
      '</div>';
    });
    const html = this.closeButton() +
      '<h2>Магазин бонусов</h2>' +
      '<p class="subtitle">Пополняйте бонусы для сложных уровней</p>' +
      this.balanceBannerHTML() +
      '<div class="list">' + rows + '</div>';
    this.showModal('shop', html, true);
  };

  WS.UI.prototype.showDaily = function () {
    const s = this.game.state;
    WS.Daily.sync(s);
    const readyCount = WS.Daily.readyCount(s);
    let rows = '';
    s.daily.quests.forEach(function (q) {
      const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
      const done = q.progress >= q.target;
      let action;
      if (q.claimed) action = '<span style="font-size:18px;color:#24b272">' + WS.Icons.check + '</span>';
      else if (done) action = '<button class="mini-btn gold" type="button" data-action="claim" data-id="' + q.id + '">Забрать</button>';
      else action = '<span class="price">' + WS.Icons.coin + ' ' + q.reward + '</span>';
      rows += '<div class="card-row' + (done && !q.claimed ? ' quest-ready' : '') + (q.claimed ? ' quest-done' : '') + '">' +
        '<div class="card-icon">' + (WS.Icons[q.icon] || WS.Icons.star) + '</div>' +
        '<div class="card-body"><div class="card-title">' + q.title + '</div>' +
        '<div class="card-desc">' + Math.min(q.progress, q.target) + ' / ' + q.target + ' · награда ' + q.reward + ' монет</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div></div>' +
        '<div class="card-side">' + action + '</div>' +
      '</div>';
    });
    const dateObj = new Date();
    const dateLabel = dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    const html = this.closeButton() +
      '<h2>Ежедневные задания</h2>' +
      '<p class="subtitle">' + dateLabel + ' · задания обновляются каждый день</p>' +
      this.balanceBannerHTML() +
      '<div class="list">' + rows + '</div>' +
      (readyCount > 1 ? '<div class="modal-actions"><button class="btn btn-gold btn-block" type="button" data-action="claim-all">Забрать все награды</button></div>' : '');
    this.showModal('daily', html, true);
  };

  WS.UI.prototype.showSettings = function () {
    const set = this.game.state.settings;
    const row = function (key, title, desc, icon, on) {
      return '<div class="setting-row"><div style="display:flex;align-items:center;gap:10px">' +
        '<div class="card-icon" style="width:36px;height:36px;font-size:18px">' + WS.Icons[icon] + '</div>' +
        '<div><div class="card-title">' + title + '</div><div class="card-desc">' + desc + '</div></div></div>' +
        '<button class="switch' + (on ? ' on' : '') + '" type="button" data-action="setting" data-key="' + key + '" aria-label="' + title + '"></button></div>';
    };
    const installBtn = !this.hooks.isStandalone
      ? '<button class="btn btn-soft btn-block" type="button" data-action="install">' + WS.Icons.phone + ' Установить приложение</button>'
      : '';
    const html = this.closeButton() +
      '<h2>Настройки</h2>' +
      '<p class="subtitle">Сохранение и награды хранятся только на вашем устройстве</p>' +
      row('sound', 'Звук', 'Звуки переливания и наград', 'volume', set.sound) +
      row('vibration', 'Вибрация', 'Отклик на телефоне', 'phone', set.vibration) +
      row('animations', 'Анимации', 'Плавное переливание жидкости', 'drop', set.animations) +
      '<div class="modal-actions"><button class="btn btn-soft" type="button" data-action="help">' + WS.Icons.info + ' Как играть</button>' +
      '<button class="btn btn-soft" type="button" data-action="shop">' + WS.Icons.shop + ' Магазин</button></div>' +
      installBtn +
      '<div class="modal-actions"><button class="btn btn-danger btn-block" type="button" data-action="reset">Сбросить весь прогресс</button></div>' +
      '<p class="subtitle" style="text-align:center;margin:12px 0 0;font-size:11px">Water Sort Puzzle · офлайн-версия 1.0</p>';
    this.showModal('settings', html, true);
  };

  WS.UI.prototype.showLevels = function () {
    const s = this.game.state;
    let cells = '';
    const total = Math.min(s.maxLevel + 1, 200);
    for (let i = 1; i <= total; i++) {
      const done = !!s.completedLevels[i];
      const current = i === s.level;
      const locked = i > s.maxLevel;
      const cls = 'level-cell' + (current ? ' current' : done ? ' done' : '') + (locked ? ' locked' : '');
      cells += '<button class="' + cls + '" type="button" data-action="go-level" data-level="' + i + '"' +
        (locked ? ' disabled' : '') + '>' + i + (done ? '<span class="icon">' + WS.Icons.check + '</span>' : '') + '</button>';
    }
    const html = this.closeButton() +
      '<h2>Уровни</h2>' +
      '<p class="subtitle">Пройдено: ' + Object.keys(s.completedLevels).length + ' · открыто: ' + s.maxLevel + '</p>' +
      '<div class="level-grid">' + cells + '</div>';
    this.showModal('levels', html, true);
  };

  WS.UI.prototype.showHelp = function () {
    const html = this.closeButton() +
      '<h2>Как играть</h2>' +
      '<p class="subtitle">Разлейте жидкость так, чтобы в каждой колбе был только один цвет</p>' +
      '<div class="help-steps">' +
        '<div class="help-step"><span class="help-num">1</span><span>Нажмите на колбу, чтобы выбрать её, затем нажмите на колбу, куда перелить верхний слой.</span></div>' +
        '<div class="help-step"><span class="help-num">2</span><span>Переливать можно только в пустую колбу или в колбу с таким же верхним цветом. Места должно хватать.</span></div>' +
        '<div class="help-step"><span class="help-num">3</span><span>Запечатанная колба открывается, когда вы соберёте цвет, указанный на её печати, в одной из обычных колб.</span></div>' +
        '<div class="help-step"><span class="help-num">4</span><span>Бонусы «Отмена», «Перемешать» и «+ Колба» помогают в сложный момент. Пополняйте их за монеты в магазине и выполняйте ежедневные задания.</span></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-primary btn-block" type="button" data-action="close">Понятно, играть!</button></div>';
    this.showModal('help', html, true);
  };

  WS.UI.prototype.showConfirm = function (title, text, okLabel, onConfirm) {
    this._confirmCallback = onConfirm;
    const html = this.closeButton() +
      '<h2>' + title + '</h2>' +
      '<p class="subtitle">' + text + '</p>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-primary" type="button" data-action="confirm-ok">' + okLabel + '</button>' +
        '<button class="btn btn-soft" type="button" data-action="close">Отмена</button>' +
      '</div>';
    this.showModal('confirm', html, true);
  };

  WS.UI.prototype.showInstallGuide = function () {
    const html = this.closeButton() +
      '<h2>Установка на iPhone</h2>' +
      '<p class="subtitle">Игра работает без интернета и запускается как обычное приложение</p>' +
      '<div class="help-steps">' +
        '<div class="help-step"><span class="help-num">1</span><span>Откройте игру в <b>Safari</b> (один раз, с интернетом).</span></div>' +
        '<div class="help-step"><span class="help-num">2</span><span>Нажмите кнопку <b>«Поделиться»</b> внизу экрана.</span></div>' +
        '<div class="help-step"><span class="help-num">3</span><span>Выберите <b>«На экран «Домой»»</b> и подтвердите.</span></div>' +
        '<div class="help-step"><span class="help-num">4</span><span>Запускайте игру с главного экрана — она откроется на весь экран и будет доступна офлайн.</span></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-primary btn-block" type="button" data-action="close">Готово</button></div>';
    this.showModal('install-guide', html, true);
  };

  WS.UI.prototype.handleAction = function (action, el) {
    const g = this.game;
    const s = g.state;
    switch (action) {
      case 'close':
        this.closeModal();
        break;
      case 'next-level':
        this.dismissModal();
        g.nextLevel();
        this.selected = -1;
        this.render();
        this.pulseBoard();
        break;
      case 'replay-level':
        this.dismissModal();
        g.restart();
        this.selected = -1;
        this.render();
        this.pulseBoard();
        break;
      case 'levels':
        this.showLevels();
        break;
      case 'go-level': {
        const n = parseInt(el.getAttribute('data-level'), 10);
        if (g.goToLevel(n)) {
          this.dismissModal();
          this.selected = -1;
          this.render();
          this.pulseBoard();
        }
        break;
      }
      case 'help':
        this.showHelp();
        break;
      case 'shop':
        this.showShop();
        break;
      case 'daily':
        this.showDaily();
        break;
      case 'settings':
        this.showSettings();
        break;
      case 'install-guide':
        this.showInstallGuide();
        break;
      case 'install':
        if (this.hooks.install) this.hooks.install();
        else this.showInstallGuide();
        break;
      case 'buy': {
        const itemId = el.getAttribute('data-id');
        const item = WS.SHOP_ITEMS.filter(function (it) { return it.id === itemId; })[0];
        const res = g.buy(itemId);
        if (res.ok) {
          WS.Audio.play('coin');
          WS.Audio.vibrate(12);
          this.toast('Куплено: ' + BONUS_NAMES[res.item.type] + ' ×' + res.item.amount);
          this.showShop(itemId);
          this.render();
          this.pulseBalance();
        } else {
          WS.Audio.play('error');
          this.pulseElement('menuCoins', 'shake');
          this.pulseElement('btnShopHeader', 'shake');
          const need = item ? item.price : 0;
          this.toast('Недостаточно монет: нужно ' + need + ', у вас ' + s.coins);
        }
        break;
      }
      case 'claim': {
        const reward = g.claimQuest(el.getAttribute('data-id'));
        if (reward > 0) {
          WS.Audio.play('coin');
          WS.Audio.vibrate(15);
          const rect = el.getBoundingClientRect();
          this.showDaily();
          this.render();
          this.animateCoins(reward, rect);
          this.toast('Получено ' + reward + ' монет!');
        }
        break;
      }
      case 'claim-all': {
        let total = 0;
        s.daily.quests.forEach(function (q) {
          if (!q.claimed && q.progress >= q.target) total += g.claimQuest(q.id);
        });
        if (total > 0) {
          WS.Audio.play('coin');
          const rect = el.getBoundingClientRect();
          this.showDaily();
          this.render();
          this.animateCoins(total, rect);
          this.toast('Получено ' + total + ' монет!');
        }
        break;
      }
      case 'setting': {
        const key = el.getAttribute('data-key');
        s.settings[key] = !s.settings[key];
        g.save();
        document.body.classList.toggle('no-animations', !s.settings.animations);
        WS.Audio.enabled = !!s.settings.sound;
        WS.Audio.vibration = !!s.settings.vibration;
        if (s.settings.sound) WS.Audio.play('select');
        this.showSettings();
        break;
      }
      case 'reset':
        this.showConfirm('Сбросить прогресс?', 'Уровни, монеты, бонусы и задания будут удалены без возможности восстановления.', 'Сбросить', function () {
          WS.Storage.reset();
          this._confirmCallback = null;
          this.dismissModal();
          this.hooks.onReset && this.hooks.onReset();
        }.bind(this));
        break;
      case 'confirm-ok':
        if (this._confirmCallback) {
          const cb = this._confirmCallback;
          this._confirmCallback = null;
          cb();
        }
        break;
      case 'no-moves-undo':
        this.dismissModal();
        this.useUndo();
        break;
      case 'no-moves-shuffle':
        this.dismissModal();
        this.useShuffle();
        break;
      default:
        break;
    }
  };

  WS.UI.prototype.showTutorial = function () {
    const html = this.closeButton() +
      '<h2>Добро пожаловать!</h2>' +
      '<p class="subtitle">Разлейте цветную жидкость по отдельным колбам</p>' +
      '<div class="help-steps">' +
        '<div class="help-step"><span class="help-num">1</span><span>Нажмите на колбу, затем на ту, куда хотите перелить верхний слой.</span></div>' +
        '<div class="help-step"><span class="help-num">2</span><span>Можно переливать в пустую колбу или на такой же цвет.</span></div>' +
        '<div class="help-step"><span class="help-num">3</span><span>За монеты покупайте бонусы, а за ежедневные задания получайте новые!</span></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-primary btn-block" type="button" data-action="close">Начать игру</button></div>';
    this.showModal('tutorial', html, true);
  };
})(window);
