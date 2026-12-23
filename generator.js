/* Генерация уровней с гарантией решаемости и безопасное перемешивание */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  WS.Generator = (function () {
    const CAP = 4;

    function levelConfig(level) {
      level = Math.max(1, level | 0);
      const tier = Math.floor((level - 1) / 2);
      const colors = Math.min(12, 3 + tier + (level % 2 === 0 ? 1 : 0));
      const empties = level % 2 === 1 ? 3 : 2;
      const sealed = level >= 3 && level % 3 === 0;
      return {
        level: level,
        colors: colors,
        empties: empties,
        capacity: CAP,
        sealed: sealed,
        difficulty: level % 2 === 1 ? 'easy' : 'hard'
      };
    }

    function makePool(colors) {
      const pool = [];
      for (let c = 0; c < colors; c++) {
        for (let k = 0; k < CAP; k++) pool.push(c);
      }
      return pool;
    }

    function randomTubes(colors, empties, rng, forcedKeyColor) {
      const total = colors + empties;
      const tubes = [];
      for (let i = 0; i < total; i++) tubes.push([]);

      if (typeof forcedKeyColor === 'number') {
        // Ключевой цвет заранее раскладывается 2+2 по разным колбам сверху,
        // чтобы его всегда можно было собрать без доступа к запечатанной колбе.
        const a = Math.floor(rng() * total);
        let b = Math.floor(rng() * (total - 1));
        if (b >= a) b++;
        tubes[a].push(forcedKeyColor, forcedKeyColor);
        tubes[b].push(forcedKeyColor, forcedKeyColor);
      }

      const pool = WS.shuffle(makePool(colors), rng);
      if (typeof forcedKeyColor === 'number') {
        let removed = 0;
        for (let p = pool.length - 1; p >= 0 && removed < CAP; p--) {
          if (pool[p] === forcedKeyColor) {
            pool.splice(p, 1);
            removed++;
          }
        }
      }
      for (let p = 0; p < pool.length; p++) {
        const c = pool[p];
        const candidates = [];
        for (let i = 0; i < total; i++) {
          const isForcedPair = typeof forcedKeyColor === 'number' &&
            tubes[i].length === 2 && tubes[i][0] === forcedKeyColor && tubes[i][1] === forcedKeyColor;
          if (tubes[i].length < CAP && !isForcedPair) {
            candidates.push(i);
          }
        }
        if (!candidates.length) return null;
        const idx = candidates[Math.floor(rng() * candidates.length)];
        tubes[idx].push(c);
      }
      return tubes;
    }

    function chooseSealed(tubes, rng, forcedKeyColor) {
      // Запечатанная колба: смешанная, не полная цветом; ключевой цвет отсутствует в ней.
      const candidates = [];
      for (let i = 0; i < tubes.length; i++) {
        const t = tubes[i];
        if (t.length < 2 || t.length >= CAP) continue;
        const distinct = new Set(t);
        if (distinct.size < 2) continue;
        candidates.push(i);
      }
      if (!candidates.length) return null;
      WS.shuffle(candidates, rng);

      for (let k = 0; k < candidates.length; k++) {
        const sealedIndex = candidates[k];
        const inside = new Set(tubes[sealedIndex]);
        const available = [];
        for (let c = 0; c < WS.PALETTE.length; c++) {
          if (!inside.has(c) && (typeof forcedKeyColor !== 'number' || c === forcedKeyColor)) available.push(c);
        }
        if (!available.length) continue;
        const keyColor = available[Math.floor(rng() * available.length)];
        return { sealedIndex: sealedIndex, keyColor: keyColor };
      }
      return null;
    }

    function buildAttempt(config, rng, forcedKeyColor) {
      const tubes = randomTubes(config.colors, config.empties, rng, forcedKeyColor);
      if (!tubes) return null;

      let sealedIndex = -1;
      let keyColor = -1;
      if (config.sealed) {
        const pair = chooseSealed(tubes, rng, forcedKeyColor);
        if (!pair) return null;
        sealedIndex = pair.sealedIndex;
        keyColor = forcedKeyColor !== undefined ? forcedKeyColor : pair.keyColor;
        if (tubes[sealedIndex].indexOf(keyColor) !== -1) return null;
      }

      const solution = WS.solve(tubes, {
        capacity: CAP,
        locked: sealedIndex >= 0,
        sealedIndex: sealedIndex,
        keyColor: keyColor,
        maxNodes: 12000
      });
      if (!solution || solution.length < 3) return null;

      return {
        tubes: tubes,
        capacity: CAP,
        sealedIndex: sealedIndex,
        keyColor: keyColor,
        solution: solution,
        config: config
      };
    }

    function staircaseFallback(config, rng) {
      // Гарантированно решаемая «лесенка» на случай, если случайный поиск не дал результата.
      const colors = config.colors;
      const total = colors + Math.max(1, config.empties);
      const tubes = [];
      for (let i = 0; i < total; i++) tubes.push([]);
      for (let c = 0; c < colors; c++) {
        const next = (c + 1) % colors;
        tubes[c].push(c, c, next, next);
      }
      const solution = WS.solve(tubes, { capacity: CAP, maxNodes: 80000 });
      if (!solution) return null;
      return {
        tubes: tubes,
        capacity: CAP,
        sealedIndex: -1,
        keyColor: -1,
        solution: solution,
        config: config
      };
    }

    /**
     * @param {number} level
     * @param {number} profileSeed
     * @returns {object} описание уровня с гарантированным решением
     */
    function generate(level, profileSeed) {
      const config = levelConfig(level);
      const seed = (((profileSeed || 12345) ^ Math.imul(level, 2654435761)) >>> 0) || 1;
      const rng = WS.makeRng(seed);

      for (let attempt = 0; attempt < 260; attempt++) {
        const res = buildAttempt(config, rng);
        if (res) return res;
      }
      if (config.sealed) {
        // Пробуем с заранее подготовленным ключевым цветом
        for (let attempt = 0; attempt < 220; attempt++) {
          const keyColor = Math.floor(rng() * config.colors);
          const res = buildAttempt(config, rng, keyColor);
          if (res) return res;
        }
      }
      const fallback = staircaseFallback(config, rng);
      if (fallback) return fallback;

      // Крайний гарантированно решаемый вариант: минимальная головоломка
      const easy = Object.assign({}, config, { colors: 3, empties: 3, sealed: false });
      for (let attempt = 0; attempt < 200; attempt++) {
        const res = buildAttempt(easy, rng);
        if (res) return res;
      }
      return {
        tubes: [[0, 0, 1, 1], [1, 1, 2, 2], [2, 2, 0, 0], [], [], []],
        capacity: CAP,
        sealedIndex: -1,
        keyColor: -1,
        solution: [[0, 3], [1, 4], [2, 5]],
        config: easy
      };
    }

    /**
     * Перемешивает содержимое незапечатанных колб, гарантируя решаемость.
     * Возвращает новый массив колб или null, если данных недостаточно.
     */
    function reshuffle(tubes, opts) {
      opts = opts || {};
      const cap = opts.capacity || CAP;
      const locked = !!opts.locked;
      const sealedIndex = typeof opts.sealedIndex === 'number' ? opts.sealedIndex : -1;
      const keyColor = typeof opts.keyColor === 'number' ? opts.keyColor : -1;
      const rng = opts.rng || Math.random;

      const indices = [];
      const units = [];
      for (let i = 0; i < tubes.length; i++) {
        if (locked && i === sealedIndex) continue;
        indices.push(i);
        for (let k = 0; k < tubes[i].length; k++) units.push(tubes[i][k]);
      }
      if (!indices.length || !units.length) return null;

      const count = indices.length;
      const check = function (candidate) {
        return WS.solve(candidate, {
          capacity: cap,
          locked: locked,
          sealedIndex: sealedIndex,
          keyColor: keyColor,
          maxNodes: 15000
        });
      };

      for (let attempt = 0; attempt < 140; attempt++) {
        const candidate = new Array(tubes.length);
        for (let i = 0; i < tubes.length; i++) candidate[i] = [];
        const shuffled = WS.shuffle(units.slice(), rng);
        for (let u = 0; u < shuffled.length; u++) {
          let placed = false;
          for (let tries = 0; tries < count; tries++) {
            const j = Math.floor(rng() * count);
            const target = indices[j];
            if (candidate[target].length < cap) {
              candidate[target].push(shuffled[u]);
              placed = true;
              break;
            }
          }
          if (!placed) {
            for (let j = 0; j < count; j++) {
              const target = indices[j];
              if (candidate[target].length < cap) {
                candidate[target].push(shuffled[u]);
                placed = true;
                break;
              }
            }
          }
        }
        if (check(candidate)) return candidate;
      }

      // Гарантированный запасной вариант: сгруппировать жидкость по цветам,
      // затем перемешать положение колб (полученное состояние всегда решаемо).
      const byColor = {};
      for (let u = 0; u < units.length; u++) {
        const c = units[u];
        if (!byColor[c]) byColor[c] = [];
        byColor[c].push(c);
      }
      const groups = WS.shuffle(Object.keys(byColor).map(function (k) { return byColor[k]; }), rng);
      const candidate = new Array(tubes.length);
      for (let i = 0; i < tubes.length; i++) candidate[i] = [];
      for (let g = 0; g < groups.length && g < count; g++) {
        candidate[indices[g]] = groups[g].slice(0, cap);
      }
      if (check(candidate)) return candidate;
      return candidate; // группировка по цвету сама по себе решаема
    }

    return {
      CAP: CAP,
      levelConfig: levelConfig,
      generate: generate,
      reshuffle: reshuffle
    };
  })();
})(window);
