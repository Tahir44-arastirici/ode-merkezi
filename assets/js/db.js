/* =========================================================
 * ÖDEME MERKEZİ - db.js
 * IndexedDB veri katmanı. IndexedDB yoksa (veya testte)
 * bellek içi yedek saklayıcı ile çalışır.
 * Store'lar: cards, card_periods, records, payments, notifyLog, docs, meta
 * ========================================================= */
'use strict';
OM.db = (function () {
  var DB_NAME = 'odeme_merkezi_db';
  var DB_VERSION = 1;
  var STORES = ['cards', 'card_periods', 'records', 'payments', 'notifyLog', 'docs', 'meta'];

  var idb = null;                 // gerçek IndexedDB bağlantısı
  var mem = {};                   // bellek yedeği: store -> Map(id -> obj)
  var useMem = false;

  STORES.forEach(function (s) { mem[s] = new Map(); });

  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB yok')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = function (ev) {
        var d = req.result;
        STORES.forEach(function (s) {
          if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB açılamadı')); };
      req.onblocked = function () { reject(new Error('IndexedDB kilitli')); };
    });
  }

  function tx(store, mode, fn) {
    return new Promise(function (resolve, reject) {
      var st = idb.transaction(store, mode).objectStore(store);
      var r;
      try { r = fn(st); } catch (e) { reject(e); return; }
      if (!r) { resolve(); return; }
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }

  var api = {
    driver: 'memory',
    memoryOnly: false,   // test için zorla bellek

    init: function () {
      if (api.memoryOnly) { api.driver = 'memory'; return Promise.resolve('memory'); }
      return openIdb().then(function (conn) {
        idb = conn;
        api.driver = 'indexeddb';
        return 'indexeddb';
      }).catch(function (err) {
        console.warn('IndexedDB açılamadı, bellek moduna geçildi:', err);
        api.driver = 'memory';
        return 'memory';
      });
    },

    put: function (store, obj) {
      if (!obj || !obj.id) return Promise.reject(new Error('id yok'));
      mem[store].set(obj.id, JSON.parse(JSON.stringify(obj)));
      if (api.driver !== 'indexeddb') return Promise.resolve(obj.id);
      return tx(store, 'readwrite', function (st) { st.put(obj); }).then(function () { return obj.id; });
    },

    bulkPut: function (store, arr) {
      if (api.driver !== 'indexeddb') {
        arr.forEach(function (o) { mem[store].set(o.id, JSON.parse(JSON.stringify(o))); });
        return Promise.resolve();
      }
      return new Promise(function (resolve, reject) {
        var t = idb.transaction(store, 'readwrite');
        var st = t.objectStore(store);
        arr.forEach(function (o) { st.put(o); mem[store].set(o.id, JSON.parse(JSON.stringify(o))); });
        t.oncomplete = function () { resolve(); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    },

    get: function (store, id) {
      if (api.driver !== 'indexeddb') return Promise.resolve(mem[store].get(id) || null);
      return tx(store, 'readonly', function (st) { return st.get(id); })
        .then(function (v) { return v || mem[store].get(id) || null; });
    },

    all: function (store) {
      if (api.driver !== 'indexeddb') return Promise.resolve(Array.from(mem[store].values()));
      return tx(store, 'readonly', function (st) { return st.getAll(); })
        .then(function (rows) {
          rows = rows || [];
          if (rows.length === 0 && mem[store].size > 0) return Array.from(mem[store].values());
          return rows;
        });
    },

    remove: function (store, id) {
      mem[store].delete(id);
      if (api.driver !== 'indexeddb') return Promise.resolve();
      return tx(store, 'readwrite', function (st) { st.delete(id); });
    },

    clear: function (store) {
      mem[store].clear();
      if (api.driver !== 'indexeddb') return Promise.resolve();
      return tx(store, 'readwrite', function (st) { st.clear(); });
    },

    // Geri yükleme: tüm store'ları verilen veriyle değiştirir
    replaceAll: function (data) {
      var stores = Object.keys(mem);
      var chain = Promise.resolve();
      stores.forEach(function (s) {
        chain = chain.then(function () { return api.clear(s); })
          .then(function () {
            var rows = (data && data[s]) || [];
            rows = rows.filter(function (o) { return o && o.id; });
            return api.bulkPut(s, rows);
          });
      });
      return chain;
    },

    // JSON dışa aktarım için tüm veri
    exportAll: function () {
      var out = { __app: 'ODEME_MERKEZI', __version: 1, __exportedAt: new Date().toISOString() };
      var jobs = STORES.map(function (s) {
        return api.all(s).then(function (rows) { out[s] = rows; });
      });
      return Promise.all(jobs).then(function () { return out; });
    }
  };

  return api;
})();
