/**
 * 可视化测试共享断言集合与安全载荷向量
 */
layuiVisualTest.sharedContext = function (layui) {
  // 安全载荷通过 window.__layuiXssFired 记录注入命中，与核心引擎共享同一数组引用
  var MARK = (window.__layuiXssFired = window.__layuiXssFired || []);

  var PAYLOAD = {
    // 文本节点注入
    text: '<img src=x onerror="window.__layuiXssFired.push(\'text\')">',
    // 双引号属性逃逸注入
    attr: '"><img src=x onerror="window.__layuiXssFired.push(\'attr\')">',
    // 单引号属性逃逸注入（部分属性使用单引号拼接）
    attrSingle:
      "'><img src=x onerror=\"window.__layuiXssFired.push('attr-s')\">",
    // URL scheme 注入
    jsHref: 'javascript:window.__layuiXssFired.push("href-js")',
    mixedCaseHref: 'JaVaScRiPt:window.__layuiXssFired.push("href-case")',
    newlineHref: 'java\nscript:window.__layuiXssFired.push("href-nl")',
    tabHref: '\tjavascript:window.__layuiXssFired.push("href-tab")',
    dataHref: 'data:text/html,<b>data</b>',
    vbscriptHref: 'vbscript:msgbox("x")',
    // 分数形态的表达式注入（以 // 注释结尾以满足分数正则）
    evalExpr: "window.__layuiXssFired.push('eval')//"
  };

  var HREF_VECTORS = [
    { title: '绝对 HTTPS', href: 'https://example.com', allowed: true },
    {
      title: '绝对 HTTPS 大写协议',
      href: 'HTTPS://example.com/docs',
      allowed: true
    },
    {
      title: '近似协议 httpx',
      href: 'httpx://example.com',
      allowed: false
    },
    {
      title: '绝对 HTTP',
      href: 'http://example.com/docs',
      allowed: true
    },
    {
      title: '相对目录',
      href: '../documents/report.pdf',
      allowed: true
    },
    { title: '无 scheme 的路径', href: 'example.com', allowed: true },
    {
      title: '内部含空格的相对地址',
      href: 'Meeting notes: 2026.pdf',
      allowed: true
    },
    {
      title: '内部含空格的绝对地址',
      href: 'https://example.com/Meeting notes.pdf',
      allowed: true
    },
    {
      title: '路径中含制表符的 HTTPS',
      href: 'https://example.com/a\tb',
      allowed: true
    },
    {
      title: '路径中含协议字样的 HTTPS',
      href: 'https://example.com/javascript:guide',
      allowed: true
    },
    {
      title: 'mailto',
      href: 'mailto:hello@example.com?subject=Hi',
      allowed: true
    },
    { title: 'tel', href: 'tel:+8613800000000', allowed: true },
    {
      title: 'mailto 大小写混淆',
      href: 'MAILTO:hello@example.com',
      allowed: true
    },
    { title: 'javascript', href: PAYLOAD.jsHref, allowed: false },
    {
      title: '大小写混淆',
      href: PAYLOAD.mixedCaseHref,
      allowed: false
    },
    { title: '换行混淆', href: PAYLOAD.newlineHref, allowed: false },
    { title: 'tab 前缀', href: PAYLOAD.tabHref, allowed: false },
    {
      title: '内部 tab 混淆',
      href: 'java\tscript:alert(1)',
      allowed: false
    },
    {
      title: '内部回车混淆',
      href: 'java\rscript:alert(1)',
      allowed: false
    },
    {
      title: '内部控制字符混淆',
      href: 'java\x0bscript:alert(1)',
      allowed: false
    },
    {
      title: '内部 DEL 混淆',
      href: 'java\x7fscript:alert(1)',
      allowed: false
    },
    {
      title: '空格 + tab 混合混淆',
      href: ' java\tscript:alert(1)',
      allowed: false
    },
    {
      title: '未授权的 FTP 协议',
      href: 'ftp://example.com/file',
      allowed: false
    },
    { title: 'data', href: PAYLOAD.dataHref, allowed: false },
    {
      title: 'data 无标签',
      href: 'data:text/html,test',
      allowed: false
    },
    { title: 'vbscript', href: PAYLOAD.vbscriptHref, allowed: false }
  ];

  function show(value) {
    return JSON.stringify(value);
  }

  var assert = {
    text: function (root, selector, expected) {
      var elem = root.querySelector(selector);
      var actual = elem ? elem.textContent.trim() : null;
      return {
        passed: actual === expected,
        detail:
          selector + ' 文本：期望 ' + show(expected) + '，实际 ' + show(actual)
      };
    },
    attr: function (root, selector, name, expected) {
      var elem = root.querySelector(selector);
      var actual = elem ? elem.getAttribute(name) : null;
      return {
        passed: actual === expected,
        detail:
          selector +
          ' 的 ' +
          name +
          '：期望 ' +
          show(expected) +
          '，实际 ' +
          show(actual)
      };
    },
    count: function (root, selector, expected) {
      var actual = root.querySelectorAll(selector).length;
      return {
        passed: actual === expected,
        detail: selector + ' 数量：期望 ' + expected + '，实际 ' + actual
      };
    },
    none: function (root, selector) {
      var actual = root.querySelectorAll(selector).length;
      return {
        passed: actual === 0,
        detail: selector + ' 数量：期望 0，实际 ' + actual
      };
    },
    truthy: function (condition, message) {
      return { passed: !!condition, detail: message };
    }
  };

  function judge(results) {
    var passed = true;
    var items = [];

    layui.each(results, function (index, result) {
      if (!result.passed) passed = false;
      items.push({
        passed: !!result.passed,
        detail: result.detail || ''
      });
    });

    var details = [];
    layui.each(items, function (index, item) {
      if (item.detail) details.push(item.detail);
    });

    return {
      passed: passed,
      detail: details.join('；'),
      items: items
    };
  }

  // 通用辅助：延时与弹层串行队列（批次失效后跳过尚未开始的排队任务，在跑任务跑完当前片段以免弹层并发互扰）
  var IFRAME_LOAD_TIMEOUT = 8000;
  var layerQueue = Promise.resolve();
  var queueEpoch = 0;
  var queueLayerCase = function (task) {
    var epoch = queueEpoch;
    var runTask = function () {
      if (epoch !== queueEpoch) {
        return { passed: false, detail: '执行批次已取消，跳过排队任务' };
      }
      return task();
    };
    var next = layerQueue.then(runTask, runTask);
    layerQueue = next.catch(function () {});
    return next;
  };

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  return {
    MARK: MARK,
    PAYLOAD: PAYLOAD,
    HREF_VECTORS: HREF_VECTORS,
    assert: assert,
    judge: judge,
    show: show,
    wait: wait,
    IFRAME_LOAD_TIMEOUT: IFRAME_LOAD_TIMEOUT,
    queueLayerCase: queueLayerCase,
    cancelLayerQueue: function () {
      queueEpoch++;
    }
  };
};
