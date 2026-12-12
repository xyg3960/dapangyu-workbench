// 大胖鱼工作台手机版 · 电脑端 API 客户端
// 通过「手机桥接服务」访问电脑上 127.0.0.1:4173 的真实接口。
// 提供两种对话模式：
//   simple  —— POST /api/model/chat            单轮真实模型回复，稳定快速
//   session —— POST /api/workbench/sessions/:id/chat  完整工作台会话，SSE 流式，
//              带上下文、工具、插件与权限确认
// 配置保存在 localStorage，与会话数据分开，清空本地数据不会丢连接设置。

(function () {
  'use strict';

  var CFG_KEY = 'dapangyu.bridge.v1';
  var DEFAULTS = { url: '', token: '', enabled: false, mode: 'simple' };

  var temporaryConfig = null;
  function getConfig() {
    if (temporaryConfig) return Object.assign({}, temporaryConfig);
    try {
      var saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
      return Object.assign({}, DEFAULTS, saved || {});
    } catch (e) { return Object.assign({}, DEFAULTS); }
  }

  function setConfig(patch) {
    var next = Object.assign({}, getConfig(), patch || {});
    try {
      var value = JSON.stringify(next);
      localStorage.setItem(CFG_KEY, value);
      temporaryConfig = localStorage.getItem(CFG_KEY) === value ? null : next;
    } catch (e) {
      temporaryConfig = next;
    }
    return next;
  }

  function base(cfg) {
    return String((cfg || getConfig()).url || '').trim().replace(/\/+$/, '');
  }

  function enabled() {
    var c = getConfig();
    return !!(c.enabled && c.url);
  }

  function headers(cfg) {
    cfg = cfg || getConfig();
    var h = { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' };
    if (cfg.token) h['X-Bridge-Token'] = cfg.token;
    return h;
  }

  // 自动发现：电脑端把最新公网地址发布在公开仓库，手机连不上时自动读取并更新
  var DISCOVER_API = 'https://api.github.com/repos/xyg3960/dapangyu-workbench/contents/bridge-url.json';
  var lastDiscover = 0;
  var cachedDiscover = '';
  function discover(force) {
    var now = Date.now();
    if (!force && cachedDiscover && now - lastDiscover < 30000) return Promise.resolve(cachedDiscover);
    lastDiscover = now;
    return fetch(DISCOVER_API + '?t=' + now, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(8000)
    }).then(function (r) { return r.json(); }).then(function (d) {
      var raw = String(d.content || '').replace(/\s/g, '');
      var txt = '';
      try { txt = decodeURIComponent(escape(atob(raw))); } catch (e) { try { txt = atob(raw); } catch (e2) {} }
      var obj = JSON.parse(txt);
      var url = String(obj.url || '').trim().replace(/\/+$/, '');
      if (url && url !== base()) setConfig({ url: url });
      cachedDiscover = url;
      return url;
    }).catch(function () { cachedDiscover = ''; return ''; });
  }

  function request(path, opts) {
    opts = opts || {};
    var url = base();
    if (!url) return Promise.reject(new Error('未填写桥接地址'));
    function doFetch(u) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, opts.timeout || 30000);
      return fetch(u + path, {
        method: opts.method || 'GET',
        headers: Object.assign(headers(), opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctrl.signal
      }).then(function (res) {
        clearTimeout(timer);
        return res.text().then(function (text) {
          var data = {};
          try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
          if (!res.ok) {
            var err = new Error(data.error || data.message || ('请求失败 ' + res.status));
            err.noRetry = true;
            throw err;
          }
          return data;
        });
      }, function (err) {
        clearTimeout(timer);
        if (err && err.name === 'AbortError') throw new Error('请求超时，电脑端可能未响应');
        throw new Error('连不上电脑端（' + (err && err.message ? err.message : '网络错误') + '）');
      });
    }
    return doFetch(url).catch(function (err) {
      if (opts.method && opts.method !== 'GET') throw err;
      if (err && err.noRetry) throw err;
      return discover().then(function (latest) {
        if (latest && latest !== url) return doFetch(latest);
        throw err;
      });
    });
  }

  // 桥接自检（无需令牌）
  function health() {
    var url = base();
    if (!url) return Promise.reject(new Error('未填写桥接地址'));
    function doHealth(u) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 8000);
      return fetch(u + '/bridge/health', { signal: ctrl.signal }).then(function (r) {
        clearTimeout(timer);
        return r.json();
      }, function (e) {
        clearTimeout(timer);
        if (e && e.name === 'AbortError') throw new Error('连接超时，请检查桥接地址');
        throw new Error('桥接地址无法访问（' + (e && e.message ? e.message : '网络错误') + '）');
      }).then(function (d) {
        if (!d.ok) throw new Error('桥接服务异常');
        if (!d.upstreamOk) throw new Error(d.detail || '电脑端「大胖鱼工作台」未启动');
        return d;
      });
    }
    return doHealth(url).catch(function (err) {
      return discover().then(function (latest) {
        if (latest && latest !== url) {
          setConfig({ url: latest });
          return doHealth(latest);
        }
        throw err;
      });
    });
  }

  function state() { return request('/api/state'); }
  function tasks() { return request('/api/tasks'); }
  function workbench() { return request('/api/workbench'); }
  function session(id) { return request('/api/workbench/sessions/' + encodeURIComponent(id)); }
  function createSession() { return request('/api/workbench/sessions', { method: 'POST', body: {} }); }
  function toggleTask(id, on) {
    return request('/api/tasks/' + encodeURIComponent(id), { method: 'PATCH', body: { enabled: !!on } });
  }
  function togglePlugin(id, on) {
    return request('/api/plugins/' + encodeURIComponent(id), { method: 'PATCH', body: { enabled: !!on } });
  }

  // 单轮模型对话：把最近几轮拼成上下文，弥补上游接口只收一条 message 的限制
  // 把附件拼进文本，供只接受单条 message 的 simple 模式使用
  function withAttachments(message, attachments) {
    if (!attachments || !attachments.length) return message;
    var parts = attachments.slice(0, 5).map(function (a) {
      var name = String(a.name || '附件').replace(/[\r\n]/g, ' ').slice(0, 150);
      var text = String(a.text || '').slice(0, 40000);
      return '【附件：' + name + '】\n' + text;
    });
    return parts.join('\n\n') + '\n\n' + message;
  }

  function chatSimple(message, history, attachments) {
    var prompt = withAttachments(message, attachments);
    if (history && history.length) {
      var lines = history.filter(function (m) {
        return !(m.role === 'assistant' && String(m.text).includes('当前是本地演示模式'));
      }).slice(-6).map(function (m) {
        return (m.role === 'user' ? '用户' : '助手') + '：' +
          String(m.text || m.content || '').slice(0, 600);
      });
      prompt = '以下是此前的对话记录（仅供上下文参考）：\n' + lines.join('\n') +
        '\n\n请回答现在这条消息：' + prompt;
    }
    var image = '';
    (attachments || []).slice(0, 5).forEach(function (a) {
      if (!image) {
        var v = a.vision || a.img;
        if (typeof v === 'string' && /^data:image\//.test(v) && v.length <= 8 * 1024 * 1024) image = v;
      }
    });
    var payload = { message: prompt };
    if (image) payload.image = image;
    return request('/api/model/chat', {
      method: 'POST', body: payload, timeout: 60000
    }).then(function (d) {
      if (!d.content) throw new Error('电脑端没有返回内容');
      return d.content;
    });
  }

  // 完整工作台会话：SSE 流式，ev.type 见 workbench.mjs
  function chatStream(sessionId, message, onEvent, attachments) {
    var url = base();
    if (!url) return Promise.reject(new Error('未填写桥接地址'));
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 5 * 60 * 1000);
    return fetch(url + '/api/workbench/sessions/' + encodeURIComponent(sessionId) + '/chat', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        message: message,
        attachments: (attachments || []).slice(0, 5).map(function (a) {
          var item = { name: String(a.name || '附件').slice(0, 150), text: String(a.text || '').slice(0, 40000) };
          // 图片 base64 发给电脑端视觉模型；优先用高质量图，没有则用缩略图
          var image = a.vision || a.img;
          if (typeof image === 'string' && /^data:image\//.test(image) && image.length <= 8 * 1024 * 1024) item.image = image;
          return item;
        })
      }),
      signal: ctrl.signal
    }).then(function (res) {
      if (!res.ok) {
        clearTimeout(timer);
        return res.text().then(function (t) {
          var d = {}; try { d = JSON.parse(t); } catch (e) { /* ignore */ }
          throw new Error(d.error || ('请求失败 ' + res.status));
        });
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      function pump() {
        return reader.read().then(function (chunk) {
          if (chunk.done) { clearTimeout(timer); onEvent({ type: 'done' }); return; }
          buffer += decoder.decode(chunk.value, { stream: true });
          var blocks = buffer.split('\n\n');
          buffer = blocks.pop();
          blocks.forEach(function (block) {
            block.split('\n').forEach(function (line) {
              if (line.indexOf('data:') !== 0) return;
              var raw = line.slice(5).trim();
              if (!raw) return;
              var ev; try { ev = JSON.parse(raw); } catch (e) { return; }
              onEvent(ev);
            });
          });
          return pump();
        });
      }
      return pump();
    }, function (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('请求超时或已取消');
      throw new Error('连不上电脑端（' + (err && err.message ? err.message : '网络错误') + '）');
    });
  }

  window.DPY = {
    getConfig: getConfig,
    setConfig: setConfig,
    temporary: function () { return !!temporaryConfig; },
    enabled: enabled,
    discover: discover,
    health: health,
    state: state,
    tasks: tasks,
    workbench: workbench,
    session: session,
    createSession: createSession,
    toggleTask: toggleTask,
    togglePlugin: togglePlugin,
    chatSimple: chatSimple,
    chatStream: chatStream
  };
})();
