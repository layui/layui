/**
 * 可视化测试页面统一壳：集中维护类别元数据，生成公共骨架并按序加载运行脚本
 */
(function () {
  'use strict';

  var BASE_DEPS = ['jquery', 'layer', 'util', 'nav', 'dropdown'];
  var BASE_TITLE = 'Layui 2.x 可视化测试用例';
  var RUNNER_GLOBALS = {
    regression: '__layuiRegressionRunner',
    security: '__layuiSecurityRunner'
  };

  // 新增测试类别时仅需在此登记一项：顶部菜单与页面骨架自动生效
  var TYPES = [
    {
      id: 'regression',
      navTitle: '功能回归测试',
      title: '功能回归测试',
      desc: '覆盖非注入类功能缺陷修复的行为回归。',
      deps: ['lay', 'table', 'form', 'element']
    },
    {
      id: 'security',
      navTitle: 'XSS 安全测试',
      title: 'XSS 安全测试',
      desc: '覆盖典型 DOM 注入面：文本节点、HTML 属性、URL scheme 与 i18n 编码链路等。',
      deps: ['table', 'transfer', 'tree', 'progress', 'form', 'upload', 'i18n']
    }
  ];

  window.layuiVisualShell = {
    types: TYPES,
    depsFor: function (kind) {
      var list = BASE_DEPS.slice();
      for (var i = 0; i < TYPES.length; i++) {
        if (TYPES[i].id === kind) {
          var extra = TYPES[i].deps || [];
          for (var j = 0; j < extra.length; j++) {
            if (list.indexOf(extra[j]) === -1) list.push(extra[j]);
          }
          break;
        }
      }
      return list;
    },
    runnerGlobalName: function (kind) {
      return RUNNER_GLOBALS[kind] || null;
    }
  };

  var currentScriptSrc = document.currentScript && document.currentScript.src;
  var kind = document.body.getAttribute('data-vt-kind') || '';
  var meta = null;
  for (var i = 0; i < TYPES.length; i++) {
    if (TYPES[i].id === kind) meta = TYPES[i];
  }
  if (!meta) {
    window.console.error(
      '[visual-test] 未在 shell.js 类别表中登记的测试类型：' + kind
    );
    return;
  }

  function buildShellDom() {
    var doc = document;
    var wrap = doc.createElement('div');
    var navItemsHtml = TYPES.map(function (t) {
      return (
        '<li class="layui-nav-item' +
        (t.id === kind ? ' layui-this' : '') +
        '" data-vt-type="' +
        t.id +
        '"><a href="../' +
        t.id +
        '/"></a></li>'
      );
    }).join('');

    wrap.innerHTML =
      '<header class="vt-header">' +
      '<div class="vt-header-inner">' +
      '<a class="vt-brand" href="../regression/">' +
      BASE_TITLE +
      '</a>' +
      '<ul class="layui-nav layui-bg-gray vt-header-nav" lay-filter="vt-header-nav">' +
      navItemsHtml +
      '</ul>' +
      '</div>' +
      '</header>' +
      '<aside class="sec-side" aria-label="测试导航与操作">' +
      '<div class="sec-side-menu">' +
      '<div class="sec-side-caption">所属模块</div>' +
      '<ul class="layui-menu" id="sec-nav" lay-filter="sec-nav" aria-label="模块导航"></ul>' +
      '</div>' +
      '<div class="sec-side-foot">' +
      '<button id="sec-run-all" type="button" class="layui-btn layui-btn-fluid" disabled><i class="layui-icon layui-icon-play"></i> 运行测试 (<span id="sec-auto-count">0</span>)</button>' +
      '<button id="vt-fail-jump" type="button" class="layui-btn layui-btn-warm layui-btn-fluid" disabled><i class="layui-icon layui-icon-close-fill"></i> 失败定位 (<span id="vt-fail-count">0</span>)</button>' +
      '<button id="sec-pending-jump" type="button" class="layui-btn layui-btn-primary layui-btn-fluid" aria-controls="sec-pending-panel" aria-expanded="false">待运行/手工 (<span id="vt-todo-btn-count">0</span>)</button>' +
      '<div class="vt-foot-pair">' +
      '<button id="vt-run-fails" type="button" class="layui-btn layui-btn-primary layui-btn-sm" disabled>重跑失败</button>' +
      '<button id="sec-reset" type="button" class="layui-btn layui-btn-primary layui-btn-sm" disabled>重置</button>' +
      '</div>' +
      '</div>' +
      '</aside>' +
      '<main class="sec-main">' +
      '<section class="sec-hero"><h1></h1><p class="vt-hero-desc"></p></section>' +
      '<section class="sec-progress" aria-label="执行统计">' +
      '<div class="sec-stat">' +
      '<span>总计<b id="sec-total">0</b></span>' +
      '<span class="is-pass">通过<b id="sec-pass">0</b></span>' +
      '<span class="is-fail">失败<b id="sec-fail">0</b></span>' +
      '<span>待运行<b id="sec-pending">0</b></span>' +
      '</div>' +
      '<div class="sec-progress-bar" id="sec-progress"><i></i></div>' +
      '<p class="sec-run-status" id="sec-run-status" role="status"></p>' +
      '</section>' +
      '<div id="sec-modules"></div>' +
      '</main>' +
      '<aside class="sec-pending" id="sec-pending-panel" role="region" aria-labelledby="sec-pending-title" hidden>' +
      '<div class="sec-pending-head">' +
      '<div><h2 class="sec-pending-title" id="sec-pending-title">用例定位列表</h2><p class="sec-pending-desc" id="sec-pending-summary"></p></div>' +
      '<button type="button" class="layui-btn layui-btn-primary layui-btn-sm sec-pending-close" id="sec-pending-close">收起</button>' +
      '</div>' +
      '<div class="vt-panel-tabs">' +
      '<button type="button" class="layui-btn layui-btn-xs layui-btn-primary" data-vt-mode="fail">失败用例</button>' +
      '<button type="button" class="layui-btn layui-btn-xs layui-btn-primary" data-vt-mode="pending">待运行/手工</button>' +
      '<button type="button" class="layui-btn layui-btn-xs layui-btn-warm" id="vt-next-fail-ava">下一处失败 &raquo;</button>' +
      '</div>' +
      '<ol class="sec-pending-list" id="sec-pending-list"></ol>' +
      '<p class="sec-pending-empty" id="sec-pending-empty" hidden>暂无对应项。</p>' +
      '</aside>' +
      '<div class="vt-run-bar" id="vt-run-bar" role="status" aria-live="polite" hidden>' +
      '<div class="vt-run-bar-main">' +
      '<i class="layui-icon layui-icon-loading layui-anim layui-anim-rotate layui-anim-loop"></i>' +
      '<div class="vt-run-bar-text">' +
      '<div class="vt-run-bar-title">正在执行用例</div>' +
      '<div class="vt-run-bar-sub" id="vt-run-bar-sub">准备执行…</div>' +
      '</div>' +
      '<button type="button" class="layui-btn layui-btn-primary layui-btn-xs" id="vt-run-stop">停止</button>' +
      '</div>' +
      '<div class="vt-run-bar-track"><i id="vt-run-bar-fill"></i></div>' +
      '</div>';

    wrap.querySelector('.vt-hero-desc').textContent = meta.desc;
    wrap.querySelector('.sec-hero h1').textContent = meta.title;

    // 顶部菜单项文案按 text 写入，避免依赖拼接转义
    var navLinks = wrap.querySelectorAll('.vt-header-nav a');
    for (var n = 0; n < TYPES.length; n++) {
      navLinks[n].textContent = TYPES[n].navTitle;
    }

    // 插到 body 首个 <script> 之前，保持 header -> aside -> main -> aside 的文档顺序
    var anchor = null;
    for (var k = 0; k < doc.body.childNodes.length; k++) {
      var node = doc.body.childNodes[k];
      if (node.nodeType === 1 && node.tagName === 'SCRIPT') {
        anchor = node;
        break;
      }
    }
    while (wrap.firstChild) {
      doc.body.insertBefore(wrap.firstChild, anchor);
    }
  }

  function loadRuntimeScripts() {
    // 以 shell.js 自身绝对地址为基准，避免目录 URL 与 index.html 基准差异
    var assetsBase = currentScriptSrc.replace(/[^/]+$/, '');
    var srcs = [
      assetsBase + '../../../src/layui.js',
      assetsBase + 'context.js',
      assetsBase + 'card-dom.js',
      assetsBase + 'panel-list.js',
      assetsBase + 'nav-hash.js',
      assetsBase + 'app.js'
    ];
    // async=false 的动态经典脚本由浏览器保证按插入顺序执行
    for (var i = 0; i < srcs.length; i++) {
      var s = document.createElement('script');
      s.async = false;
      s.src = srcs[i];
      document.body.appendChild(s);
    }
  }

  buildShellDom();
  loadRuntimeScripts();
})();
