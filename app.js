(function () {
  'use strict';

  var KEY = 'dapangyu.workbench.v1';
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }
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
    window.scrollTo(0, 0);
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
        inner += '<div class="bubble">' + (m.html || nl(m.text || '')) + '</div></div>';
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
    $('#usage').textContent = '86 轮 690 步 · 276 tok/s　·　278M tok · 缓存命中 99%　·　' + state.settings.slider + '%';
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
    $('#panelBody').innerHTML = p.html;
    setView('panel');
    var go = $('#craftGo');
    if (go) go.addEventListener('click', function () {
      var v = ($('#craftInput').value || '').trim();
      toast(v ? '演示版：已记录需求，真实执行请连接电脑端' : '先写点什么吧');
    });
    $$('[data-plugin]').forEach(function (b) {
      b.addEventListener('click', function () { b.classList.toggle('on'); toast('插件状态已切换（仅本地）'); });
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

  function sendMessage() {
    var input = $('#msgInput');
    var text = (input.value || '').trim();
    if (!text) return;
    var s = activeSession();
    s.messages.push({ role: 'user', name: '你', text: text });
    input.value = '';
    input.style.height = 'auto';
    save();
    renderConversation();

    var typing = document.createElement('div');
    typing.className = 'msg assistant typing';
    typing.innerHTML = '<div class="msg-avatar">D</div><div class="msg-body"><div class="msg-name">大胖鱼</div><div class="bubble">正在思考…</div></div>';
    $('#messages').appendChild(typing);
    $('#messages').scrollTop = $('#messages').scrollHeight;

    setTimeout(function () {
      var cur = activeSession();
      cur.messages.push({
        role: 'assistant', name: '大胖鱼',
        text: '已收到。当前是手机版演示外壳，消息只保存在这台设备里。\n\n真实执行（插件、文件、模型调用）需要连接电脑端工作台的 API；连接配置可以在电脑端查看，截图里没有这些信息。'
      });
      save();
      renderConversation();
      $('#messages').scrollTop = $('#messages').scrollHeight;
    }, 900);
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
  $$('#wsList').forEach(function () {});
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
  $('#attachBtn').addEventListener('click', function () { toast('演示版暂不支持上传附件'); });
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

  $('#taskList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-task]');
    if (!b) return;
    state.tasks.forEach(function (t) { if (t.id === b.dataset.task) t.on = !t.on; });
    save(); renderTasks(); toast('任务状态已更新');
  });
  $('#clearAll').addEventListener('click', function () {
    if (!window.confirm('确定清空本地所有会话、任务和设置吗？')) return;
    state = defaults();
    save();
    renderWorkspaces(); renderTasks(); renderConversation();
    $('#permLabel').textContent = state.settings.perm;
    $('#slider').value = state.settings.slider;
    setView('chat');
    toast('已恢复初始状态');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  $('#permLabel').textContent = state.settings.perm;
  $('#slider').value = state.settings.slider;
  $('#bridgeBtn .dot').classList.toggle('on', state.settings.bridge);
  $('#deepBtn .dot').classList.toggle('on', state.settings.deep);
  renderWorkspaces(); renderTasks(); renderConversation();
})();
