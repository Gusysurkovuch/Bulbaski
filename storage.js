/* Локальное сохранение: localStorage + резервная копия в IndexedDB (надёжно на iOS) */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  const LS_KEY = 'watersort_save_v1';
  const DB_NAME = 'watersort_puzzle_db';
  const STORE = 'saves';
  let dbPromise = null;
  let idbTimer = null;
  let pendingState = null;

  function readLocal() {
    try {
      const raw = global.localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeLocal(state) {
    try {
      global.localStorage.setItem(LS_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) return reject(new Error('IndexedDB недоступна'));
      let req;
      try {
        req = global.indexedDB.open(DB_NAME, 1);
      } catch (e) {
        return reject(e);
      }
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Ошибка IndexedDB')); };
    });
    return dbPromise;
  }

  function readIDB() {
    return new Promise(function (resolve) {
      let done = false;
      const timer = setTimeout(function () {
        if (!done) { done = true; resolve(null); }
      }, 1800);
      openDB().then(function (db) {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get('main');
        req.onsuccess = function () {
          if (!done) { done = true; clearTimeout(timer); resolve(req.result || null); }
        };
        req.onerror = function () {
          if (!done) { done = true; clearTimeout(timer); resolve(null); }
        };
      }).catch(function () {
        if (!done) { done = true; clearTimeout(timer); resolve(null); }
      });
    });
  }

  function writeIDBNow(state) {
    openDB().then(function (db) {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state, 'main');
    }).catch(function () { /* localStorage остаётся основным хранилищем */ });
  }

  function cloneSafe(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return null;
    }
  }

  WS.Storage = {
    load: function () {
      return Promise.all([readLocal(), readIDB()]).then(function (results) {
        const local = results[0];
        const backup = results[1];
        if (local && backup) {
          return (backup.updatedAt || 0) > (local.updatedAt || 0) ? backup : local;
        }
        return local || backup || null;
      });
    },

    save: function (state) {
      state.updatedAt = Date.now();
      writeLocal(state);
      pendingState = cloneSafe(state);
      if (idbTimer) clearTimeout(idbTimer);
      idbTimer = setTimeout(function () {
        idbTimer = null;
        if (pendingState) {
          writeIDBNow(pendingState);
          pendingState = null;
        }
      }, 250);
    },

    flush: function (state) {
      if (state) {
        state.updatedAt = Date.now();
        writeLocal(state);
        writeIDBNow(cloneSafe(state));
      } else if (pendingState) {
        writeIDBNow(pendingState);
        pendingState = null;
      }
    },

    reset: function () {
      if (idbTimer) { clearTimeout(idbTimer); idbTimer = null; }
      pendingState = null;
      try { global.localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ }
      openDB().then(function (db) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete('main');
      }).catch(function () { /* ignore */ });
    }
  };
})(window);
