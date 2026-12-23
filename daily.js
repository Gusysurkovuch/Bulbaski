/* Ежедневные задания: генерируются локально по дате, полностью офлайн */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  function todayKey(date) {
    const d = date || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function makeQuest(type, rng) {
    let title, target, reward, icon;
    switch (type) {
      case 'levels':
        target = 2 + Math.floor(rng() * 3);
        title = 'Пройдите ' + target + ' ' + (target === 2 ? 'уровня' : 'уровней');
        reward = target * 15;
        icon = 'flag';
        break;
      case 'pours':
        target = 12 + Math.floor(rng() * 14);
        title = 'Сделайте ' + target + ' переливаний';
        reward = 25 + Math.floor(target / 2);
        icon = 'drop';
        break;
      case 'undo':
        target = 1 + Math.floor(rng() * 2);
        title = 'Используйте отмену ' + target + ' ' + (target === 1 ? 'раз' : 'раза');
        reward = 25 + target * 10;
        icon = 'undo';
        break;
      case 'shuffle':
        target = 1 + Math.floor(rng() * 2);
        title = 'Перемешайте колбы ' + target + ' ' + (target === 1 ? 'раз' : 'раза');
        reward = 30 + target * 10;
        icon = 'shuffle';
        break;
      case 'extra':
        target = 1 + Math.floor(rng() * 2);
        title = 'Добавьте колбу ' + target + ' ' + (target === 1 ? 'раз' : 'раза');
        reward = 30 + target * 10;
        icon = 'plus';
        break;
      case 'tubes':
        target = 3 + Math.floor(rng() * 4);
        title = 'Соберите ' + target + ' полных колб';
        reward = 20 + target * 6;
        icon = 'tube';
        break;
      case 'moves':
        target = 8 + Math.floor(rng() * 6);
        title = 'Пройдите уровень за ≤ ' + target + ' ходов';
        reward = 45;
        icon = 'bolt';
        break;
      case 'sealed':
        target = 1;
        title = 'Откройте запечатанную колбу';
        reward = 50;
        icon = 'lock';
        break;
      default:
        target = 1;
        title = 'Задание';
        reward = 20;
        icon = 'star';
    }
    return {
      id: type,
      type: type,
      title: title,
      target: target,
      progress: 0,
      reward: reward,
      claimed: false,
      icon: icon
    };
  }

  function generate(dateKey, profileSeed, maxLevel) {
    const seed = WS.hashString('daily:' + dateKey + ':' + (profileSeed || 1));
    const rng = WS.makeRng(seed);
    let pool = ['levels', 'pours', 'undo', 'shuffle', 'extra', 'tubes', 'moves'];
    if (maxLevel >= 3) pool.push('sealed');
    WS.shuffle(pool, rng);
    return pool.slice(0, 4).map(function (type) {
      return makeQuest(type, rng);
    });
  }

  WS.Daily = {
    todayKey: todayKey,

    sync: function (state) {
      const date = todayKey();
      if (!state.daily || state.daily.date !== date) {
        state.daily = {
          date: date,
          quests: generate(date, state.profileSeed, state.maxLevel || 1)
        };
        return true;
      }
      if (!Array.isArray(state.daily.quests) || !state.daily.quests.length) {
        state.daily.quests = generate(date, state.profileSeed, state.maxLevel || 1);
        return true;
      }
      return false;
    },

    onEvent: function (state, type, payload) {
      if (!state.daily || state.daily.date !== todayKey()) this.sync(state);
      const quests = state.daily.quests;
      let changed = false;
      for (let i = 0; i < quests.length; i++) {
        const q = quests[i];
        if (q.claimed || q.progress >= q.target) continue;
        let add = 0;
        if (q.type === type && type !== 'levelWin') add = 1;
        else if (type === 'levelWin' && q.type === 'levels') add = 1;
        else if (type === 'levelWin' && q.type === 'moves' && payload && payload.moves <= q.target) {
          q.progress = q.target;
          changed = true;
          continue;
        }
        if (add > 0) {
          q.progress = Math.min(q.target, q.progress + add);
          changed = true;
        }
      }
      return changed;
    },

    readyCount: function (state) {
      if (!state.daily) return 0;
      return state.daily.quests.filter(function (q) {
        return !q.claimed && q.progress >= q.target;
      }).length;
    },

    claim: function (state, questId) {
      if (!state.daily) return 0;
      for (let i = 0; i < state.daily.quests.length; i++) {
        const q = state.daily.quests[i];
        if (q.id === questId && !q.claimed && q.progress >= q.target) {
          q.claimed = true;
          state.coins += q.reward;
          return q.reward;
        }
      }
      return 0;
    }
  };
})(window);
