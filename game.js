/* Игровая логика: состояние, переливания, бонусы, уровни, награды */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  WS.SHOP_ITEMS = [
    { id: 'undo3',    type: 'undo',    amount: 3, price: 40 },
    { id: 'undo8',    type: 'undo',    amount: 8, price: 90 },
    { id: 'shuffle2', type: 'shuffle', amount: 2, price: 45 },
    { id: 'shuffle5', type: 'shuffle', amount: 5, price: 100 },
    { id: 'extra2',   type: 'extra',   amount: 2, price: 50 },
    { id: 'extra5',   type: 'extra',   amount: 5, price: 110 }
  ];

  WS.createDefaultState = function () {
    return {
      version: 1,
      updatedAt: 0,
      profileSeed: Math.floor(Math.random() * 1000000000) + 1,
      level: 1,
      maxLevel: 1,
      coins: 60,
      bonuses: { undo: 3, shuffle: 2, extra: 2 },
      stats: {
        levelsWon: 0, pours: 0, tubesCompleted: 0,
        undosUsed: 0, shufflesUsed: 0, extrasUsed: 0, sealedUnlocked: 0
      },
      completedLevels: {},
      levelData: null,
      board: null,
      daily: null,
      settings: {
        sound: true,
        vibration: true,
        animations: true,
        tutorialSeen: false,
        installHintDismissed: false
      },
      won: false,
      lastReward: 0
    };
  };

  function normalizeState(raw) {
    const base = WS.createDefaultState();
    if (!raw || typeof raw !== 'object') return base;
    const s = Object.assign(base, raw);
    s.bonuses = Object.assign(base.bonuses, raw.bonuses || {});
    s.stats = Object.assign(base.stats, raw.stats || {});
    s.settings = Object.assign(base.settings, raw.settings || {});
    s.completedLevels = raw.completedLevels || {};
    s.level = Math.max(1, s.level | 0);
    s.maxLevel = Math.max(s.level, s.maxLevel | 0);
    s.coins = Math.max(0, s.coins | 0);
    ['undo', 'shuffle', 'extra'].forEach(function (k) {
      s.bonuses[k] = Math.max(0, s.bonuses[k] | 0);
    });
    if (s.board && !Array.isArray(s.board.history)) s.board.history = [];
    return s;
  }

  WS.Game = function (state, hooks) {
    this.state = normalizeState(state);
    this.hooks = hooks || {};
  };

  WS.Game.prototype.emit = function (name, payload) {
    if (typeof this.hooks[name] === 'function') this.hooks[name](payload);
  };

  WS.Game.prototype.save = function () {
    this.emit('save', this.state);
  };

  WS.Game.prototype.init = function () {
    const dailyChanged = WS.Daily.sync(this.state);
    const needsBoard = !this.state.board || !this.state.levelData ||
      this.state.levelData.level !== this.state.level ||
      !Array.isArray(this.state.board.tubes);
    if (needsBoard) {
      this.loadLevel(this.state.level, true);
    } else {
      this.checkUnlock();
      if (dailyChanged) this.save();
    }
    this.emit('change');
  };

  WS.Game.prototype.loadLevel = function (level, silent) {
    const data = WS.Generator.generate(level, this.state.profileSeed);
    this.state.level = level;
    this.state.won = false;
    this.state.lastReward = 0;
    this.state.levelData = {
      level: level,
      tubes: WS.cloneTubes(data.tubes),
      capacity: data.capacity,
      sealedIndex: data.sealedIndex,
      keyColor: data.keyColor,
      config: data.config,
      solution: data.solution
    };
    this.state.board = {
      tubes: WS.cloneTubes(data.tubes),
      sealedLocked: data.sealedIndex >= 0,
      moves: 0,
      extraAdded: false,
      won: false,
      history: []
    };
    if (!silent) {
      this.save();
      this.emit('change');
    } else {
      this.save();
    }
  };

  WS.Game.prototype.snapshot = function () {
    const b = this.state.board;
    return {
      tubes: WS.cloneTubes(b.tubes),
      sealedLocked: b.sealedLocked,
      moves: b.moves,
      extraAdded: b.extraAdded
    };
  };

  WS.Game.prototype.restore = function (snap) {
    const b = this.state.board;
    b.tubes = WS.cloneTubes(snap.tubes);
    b.sealedLocked = !!snap.sealedLocked;
    b.moves = snap.moves || 0;
    b.extraAdded = !!snap.extraAdded;
    b.won = false;
  };

  WS.Game.prototype.pushHistory = function (snap) {
    const h = this.state.board.history;
    h.push(snap || this.snapshot());
    if (h.length > 80) h.shift();
  };

  WS.Game.prototype.canPour = function (from, to) {
    const s = this.state;
    const b = s.board;
    const ld = s.levelData;
    if (!b || s.won || b.won) return { ok: false, reason: 'won' };
    if (from === to || from < 0 || to < 0 || from >= b.tubes.length || to >= b.tubes.length) {
      return { ok: false, reason: 'same' };
    }
    const sealedIndex = ld ? ld.sealedIndex : -1;
    if (b.sealedLocked && (from === sealedIndex || to === sealedIndex)) {
      return { ok: false, reason: 'sealed' };
    }
    const cap = ld ? ld.capacity : 4;
    const src = b.tubes[from];
    const dst = b.tubes[to];
    if (!src.length) return { ok: false, reason: 'emptySource' };
    if (dst.length >= cap) return { ok: false, reason: 'fullTarget' };
    const color = src[src.length - 1];
    if (dst.length && dst[dst.length - 1] !== color) return { ok: false, reason: 'color' };

    let run = 1;
    while (run < src.length && src[src.length - 1 - run] === color) run++;
    return { ok: true, color: color, amount: Math.min(run, cap - dst.length) };
  };

  WS.Game.prototype.isSelectable = function (i) {
    const s = this.state;
    const b = s.board;
    if (!b || s.won || b.won) return false;
    if (b.sealedLocked && i === s.levelData.sealedIndex) return false;
    const t = b.tubes[i];
    if (!t || !t.length) return false;
    if (t.length === s.levelData.capacity && WS.isUniform(t)) return false;
    return true;
  };

  WS.Game.prototype.checkUnlock = function () {
    const s = this.state;
    const b = s.board;
    const ld = s.levelData;
    if (!b || !ld || !b.sealedLocked || ld.sealedIndex < 0) return null;
    const cap = ld.capacity;
    const keyColor = ld.keyColor;
    let allDone = true;
    let keyCollected = false;
    for (let i = 0; i < b.tubes.length; i++) {
      const t = b.tubes[i];
      const complete = t.length === cap && WS.isUniform(t);
      if (t.length && !complete) allDone = false;
      if (i !== ld.sealedIndex && complete && t[0] === keyColor) keyCollected = true;
    }
    if (keyCollected || allDone) {
      b.sealedLocked = false;
      s.stats.sealedUnlocked++;
      WS.Daily.onEvent(s, 'sealedUnlock');
      return { index: ld.sealedIndex, color: keyColor };
    }
    return null;
  };

  WS.Game.prototype.checkWin = function () {
    const s = this.state;
    const b = s.board;
    if (b.sealedLocked) return false;
    const cap = s.levelData.capacity;
    for (let i = 0; i < b.tubes.length; i++) {
      const t = b.tubes[i];
      if (t.length && (t.length !== cap || !WS.isUniform(t))) return false;
    }
    return true;
  };

  WS.Game.prototype.pour = function (from, to) {
    const check = this.canPour(from, to);
    if (!check.ok) return check;
    const s = this.state;
    const b = s.board;
    const before = this.snapshot();
    const src = b.tubes[from];
    const dst = b.tubes[to];

    for (let k = 0; k < check.amount; k++) dst.push(src.pop());
    this.pushHistory(before);
    b.moves++;
    s.stats.pours++;
    WS.Daily.onEvent(s, 'pour');

    let tubeCompleted = false;
    if (dst.length === s.levelData.capacity && WS.isUniform(dst)) {
      s.stats.tubesCompleted++;
      WS.Daily.onEvent(s, 'tubeComplete');
      tubeCompleted = true;
    }

    const unlocked = this.checkUnlock();

    let win = false;
    let reward = 0;
    let firstClear = false;
    if (this.checkWin()) {
      win = true;
      b.won = true;
      s.won = true;
      s.stats.levelsWon++;
      firstClear = !s.completedLevels[s.level];
      const efficiency = Math.max(0, 20 - Math.floor(b.moves / 2));
      reward = firstClear ? (20 + s.level * 2 + efficiency) : 5;
      s.coins += reward;
      s.lastReward = reward;
      s.completedLevels[s.level] = true;
      if (s.level + 1 > s.maxLevel) s.maxLevel = s.level + 1;
      WS.Daily.onEvent(s, 'levelWin', { moves: b.moves });
    }

    this.save();
    this.emit('change');
    return {
      ok: true,
      from: from,
      to: to,
      color: check.color,
      amount: check.amount,
      before: before,
      after: this.snapshot(),
      tubeCompleted: tubeCompleted,
      unlocked: unlocked,
      win: win,
      reward: reward,
      firstClear: firstClear
    };
  };

  WS.Game.prototype.undo = function () {
    const s = this.state;
    const b = s.board;
    if (s.won || b.won) return { ok: false, reason: 'won' };
    if (s.bonuses.undo <= 0) return { ok: false, reason: 'noBonus' };
    if (!b.history.length) return { ok: false, reason: 'noHistory' };
    const snap = b.history.pop();
    this.restore(snap);
    s.bonuses.undo--;
    s.stats.undosUsed++;
    WS.Daily.onEvent(s, 'undo');
    this.save();
    this.emit('change');
    return { ok: true };
  };

  WS.Game.prototype.shuffle = function () {
    const s = this.state;
    const b = s.board;
    if (s.won || b.won) return { ok: false, reason: 'won' };
    if (s.bonuses.shuffle <= 0) return { ok: false, reason: 'noBonus' };
    const ld = s.levelData;
    const next = WS.Generator.reshuffle(b.tubes, {
      capacity: ld.capacity,
      locked: b.sealedLocked,
      sealedIndex: ld.sealedIndex,
      keyColor: ld.keyColor
    });
    if (!next) return { ok: false, reason: 'failed' };
    this.pushHistory();
    b.tubes = next;
    s.bonuses.shuffle--;
    s.stats.shufflesUsed++;
    WS.Daily.onEvent(s, 'shuffle');
    const unlocked = this.checkUnlock();
    this.save();
    this.emit('change');
    return { ok: true, unlocked: unlocked };
  };

  WS.Game.prototype.extraTube = function () {
    const s = this.state;
    const b = s.board;
    if (s.won || b.won) return { ok: false, reason: 'won' };
    if (s.bonuses.extra <= 0) return { ok: false, reason: 'noBonus' };
    if (b.tubes.length >= 18) return { ok: false, reason: 'limit' };
    this.pushHistory();
    b.tubes.push([]);
    b.extraAdded = true;
    s.bonuses.extra--;
    s.stats.extrasUsed++;
    WS.Daily.onEvent(s, 'extra');
    this.save();
    this.emit('change');
    return { ok: true };
  };

  WS.Game.prototype.restart = function () {
    const s = this.state;
    const ld = s.levelData;
    if (!ld) return;
    s.board = {
      tubes: WS.cloneTubes(ld.tubes),
      sealedLocked: ld.sealedIndex >= 0,
      moves: 0,
      extraAdded: false,
      won: false,
      history: []
    };
    s.won = false;
    s.lastReward = 0;
    this.save();
    this.emit('change');
  };

  WS.Game.prototype.nextLevel = function () {
    this.loadLevel(this.state.level + 1, true);
    this.save();
    this.emit('change');
  };

  WS.Game.prototype.goToLevel = function (level) {
    level = Math.max(1, level | 0);
    if (level > this.state.maxLevel) return false;
    this.loadLevel(level, true);
    this.save();
    this.emit('change');
    return true;
  };

  WS.Game.prototype.buy = function (itemId) {
    const item = WS.SHOP_ITEMS.filter(function (it) { return it.id === itemId; })[0];
    if (!item) return { ok: false, reason: 'unknown' };
    if (this.state.coins < item.price) return { ok: false, reason: 'coins' };
    this.state.coins -= item.price;
    this.state.bonuses[item.type] += item.amount;
    this.save();
    this.emit('change');
    return { ok: true, item: item };
  };

  WS.Game.prototype.claimQuest = function (id) {
    const reward = WS.Daily.claim(this.state, id);
    if (reward > 0) {
      this.save();
      this.emit('change');
    }
    return reward;
  };

  WS.Game.prototype.hasLegalMoves = function () {
    const s = this.state;
    return WS.hasLegalMove(s.board.tubes, s.levelData.capacity, s.board.sealedLocked, s.levelData.sealedIndex);
  };
})(window);
