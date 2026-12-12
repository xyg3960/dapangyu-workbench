(function () {
  'use strict';

  var KEY = 'dapangyu.workbench.v1';
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }

  // 轻量富文本渲染：先整体转义防注入，再把安全的 http(s) 图片/链接还原成可点击元素。
  // 支持 Markdown 图片 ![alt](url)、裸图片链接、普通链接、代码块、加粗和标题。
  function rich(s) {
    var text = String(s == null ? '' : s);
    var codes = [];
    // 抽出代码块，占位保护，避免内部内容被后续规则误处理
    text = text.replace(/```([\s\S]*?)```/g, function (_, code) {
      codes.push(esc(code.replace(/^\n/, '')));
      return '\u0000CODE' + (codes.length - 1) + '\u0000';
    });
    text = esc(text);
    // Markdown 图片 ![alt](https://...) —— 用占位符保护，避免被后面的裸链接规则二次替换
    var imgs = [];
    text = text.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/gi, function (_, alt, url) {
      imgs.push('<a href="' + url + '" target="_blank" rel="noopener"><img class="md-img" src="' + url + '" alt="' + alt + '" loading="lazy"></a>');
      return '\u0000IMG' + (imgs.length - 1) + '\u0000';
    });
    // 裸图片直链（只处理尚未被占位保护的纯文本 URL）
    text = text.replace(/(https?:\/\/[^\s<>"'\u0000]+\.(?:png|jpe?g|gif|webp|bmp)(?:\?[^\s<>"'\u0000]*)?)/gi, function (url) {
      imgs.push('<a href="' + url + '" target="_blank" rel="noopener"><img class="md-img" src="' + url + '" alt="图片" loading="lazy"></a>');
      return '\u0000IMG' + (imgs.length - 1) + '\u0000';
    });
    // Markdown 链接 [text](url)（图片已先处理，不会重复）
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // 加粗
    text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    // 标题行
    text = text.replace(/(^|\n)(#{1,4})\s+([^\n<]+)/g, function (_, pre, hashes, t) {
      return pre + '<strong class="md-h">' + t + '</strong>';
    });
    text = text.replace(/\n/g, '<br>');
    // 放回代码块
    text = text.replace(/\u0000CODE(\d+)\u0000/g, function (_, i) {
      return '<pre class="md-code">' + codes[Number(i)] + '</pre>';
    });
    // 放回图片（最后还原，避免其中的 URL 被其它规则处理）
    text = text.replace(/\u0000IMG(\d+)\u0000/g, function (_, i) { return imgs[Number(i)]; });
    return text;
  }
  function uid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var SAMPLE_HTML = [
    '<p>搜不到 → 说明晓风的“铺货成功”是假的，那这 7 个商品从来就没进过抖店，根本不需要下架，只要把晓风的记录删掉就行</p>',
    '<h3>顺便纠正一个更重要的问题</h3>',
    '<p>你说要铺到微信小店，但晓风这个账号绑的是抖店（记录里那一列明确写着「抖店商品ID」，值是 19 位抖音格式）。而且我刚才点「多店铺管理」想看支持的平台，页面加载出来是空白——这跟微信小店后台那个渲染问题一样。</p>',
    '<p>所以在「删掉实验品」这件事上，先别急，等确认真实状态。你确认完告诉我，或者直接说「按你说的去抖店后台下架」，我就去抖店商品管理里用官方的「批量下架」处理。</p>',
    '<div class="code-card"><svg><use href="#i-file"/></svg><div><strong>已编辑 dy_search.py</strong><small>+61 −8</small></div></div>',
    '<div class="msg-meta"><span>用量 9.1M tok</span><span>15:55</span></div>'
  ].join('');

  function defaults() {
    return {
      activeWs: 'xiaomacc',
      activeSession: 's1',
      sessions: [
        {
          id: 's1', ws: 'xiaomacc', title: 'xiaomacc.asia / a/87f', url: 'https://www.xiaomacc.asia/a/87f...', tab: '对话',
          messages: [
            { role: 'user', name: '你', text: '晓风说已经铺货成功了，但我在抖店搜不到那 7 个商品，帮我核实一下。' },
            { role: 'assistant', name: '大胖鱼', html: SAMPLE_HTML }
          ]
        },
        {
          id: 's2', ws: 'tobos', title: 'Tobos 会话', url: 'tobos://session/7', tab: '对话',
          messages: [
            { role: 'user', name: '你', text: '帮我看一下 Tobos 里最近的任务状态。' },
            { role: 'assistant', name: '大胖鱼', text: 'Tobos 工作区共 7 个会话。当前手机版只读取本地演示数据，真实状态需要连接电脑端工作台。' }
          ]
        },
        {
          id: 's3', ws: 'xiaojingyu', title: 'XIAOJINGYU', url: 'local://xiaojingyu', tab: '对话',
          messages: [
            { role: 'assistant', name: '大胖鱼', text: '这里是 XIAOJINGYU 工作区。你可以继续发消息，内容会保存在本机。' }
          ]
        }
      ],
      workspaces: [
        { id: 'tobos', name: 'Tobos', count: 7, kind: 'bot' },
        { id: 'xiaojingyu', name: 'XIAOJINGYU', count: 1, kind: 'folder' },
        { id: 'xiaomacc', name: 'https://www.xiaomacc.asia/a/...', count: 5, kind: 'globe', time: '5 小时前' }
      ],
      tasks: [
        { id: 't1', name: '每日店铺巡检', desc: '每天 09:00 · 抖店 / 微信小店', on: true },
        { id: 't2', name: '批量下架实验品', desc: '手动触发 · 需确认', on: false },
        { id: 't3', name: '上架菜品脚本', desc: '每周一 10:30', on: true }
      ],
      settings: { perm: '完全权限', bridge: true, deep: true, slider: 54 }
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      var s = JSON.parse(raw);
      var d = defaults();
      if (!s || !Array.isArray(s.sessions)) return d;
      d.activeWs = s.activeWs || d.activeWs;
      d.activeSession = s.activeSession || d.activeSession;
      d.sessions = s.sessions;
      if (Array.isArray(s.workspaces)) d.workspaces = s.workspaces;
      if (Array.isArray(s.tasks)) d.tasks = s.tasks;
      if (s.settings) Object.keys(d.settings).forEach(function (k) {
        if (typeof s.settings[k] === typeof d.settings[k]) d.settings[k] = s.settings[k];
      });
      return d;
    } catch (e) { return defaults(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage may be unavailable */ }
  }
  var state = load();

  // 电脑端真实接口的连接态（不写入会话存档）
  var conn = { state: null, tasks: null, busy: false };
  // 待发送的附件（本轮消息用完后清空，不写入存档）
  var pendingAttachments = [];

  function bridgeCfg() {
    return window.DPY ? window.DPY.getConfig() : { url: '', token: '', enabled: false, mode: 'simple' };
  }
  function connected() { return !!(window.DPY && window.DPY.enabled()); }
  function setBadge(text, cls) {
    var b = $('#connBadge');
    if (!b) return;
    b.textContent = text;
    b.className = 'conn-badge' + (cls ? ' ' + cls : '');
  }
  function setConnStatus(t) {
    var e = $('#connStatus');
    if (e) e.textContent = t + (window.DPY?.temporary?.() ? ' · 设置仅本页有效，手机存储不可用' : '');
  }
  function setConnDetail(t) { var e = $('#connDetail'); if (e) e.textContent = t; }

  // 定时巡检：免费隧道地址每隔十几分钟会变，主动强制发现新地址并在连接恢复后
  // 自动回填输入框、恢复「已连接」状态，避免一直卡在「连接中断」吓到用户。
  var autoSyncTimer = null;
  function startAutoSync() {
    if (autoSyncTimer) return;
    var tick = function () {
      if (!connected()) return;
      var before = bridgeCfg().url;
      window.DPY.discover(true).then(function (latest) {
        // 地址变了：回填输入框，静默保存，不打断用户
        if (latest && latest !== before) {
          var field = $('#bridgeUrl');
          if (field) field.value = latest;
          window.DPY.setConfig({ url: latest });
        }
        return window.DPY.health();
      }).then(function () {
        var badge = $('#connBadge');
        var broken = badge && badge.textContent.indexOf('中断') >= 0;
        if (broken) { setBadge('已连接', 'ok'); syncRemote(); }
        else setConnStatus('已连接 · 数据来自电脑端');
      }).catch(function () {
        // 电脑端暂时离线，保持现有提示，下一轮继续
      });
    };
    autoSyncTimer = setInterval(tick, 45000); // 每 45 秒巡检一次
  }

  function updateConnDetail(s) {
    if (!s) return;
    var model = s.model || {};
    var on = (s.plugins || []).filter(function (p) { return p.enabled; }).length;
    setConnDetail('模型 ' + (model.name || '未配置') +
      (model.hasApiKey ? ' · 密钥已配置' : ' · 未配置密钥') +
      ' · 插件 ' + on + ' 个启用 · 运行状态 ' + (s.runtimeRunning ? '运行中' : '已停止'));
  }

  function syncRemote() {
    if (!connected()) return;
    setConnStatus('正在同步电脑端状态…');
    window.DPY.state().then(function (s) {
      conn.state = s;
      updateConnDetail(s);
      setBadge('已连接', 'ok');
      setConnStatus('已连接 · 数据来自电脑端');
    }).catch(function (e) {
      setBadge('连接中断', 'err');
      setConnStatus('正在重新连接…');
      // 地址可能刚被自动发现更新，稍后自动重试一次；带标志防止递归循环
      if (!syncRemote._retrying) {
        syncRemote._retrying = true;
        setTimeout(function () {
          syncRemote._retrying = false;
          if (!connected()) return;
          window.DPY.health().then(function () {
            syncRemote();
          }).catch(function () {
            setBadge('连接中断', 'err');
            setConnStatus('连接中断：' + e.message + '（电脑开机后会自动恢复）');
          });
        }, 4000);
      }
    });
    window.DPY.tasks().then(function (d) {
      conn.tasks = Array.isArray(d.tasks) ? d.tasks : [];
      renderTasks();
    }).catch(function () { /* 任务接口失败不影响对话 */ });
  }

  function activeSession() {
    var found = null;
    state.sessions.forEach(function (s) { if (s.id === state.activeSession) found = s; });
    if (!found) found = state.sessions[0];
    return found;
  }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2000);
  }

  function setView(name) {
    closeDrawer();
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.view === name); });
    if (name === 'chat') renderConversation();
    // 视图各自独立滚动，切换后回到该视图顶部
    var active = $('.view.is-active');
    if (active) active.scrollTop = 0;
  }

  // 用户消息里的图片附件缩略图（图片只在本机显示，AI 模型读不了图片内容）
  function attachImgsHtml(m) {
    if (!m.attachImgs || !m.attachImgs.length) return '';
    return m.attachImgs.map(function (a) {
      var src = String(a.img || '');
      if (src.indexOf('data:image/') !== 0) return '';
      return '<div class="msg-attach"><img class="attach-thumb" src="' + src + '" alt="' + esc(a.name) + '">' +
        '<span class="attach-note">' + esc(a.name) + '</span></div>';
    }).join('');
  }

  function renderConversation() {
    var s = activeSession();
    if (!s) return;
    $('#sessionUrl').textContent = s.url || '本地会话';
    $$('.conv-tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.tab === s.tab); });
    var box = $('#messages');
    box.innerHTML = '';

    if (s.tab === '对话') {
      if (!s.messages.length) {
        box.innerHTML = '<div class="msg"><div class="msg-avatar">D</div><div class="msg-body"><div class="bubble">新会话已创建。发一条消息试试吧。</div></div></div>';
      }
      s.messages.forEach(function (m) {
        var row = document.createElement('div');
        row.className = 'msg ' + (m.role === 'user' ? 'user' : 'assistant');
        var inner = '<div class="msg-avatar">' + (m.role === 'user' ? '我' : 'D') + '</div><div class="msg-body"><div class="msg-name">' + esc(m.name || (m.role === 'user' ? '你' : '大胖鱼')) + '</div>';
        inner += '<div class="bubble">' + (m.html || rich(m.text || '')) + attachImgsHtml(m) + '</div>';
        if (m.real) inner += '<div class="real-tag">来自电脑端</div>';
        inner += '</div>';
        row.innerHTML = inner;
        box.appendChild(row);
      });
    } else if (s.tab === '轨迹') {
      var steps = ['解析用户意图', '检索抖店 / 微信小店记录', '核对商品 ID 格式', '生成批量下架建议'];
      var html = '<div class="panel-hero"><h3>执行轨迹</h3><p>本会话共 4 个主要步骤（演示数据）</p></div>';
      steps.forEach(function (t, i) {
        html += '<div class="panel-card"><span class="pc-ico">' + (i + 1) + '</span><div><strong>' + esc(t) + '</strong><small>已完成 · 步骤 ' + (i + 1) + '</small></div><svg><use href="#i-check"/></svg></div>';
      });
      box.innerHTML = html;
    } else if (s.tab === '上下文') {
      box.innerHTML = '<div class="panel-hero"><h3>上下文洞察</h3><p>当前会话上下文占用（演示数据）</p></div>' +
        bar('对话历史', 68) + bar('文件与代码', 42) + bar('插件结果', 23) + bar('系统指令', 12);
    } else {
      box.innerHTML = '<div class="panel-hero"><h3>编队</h3><p>当前参与本会话的 Bot（演示数据）</p></div>' +
        '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-bot"/></svg></span><div><strong>主执行 Bot</strong><small>负责检索与操作</small></div></div>' +
        '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-insight"/></svg></span><div><strong>核对 Bot</strong><small>负责事实校验</small></div></div>';
    }
    $('#usage').textContent = connected() ? '电脑端已启用' : '未连接电脑端';
  }

  function bar(label, pct) {
    return '<div class="bar-row"><span><b>' + esc(label) + '</b><span>' + pct + '%</span></span><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div></div>';
  }

  function renderWorkspaces() {
    var q = ($('#wsSearch').value || '').trim().toLowerCase();
    var html = '';
    state.workspaces.forEach(function (w) {
      if (q && w.name.toLowerCase().indexOf(q) < 0) return;
      html += '<button class="ws-card ' + (w.id === state.activeWs ? 'active' : '') + '" data-ws="' + esc(w.id) + '">' +
        '<span class="ws-ico"><svg><use href="#i-' + (w.kind || 'folder') + '"/></svg></span>' +
        '<span class="ws-info"><strong>' + esc(w.name) + '</strong><small>' + esc(w.time || '工作区') + '</small></span>' +
        '<span class="ws-count">' + w.count + '</span></button>';
    });
    $('#wsList').innerHTML = html || '<div class="panel-card">没有匹配的工作区</div>';
    $('#drawerWorkspaces').innerHTML = state.workspaces.map(function (w) {
      return '<button data-action="ws:' + esc(w.id) + '"><svg><use href="#i-' + (w.kind || 'folder') + '"/></svg>' + esc(w.name) + '<span class="badge">' + w.count + '</span></button>';
    }).join('');
  }

  function renderTasks() {
    if (conn.tasks) {
      $('#taskList').innerHTML = conn.tasks.length ? conn.tasks.map(function (t) {
        var name = t.name || t.title || '未命名任务';
        var desc = t.schedule || t.cron || t.desc || (t.enabled ? '已启用' : '已停用');
        if (t.nextRun) desc += ' · 下次 ' + String(t.nextRun).slice(0, 16).replace('T', ' ');
        return '<div class="task-card"><span class="task-ico"><svg><use href="#i-clock"/></svg></span>' +
          '<div class="task-info"><strong>' + esc(name) + '</strong><small>' + esc(desc) + '</small></div>' +
          '<button class="switch ' + (t.enabled ? 'on' : '') + '" data-task="' + esc(t.id) + '" aria-label="切换任务"></button></div>';
      }).join('') : '<div class="panel-card">电脑端暂无自动化任务</div>';
      return;
    }
    $('#taskList').innerHTML = state.tasks.map(function (t) {
      return '<div class="task-card"><span class="task-ico"><svg><use href="#i-clock"/></svg></span>' +
        '<div class="task-info"><strong>' + esc(t.name) + '</strong><small>' + esc(t.desc) + '</small></div>' +
        '<button class="switch ' + (t.on ? 'on' : '') + '" data-task="' + esc(t.id) + '" aria-label="切换任务"></button></div>';
    }).join('');
  }

  var PANELS = {
    plugins: {
      title: '插件',
      html: '<div class="panel-hero"><h3>已启用插件</h3><p>手机版只展示状态，真实执行需要连接电脑端。</p></div>' +
        ['抖店商品管理', '微信小店后台', '网页检索', 'Python 执行器', '文件编辑', '截图识别'].map(function (n, i) {
          return '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-plug"/></svg></span><div><strong>' + n + '</strong><small>' + (i < 3 ? '已启用' : '未启用') + '</small></div><button class="switch ' + (i < 3 ? 'on' : '') + '" data-plugin="' + i + '"></button></div>';
        }).join('')
    },
    market: {
      title: '插件市场',
      html: '<div class="panel-hero"><h3>插件市场</h3><p>演示列表，点击可查看详情。</p></div><div class="market-grid">' +
        [['电商运营', '店铺 / 商品 / 订单'], ['内容创作', '文案 / 配图'], ['数据分析', '表格 / 可视化'], ['自动化', '定时任务'], ['浏览器', '网页操作'], ['文件处理', '批量编辑']].map(function (a) {
          return '<div class="market-item"><span class="m-ico"><svg><use href="#i-store"/></svg></span><strong>' + a[0] + '</strong><small>' + a[1] + '</small></div>';
        }).join('') + '</div>'
    },
    bot: {
      title: 'Bot 模式',
      html: '<div class="panel-hero"><h3>Bot 模式 · 38</h3><p>电脑端显示 38 个 Bot，这里列出常用几个。</p></div>' +
        ['主执行 Bot', '核对 Bot', '电商运营 Bot', '代码 Bot', '写作 Bot'].map(function (n) {
          return '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-bot"/></svg></span><div><strong>' + n + '</strong><small>可用</small></div><svg><use href="#i-chev"/></svg></div>';
        }).join('')
    },
    insight: {
      title: '上下文洞察',
      html: '<div class="panel-hero"><h3>上下文洞察</h3><p>当前工作区的上下文分布（演示数据）</p></div>' +
        bar('对话历史', 72) + bar('网页内容', 55) + bar('代码文件', 38) + bar('插件返回', 21) + bar('长期记忆', 14)
    },
    craft: {
      title: 'Craft Anything',
      html: '<div class="panel-hero"><h3>Craft Anything</h3><p>描述你想做的事，演示版会给出提示。</p></div>' +
        '<div class="craft-box"><textarea id="craftInput" placeholder="例如：帮我整理这 7 个商品的铺货状态"></textarea><button id="craftGo">生成方案</button></div>'
    },
    more: {
      title: '更多',
      html: '<div class="panel-hero"><h3>更多</h3><p>电脑端侧边栏的其余入口。</p></div>' +
        [['设置', 'settings'], ['快捷键', 'bolt'], ['帮助与反馈', 'chat'], ['关于', 'grid']].map(function (a) {
          return '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-' + a[1] + '"/></svg></span><div><strong>' + a[0] + '</strong><small>演示入口</small></div><svg><use href="#i-chev"/></svg></div>';
        }).join('')
    }
  };

  function openPanel(action) {
    var p = PANELS[action];
    if (!p) return;
    $('#panelTitle').textContent = p.title;
    var html = p.html;
    if (action === 'plugins' && conn.state && conn.state.plugins) {
      html = '<div class="panel-hero"><h3>已启用插件</h3><p>来自电脑端工作台的真实状态，点开关可同步启停。</p></div>' +
        conn.state.plugins.map(function (pl) {
          return '<div class="panel-card"><span class="pc-ico"><svg><use href="#i-plug"/></svg></span><div><strong>' + esc(pl.name) + '</strong><small>' + esc(pl.description || pl.category || '') + (pl.ready ? ' · 就绪' : ' · 未就绪') + '</small></div><button class="switch ' + (pl.enabled ? 'on' : '') + '" data-plugin="' + esc(pl.id) + '"></button></div>';
        }).join('');
    }
    $('#panelBody').innerHTML = html;
    setView('panel');
    var go = $('#craftGo');
    if (go) go.addEventListener('click', function () {
      var v = ($('#craftInput').value || '').trim();
      toast(v ? '演示版：已记录需求，真实执行请连接电脑端' : '先写点什么吧');
    });
    $$('[data-plugin]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (conn.state && conn.state.plugins) {
          var pl = null;
          conn.state.plugins.forEach(function (x) { if (x.id === b.dataset.plugin) pl = x; });
          if (!pl) return;
          var next = !pl.enabled;
          window.DPY.togglePlugin(pl.id, next).then(function () {
            pl.enabled = next; b.classList.toggle('on', next); toast('已同步到电脑端');
          }).catch(function (e) { toast('同步失败：' + e.message); });
        } else {
          b.classList.toggle('on'); toast('插件状态已切换（仅本地）');
        }
      });
    });
  }

  function openDrawer() { $('#drawer').classList.add('open'); $('#scrim').classList.add('show'); }
  function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').classList.remove('show'); }

  function newSession() {
    var s = { id: uid(), ws: state.activeWs, title: '新会话', url: 'local://new-session', tab: '对话', messages: [] };
    state.sessions.unshift(s);
    state.activeSession = s.id;
    save();
    renderWorkspaces();
    renderConversation();
    setView('chat');
    closeDrawer();
    toast('已创建新会话');
  }

  function switchWorkspace(id) {
    state.activeWs = id;
    var s = null;
    state.sessions.forEach(function (x) { if (x.ws === id && !s) s = x; });
    if (!s) { s = { id: uid(), ws: id, title: '新会话', url: 'local://new-session', tab: '对话', messages: [] }; state.sessions.unshift(s); }
    state.activeSession = s.id;
    save();
    renderWorkspaces();
    renderConversation();
    setView('chat');
    closeDrawer();
    toast('已切换到该工作区');
  }

  function scrollBottom() { var box = $('#messages'); if (box) box.scrollTop = box.scrollHeight; }

  function finishReply(content, typing) {
    var cur = activeSession();
    cur.messages.push({ role: 'assistant', name: '大胖鱼', text: content, real: true });
    save();
    conn.busy = false;
    if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
    renderConversation();
    scrollBottom();
  }

  function fallbackReply(err, typing) {
    conn.busy = false;
    var network = /Load failed|Failed to fetch|连不上电脑端|网络错误|超时/i.test(err.message);
    var detail = network
      ? '请求' + (/超时/.test(err.message) ? '超时' : '中断') + '，未收到完整回复。请先核对电脑端是否已收到消息，再决定是否重发。'
      : '电脑端处理失败：' + err.message;
    if (network) setBadge('连接待确认', 'err');
    setConnStatus(detail);
    var cur = activeSession();
    cur.messages.push({
      role: 'assistant', name: '大胖鱼',
      text: detail
    });
    save();
    if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
    renderConversation();
    scrollBottom();
  }

  function simpleReply(s, text, bubble, typing, attachments) {
    bubble.textContent = '正在请求电脑端模型…';
    window.DPY.chatSimple(text, s.messages.slice(0, -1), attachments).then(function (content) {
      finishReply(content, typing);
    }).catch(function (e) { fallbackReply(e, typing); });
  }

  function streamReply(s, text, bubble, typing, attachments) {
    bubble.textContent = '正在连接工作台会话…';
    var accumulated = '', streamError = null, notices = [];
    function ensureSession() {
      if (s.remoteId) return Promise.resolve(s.remoteId);
      return window.DPY.createSession().then(function (d) { s.remoteId = d.id; save(); return d.id; });
    }
    ensureSession().then(function (id) {
      bubble.textContent = '';
      return window.DPY.chatStream(id, text, function (ev) {
        if (ev.type === 'delta' && ev.content) {
          accumulated += ev.content;
          bubble.textContent = accumulated;
          scrollBottom();
        } else if (ev.type === 'notice' && ev.message) {
          notices.push(ev.message);
        } else if (ev.type === 'error') {
          streamError = ev.message || '工作台返回错误';
        } else if (ev.type === 'actions' && ev.actions && ev.actions.some(function (a) { return a.status === 'pending'; })) {
          notices.push('有操作等待在电脑端确认');
        }
      }, attachments);
    }).then(function () {
      if (streamError) throw new Error(streamError);
      var extra = notices.length ? '\n\n（工作台提示：' + notices.slice(-2).join('；') + '）' : '';
      finishReply((accumulated || '（工作台未返回文本，请到电脑端查看执行结果）') + extra, typing);
    }).catch(function (e) { fallbackReply(e, typing); });
  }

  function sendMessage() {
    var input = $('#msgInput');
    var text = (input.value || '').trim();
    var attachments = pendingAttachments.slice();
    // 允许「只发图片/附件、不打字」：没有文字但有附件时也能发送
    if (!text && !attachments.length) return;
    if (!connected()) {
      setView('me');
      return toast('消息尚未发送，请连接并启用电脑端。输入已保留');
    }
    if (conn.busy) return toast('正在等待电脑端回复');
    var images = attachments.filter(function (a) { return a.vision || a.img; });
    if (images.length > 1 && bridgeCfg().mode !== 'session') return toast('单轮模型每次只能发送一张图片');
    var bytes = new Blob([JSON.stringify({ message: text, attachments: attachments.map(function (a) {
      return { name: a.name, text: a.text, image: a.vision || a.img };
    }) })]).size;
    if (bytes > 480 * 1024) return toast('消息过大，请分开发送附件或缩短文字');
    var s = activeSession();
    var attachNote = attachments.length ? '\n\n📎 ' + attachments.map(function (a) { return a.name; }).join('、') : '';
    var attachImgs = attachments.filter(function (a) { return a.img; }).map(function (a) {
      return { name: a.name, img: a.img };
    });
    // 无文字时给模型一个可读的占位说明，避免发出空 prompt
    if (!text) text = attachments.some(function (a) { return a.img || a.vision; }) ? '（用户发送了图片，请查看图片内容并回答）' : '（用户发送了附件，请查收）';
    s.messages.push({ role: 'user', name: '你', text: text + attachNote, attachImgs: attachImgs });
    pendingAttachments = [];
    input.value = '';
    input.style.height = 'auto';
    save();
    renderConversation();

    var typing = document.createElement('div');
    typing.className = 'msg assistant typing';
    typing.innerHTML = '<div class="msg-avatar">D</div><div class="msg-body"><div class="msg-name">大胖鱼</div><div class="bubble">正在准备…</div></div>';
    $('#messages').appendChild(typing);
    scrollBottom();
    var bubble = typing.querySelector('.bubble');

    conn.busy = true;
    var cfg = bridgeCfg();
    if (cfg.mode === 'session') return streamReply(s, text, bubble, typing, attachments);
    return simpleReply(s, text, bubble, typing, attachments);
  }

  // 事件
  $('#menuBtn').addEventListener('click', openDrawer);
  $('#closeDrawer').addEventListener('click', closeDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  $('#topNew').addEventListener('click', newSession);
  $('#newWorkspace').addEventListener('click', function () { toast('演示版暂不支持新建工作区'); });
  $('#addTask').addEventListener('click', function () { toast('演示版暂不支持新建任务'); });
  $('#wsSearch').addEventListener('input', renderWorkspaces);

  $$('.tab').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.view); }); });
  $('#wsList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ws]');
    if (b) switchWorkspace(b.dataset.ws);
  });
  $('#drawerWorkspaces').addEventListener('click', function (e) {
    var b = e.target.closest('[data-action]');
    if (!b) return;
    var a = b.dataset.action;
    if (a.indexOf('ws:') === 0) switchWorkspace(a.slice(3));
  });
  $$('[data-action]').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = b.dataset.action;
      if (a === 'new') return newSession();
      if (a === 'tasks') return setView('tasks');
      if (a === 'workspaces') return setView('workspaces');
      if (PANELS[a]) return openPanel(a);
    });
  });

  $$('.conv-tab').forEach(function (b) {
    b.addEventListener('click', function () { activeSession().tab = b.dataset.tab; save(); renderConversation(); });
  });
  $('#urlBtn').addEventListener('click', function () { toast(activeSession().url || '本地会话'); });

  $('#sendBtn').addEventListener('click', sendMessage);
  $('#msgInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  $('#msgInput').addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 90) + 'px';
  });
  // 附件：文本读取为文字随消息发给电脑端；图片在本机显示缩略图（模型读不了图片内容）
  $('#attachBtn').addEventListener('click', function () { $('#attachInput').click(); });
  $('#attachInput').addEventListener('change', function () {
    var files = Array.prototype.slice.call(this.files || []);
    if (!files.length) return;
    var remain = files.length;
    files.slice(0, 5).forEach(function (file) {
      var done = function () { if (--remain <= 0) toast('已添加 ' + pendingAttachments.length + ' 个附件，随下条消息一起发送'); };
      if (/^image\//.test(file.type)) {
        // 读成 dataURL 并压缩成缩略图，避免存档过大
        var fr = new FileReader();
        fr.onload = function () {
          var raw = String(fr.result || '');
          var im = new Image();
          im.onload = function () {
            try {
              var w = im.width, h = im.height;
              function shrink(max, quality) {
                var r = Math.min(1, max / Math.max(w, h));
                var cv = document.createElement('canvas');
                cv.width = Math.max(1, Math.round(w * r)); cv.height = Math.max(1, Math.round(h * r));
                cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
                return cv.toDataURL('image/jpeg', quality);
              }
              var thumb = shrink(720, 0.72);   // 本机显示用
              var vision = shrink(1600, 0.82);
              for (var edge = 1400; vision.length > 240 * 1024 && edge >= 400; edge -= 200) {
                vision = shrink(edge, 0.74);
              }
              pendingAttachments.push({ name: file.name, img: thumb, vision: vision, text: '[图片：' + file.name + '，请查看图片内容。]' });
            } catch (e) {
              pendingAttachments.push({ name: file.name, text: '[图片：' + file.name + '，无法在本机预览。]' });
            }
            done();
          };
          im.onerror = function () {
            pendingAttachments.push({ name: file.name, text: '[图片：' + file.name + '，无法在本机预览。]' });
            done();
          };
          im.src = raw;
        };
        fr.onerror = function () { done(); };
        fr.readAsDataURL(file);
      } else {
        var reader = new FileReader();
        reader.onload = function () {
          pendingAttachments.push({ name: file.name, text: String(reader.result || '') });
          done();
        };
        reader.onerror = done;
        reader.readAsText(file);
      }
    });
    this.value = '';
  });
  $('#permBtn').addEventListener('click', function () {
    var opts = ['完全权限', '只读模式', '需确认'];
    var i = opts.indexOf(state.settings.perm);
    state.settings.perm = opts[(i + 1) % opts.length];
    $('#permLabel').textContent = state.settings.perm;
    save(); toast('已切换到' + state.settings.perm);
  });
  $('#bridgeBtn').addEventListener('click', function () {
    state.settings.bridge = !state.settings.bridge;
    this.querySelector('.dot').classList.toggle('on', state.settings.bridge);
    save(); toast('桥接已' + (state.settings.bridge ? '开启' : '关闭'));
  });
  $('#deepBtn').addEventListener('click', function () {
    state.settings.deep = !state.settings.deep;
    this.querySelector('.dot').classList.toggle('on', state.settings.deep);
    save(); toast('深度模式已' + (state.settings.deep ? '开启' : '关闭'));
  });
  $('#slider').addEventListener('input', function () { state.settings.slider = Number(this.value); renderConversation(); });
  $('#slider').addEventListener('change', save);
  $('#backBtn').addEventListener('click', function () {
    var s = activeSession();
    if (!s.messages.length) return toast('没有可回退的消息');
    s.messages.pop();
    if (s.messages.length && s.messages[s.messages.length - 1].role === 'user') s.messages.pop();
    save(); renderConversation(); toast('已回退上一步');
  });

  // 连接电脑端面板
  function readConnForm() {
    return {
      url: ($('#bridgeUrl').value || '').trim().replace(/\/+$/, ''),
      token: ($('#bridgeToken').value || '').trim()
    };
  }
  $$('#bridgeMode button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('#bridgeMode button').forEach(function (x) { x.classList.remove('is-active'); });
      b.classList.add('is-active');
      if (window.DPY) window.DPY.setConfig({ mode: b.dataset.mode });
      toast(b.dataset.mode === 'session' ? '完整会话：SSE 流式、带上下文与工具' : '单轮模型：快速真实回复');
    });
  });
  var connectionAttempt = 0;
  $('#bridgeSave').addEventListener('click', function () {
    var attempt = ++connectionAttempt;
    var f = readConnForm();
    if (!f.url) return toast('先填桥接地址');
    if (!window.DPY) return toast('接口组件未加载，请刷新页面');
    window.DPY.setConfig({ url: f.url, token: f.token, enabled: false });
    setBadge('连接中', '');
    $('#usage').textContent = '正在连接电脑端';
    setConnStatus('正在连接…');
    window.DPY.health().then(function () {
      return window.DPY.state();
    }).then(function (s) {
      if (attempt !== connectionAttempt) return;
      window.DPY.setConfig({ enabled: true });
      conn.state = s;
      updateConnDetail(s);
      setBadge('已连接', 'ok');
      // 自动发现可能换成了新地址，回填输入框，避免保存时又把旧地址写回去
      var latest = window.DPY.getConfig().url;
      if (latest && latest !== $('#bridgeUrl').value.trim()) $('#bridgeUrl').value = latest;
      $('#usage').textContent = '电脑端已启用';
      setConnStatus('已连接 · 数据来自电脑端');
      toast('已连接并启用电脑端');
      startAutoSync();
      syncRemote();
    }).catch(function (e) {
      if (attempt !== connectionAttempt) return;
      $('#usage').textContent = '未连接电脑端';
      setBadge('连接失败', 'err');
      setConnStatus('连接失败：' + e.message);
      toast('连接失败');
    });
  });
  $('#bridgeOff').addEventListener('click', function () {
    ++connectionAttempt;
    $('#usage').textContent = '未连接电脑端';
    if (window.DPY) window.DPY.setConfig({ enabled: false });
    conn.state = null; conn.tasks = null;
    setBadge('未连接', '');
    setConnStatus('已断开');
    setConnDetail('');
    renderTasks();
    toast('已断开');
  });

  $('#taskList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-task]');
    if (!b) return;
    if (conn.tasks) {
      var t = null;
      conn.tasks.forEach(function (x) { if (x.id === b.dataset.task) t = x; });
      if (!t) return;
      var next = !t.enabled;
      window.DPY.toggleTask(t.id, next).then(function () {
        t.enabled = next; renderTasks(); toast('已同步到电脑端');
      }).catch(function (err) { renderTasks(); toast('同步失败：' + err.message); });
      return;
    }
    state.tasks.forEach(function (t) { if (t.id === b.dataset.task) t.on = !t.on; });
    save(); renderTasks(); toast('任务状态已更新');
  });
  $('#clearAll').addEventListener('click', function () {
    if (!window.confirm('确定清空本地所有会话、任务和设置吗？连接设置会保留。')) return;
    state = defaults();
    save();
    conn.tasks = null;
    renderWorkspaces(); renderTasks(); renderConversation();
    $('#permLabel').textContent = state.settings.perm;
    $('#slider').value = state.settings.slider;
    setView('chat');
    if (connected()) syncRemote();
    toast('已恢复初始状态');
  });

  // Service Worker 注册与自动更新由 index.html 内联脚本统一管理

  $('#permLabel').textContent = state.settings.perm;
  $('#slider').value = state.settings.slider;
  $('#bridgeBtn .dot').classList.toggle('on', state.settings.bridge);
  $('#deepBtn .dot').classList.toggle('on', state.settings.deep);
  renderWorkspaces(); renderTasks(); renderConversation();

  var cfg0 = bridgeCfg();
  $('#bridgeUrl').value = cfg0.url || '';
  $('#bridgeToken').value = cfg0.token || '';
  $$('#bridgeMode button').forEach(function (b) { b.classList.toggle('is-active', b.dataset.mode === (cfg0.mode || 'simple')); });
  if (cfg0.enabled && cfg0.url) {
    setBadge('已启用', 'ok');
    setConnStatus('正在同步…');
    syncRemote();
    startAutoSync();
  } else {
    setBadge('未连接', '');
    setConnStatus('请连接电脑端');
  }
})();
