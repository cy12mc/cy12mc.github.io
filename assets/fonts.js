/* cy12 的数学小组 — 字体加载层
 *
 * 奶酪体只在首次访问时下载一次，之后从浏览器本地存储直取、零请求。
 *
 * 流程：
 *   1. 查 IndexedDB（库 cheese-font / 表 files / 键 handwrite.ttf）
 *   2. 命中 → 直接从本地 Blob 注册 FontFace，不发任何网络请求
 *   3. 未命中 → 后台静默 fetch CDN，写入 IndexedDB，再注册
 *
 * 加载门：字体字节未就绪前，正文不渲染，页面只显示静态的「正在加载…」，
 * 避免先闪一帧系统字体（FOUT）。字体就绪即开闸，失败或超时也开闸——
 * 内容永远可见优先于字体正确。
 *
 * 浏览器不允许网页写 C:\Users 任意路径，字体实际落在当前浏览器
 * profile 的 AppData 目录下，效果等价：只下载一次、之后本地直取。
 */
(function () {
  'use strict';

  var FONT_FAMILY = 'Komi Cheese';
  var CACHE_KEY = 'handwrite.ttf';
  var CDN_URL =
    'https://api.gitproxy.dev/raw.githubusercontent.com/cy12mc/cy12mc.github.io/refs/heads/main/handwrite.ttf';
  var DB_NAME = 'cheese-font';
  var STORE = 'files';

  /* 兜底时限：CDN 慢或挂掉时，到点先放行内容，字体晚到再换。 */
  var GATE_TIMEOUT = 6000;

  var root = document.documentElement;

  /* 开闸。'cheese' = 手写体就绪；'fallback' = 放弃等待，用系统字体。
     幂等：已开闸后不再被超时改回 fallback。 */
  var released = false;

  function openGate(state) {
    if (released) return;
    released = true;
    root.setAttribute('data-font', state);
    var gate = document.getElementById('fontGate');
    if (gate) gate.setAttribute('hidden', '');
  }

  var timer = setTimeout(function () { openGate('fallback'); }, GATE_TIMEOUT);
  /* 一旦开闸就不再需要这个定时器 */
  var stopWatchdog = function () { clearTimeout(timer); };

  /* 太老的浏览器没有 FontFace / IndexedDB：直接开闸，别把门焊死 */
  if (typeof window.FontFace !== 'function' || !window.indexedDB) {
    stopWatchdog();
    openGate('fallback');
    return;
  }

  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbGet(db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readonly');
      var req = tx.objectStore(STORE).get(CACHE_KEY);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbPut(db, blob) {
    return new Promise(function (resolve) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, CACHE_KEY);
      tx.oncomplete = function () { resolve(true); };
      /* 配额写满之类：忽略，本次仍可用内存里的 buffer */
      tx.onerror = function () { resolve(false); };
    });
  }

  /* 只有真正拿到字体字节才注册。失败一律静默回退系统字体。 */
  function register(buffer) {
    var face = new FontFace(FONT_FAMILY, buffer, {
      /* 单字重字体声明 400–900 范围：700/900 处复用心形，禁止合成加粗 */
      weight: '400 900',
      style: 'normal',
      display: 'swap'
    });
    return face.load().then(function (loaded) {
      document.fonts.add(loaded);
      /* 字体已进 document.fonts，字符渲染才会真的换手写体；
         再等一帧，确保首屏绘制时用的就是它。 */
      return new Promise(function (resolve) {
        requestAnimationFrame(function () { requestAnimationFrame(resolve); });
      }).then(function () {
        stopWatchdog();
        openGate('cheese');
        return true;
      });
    });
  }

  function fromNetwork(db) {
    return fetch(CDN_URL, { mode: 'cors', credentials: 'omit', cache: 'force-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buffer) {
        /* 先注册（首屏立刻用上），再落盘（失败不影响本次显示） */
        return register(buffer).then(function () {
          if (!db) return true;
          try {
            return dbPut(db, new Blob([buffer], { type: 'font/ttf' }));
          } catch (e) { return true; }
        });
      });
  }

  openDB()
    .then(function (db) {
      return dbGet(db)
        .then(function (cached) {
          if (cached) {
            return cached.arrayBuffer().then(register).catch(function () {
              /* 缓存坏了（截断/空 Blob）：清掉重新下载 */
              return fromNetwork(db);
            });
          }
          return fromNetwork(db);
        })
        .catch(function () {
          /* IndexedDB 读失败（隐私模式等）：退化为直接下载 */
          return fromNetwork(db);
        });
    })
    .catch(function () {
      /* 整个 IndexedDB 不可用：至少还试一次网络 */
      return fromNetwork(null);
    })
    .catch(function () {
      /* 最终失败：开闸放行，CSS 的回退栈接管 */
      stopWatchdog();
      openGate('fallback');
    });
})();
