/* Решатель головоломки: используется для гарантии решаемости уровня и перемешивания */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  function isUniform(tube) {
    if (tube.length < 2) return true;
    const c = tube[0];
    for (let i = 1; i < tube.length; i++) if (tube[i] !== c) return false;
    return true;
  }

  function isSolved(tubes, cap) {
    cap = cap || 4;
    for (let i = 0; i < tubes.length; i++) {
      const t = tubes[i];
      if (t.length && (t.length !== cap || !isUniform(t))) return false;
    }
    return true;
  }

  function tubeKey(tube, cap) {
    // Дополняем до ёмкости для компактного ключа
    let s = '';
    for (let i = 0; i < tube.length; i++) s += String.fromCharCode(48 + tube[i]);
    return s;
  }

  function stateKey(tubes, locked, sealedIndex) {
    const parts = [];
    for (let i = 0; i < tubes.length; i++) {
      if (locked && i === sealedIndex) continue; // запечатанная колба неподвижна
      parts.push(tubeKey(tubes[i]));
    }
    parts.sort();
    return (locked ? '@' : '') + parts.join('|');
  }

  function generateMoves(tubes, cap, locked, sealedIndex, keyColor, firstEmpty) {
    const moves = [];
    for (let i = 0; i < tubes.length; i++) {
      if (locked && i === sealedIndex) continue;
      const src = tubes[i];
      const len = src.length;
      if (!len) continue;
      const color = src[len - 1];
      let run = 1;
      while (run < len && src[len - 1 - run] === color) run++;
      const srcUniform = run === len;

      for (let j = 0; j < tubes.length; j++) {
        if (j === i || (locked && j === sealedIndex)) continue;
        const dst = tubes[j];
        const space = cap - dst.length;
        if (space <= 0) continue;
        const dstLen = dst.length;
        if (dstLen > 0 && dst[dstLen - 1] !== color) continue;
        if (dstLen === 0 && j !== firstEmpty) continue; // симметрия пустых колб

        const amount = Math.min(run, space);
        if (dstLen === 0 && srcUniform) continue; // перестановка готовой колбы в пустую бесполезна

        let score = 0;
        if (dstLen + amount === cap) score += 120;
        if (dstLen > 0) score += 40;
        if (amount === run) score += 10;
        if (len === amount) score += 8;
        if (dstLen === 0 && !srcUniform) score -= 15;
        if (locked && keyColor === color && dstLen + amount === cap) score += 300;

        moves.push({ i: i, j: j, amount: amount, score: score });
      }
    }
    moves.sort(function (a, b) { return b.score - a.score; });
    return moves;
  }

  /**
   * Ищет решение головоломки.
   * @param {number[][]} tubes - начальное состояние (не изменяется)
   * @param {object} opts - { capacity, locked, sealedIndex, keyColor, maxNodes, maxDepth }
   * @returns {Array<[number,number]>|null} последовательность ходов [из, в] или null
   */
  WS.solve = function (tubes, opts) {
    opts = opts || {};
    const cap = opts.capacity || 4;
    const locked = !!opts.locked;
    const sealedIndex = typeof opts.sealedIndex === 'number' ? opts.sealedIndex : -1;
    const keyColor = typeof opts.keyColor === 'number' ? opts.keyColor : -1;
    const maxNodes = opts.maxNodes || 30000;
    const maxDepth = opts.maxDepth || 140;

    const work = WS.cloneTubes(tubes);
    const visited = new Set();
    const path = [];
    let nodes = 0;

    function dfs(isLocked, depth) {
      if (nodes++ > maxNodes || depth > maxDepth) return false;
      if (!isLocked && isSolved(work, cap)) return true;

      const k = stateKey(work, isLocked, sealedIndex);
      if (visited.has(k)) return false;
      visited.add(k);

      let firstEmpty = -1;
      for (let j = 0; j < work.length; j++) {
        if ((!isLocked || j !== sealedIndex) && work[j].length === 0) {
          firstEmpty = j;
          break;
        }
      }

      const moves = generateMoves(work, cap, isLocked, sealedIndex, keyColor, firstEmpty);
      for (let m = 0; m < moves.length; m++) {
        const mv = moves[m];
        const src = work[mv.i];
        const dst = work[mv.j];
        const color = src[src.length - 1];

        for (let t = 0; t < mv.amount; t++) dst.push(src.pop());
        path.push([mv.i, mv.j]);

        let nextLocked = isLocked;
        if (isLocked && keyColor >= 0 && dst.length === cap && isUniform(dst) && dst[0] === keyColor) {
          nextLocked = false;
        }

        if (dfs(nextLocked, depth + 1)) return true;

        path.pop();
        for (let t = 0; t < mv.amount; t++) src.push(dst.pop());
      }
      return false;
    }

    return dfs(locked, 0) ? path.slice() : null;
  };

  WS.hasLegalMove = function (tubes, cap, locked, sealedIndex) {
    cap = cap || 4;
    let firstEmpty = -1;
    for (let j = 0; j < tubes.length; j++) {
      if ((!locked || j !== sealedIndex) && tubes[j].length === 0) {
        firstEmpty = j;
        break;
      }
    }
    for (let i = 0; i < tubes.length; i++) {
      if (locked && i === sealedIndex) continue;
      const src = tubes[i];
      if (!src.length) continue;
      if (src.length === cap && isUniform(src)) continue;
      const color = src[src.length - 1];
      for (let j = 0; j < tubes.length; j++) {
        if (j === i || (locked && j === sealedIndex)) continue;
        const dst = tubes[j];
        if (dst.length >= cap) continue;
        if (dst.length > 0 && dst[dst.length - 1] !== color) continue;
        if (dst.length === 0 && j !== firstEmpty) continue;
        return true;
      }
    }
    return false;
  };

  WS.isUniform = isUniform;
})(window);
