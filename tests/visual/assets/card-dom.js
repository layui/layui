/**
 * 卡片与侧边 menu 渲染：只输出静态 DOM，事件统一由 app.js 委托处理
 */
window.layuiVisualDom = (function () {
  var activeGroupId = null;
  var lastRunBtnHtml = '';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mountCards(modules) {
    var $ = layui.$;
    var menu = $('#sec-nav').empty();
    var host = $('#sec-modules').empty();

    layui.each(modules, function (index, m) {
      var item = $(
        '<li' +
          (index === 0 ? ' class="layui-menu-item-checked"' : '') +
          ' data-vt-group="' +
          esc(m.id) +
          '">' +
          '<div class="layui-menu-body-title">' +
          '<a href="#module-' +
          esc(m.id) +
          '">' +
          '<i class="layui-icon ' +
          esc(m.icon) +
          '"></i>' +
          '<span class="sec-nav-text"></span>' +
          '<span class="sec-nav-count" data-nav-count="' +
          esc(m.id) +
          '">0/' +
          m.cases.length +
          '</span>' +
          '</a></div>' +
          '</li>'
      );
      item.find('.sec-nav-text').text(m.title);
      menu.append(item);
      if (index === 0) activeGroupId = m.id;

      var section = $(
        '<section class="sec-module" id="module-' +
          esc(m.id) +
          '">' +
          '<div class="sec-module-head">' +
          '<h2 class="sec-module-title"><i class="layui-icon ' +
          esc(m.icon) +
          '"></i><span class="vt-sec-t"></span></h2>' +
          '<button type="button" class="layui-btn layui-btn-primary layui-btn-sm" data-vt-action="run-group" data-mod="' +
          esc(m.id) +
          '">重跑本组用例</button>' +
          '</div>' +
          (m.desc ? '<p class="sec-module-body">' + m.desc + '</p>' : '') +
          '<div class="sec-cases"></div>' +
          '</section>'
      );
      section.find('.vt-sec-t').text(m.title);
      if (m.layout) section.find('.sec-cases').addClass('is-' + m.layout);

      layui.each(m.cases, function (i, uc) {
        uc.__groupId = m.id;
        section.find('.sec-cases').append(buildCaseCard(m, uc, i));
        mountActions(uc);
      });
      host.append(section);
    });

    layui.each(modules, function (_, m) {
      layui.each(m.cases, function (_, uc) {
        // 自动用例在执行前才挂载夹具，确保 setup 在批次重置之后运行且不重复渲染销毁实例；手工用例预挂便于直接交互
        if (uc.manual) mountFixtureFor(uc);
      });
    });
  }

  function mountActions(uc) {
    var $ = layui.$;
    var actions = uc.elem.find('.sec-case-actions').empty();
    var modId = uc.__groupId;
    if (uc.action) {
      actions.append(
        $('<button type="button" class="layui-btn layui-btn-xs"></button>')
          .attr('data-vt-action', 'manual')
          .attr('data-mod', modId)
          .attr('data-cid', uc.id)
          .text(uc.action.title)
      );
    }
    actions.append(
      $(
        '<button type="button" class="layui-btn layui-btn-primary layui-btn-xs">重跑</button>'
      )
        .attr('data-vt-action', 'one')
        .attr('data-mod', modId)
        .attr('data-cid', uc.id)
    );
    actions.append(
      $(
        '<button type="button" class="layui-btn layui-btn-primary layui-btn-xs">锚点</button>'
      )
        .attr('data-vt-action', 'anchor')
        .attr('data-mod', modId)
        .attr('data-cid', uc.id)
    );
  }

  function buildCaseCard(m, uc, index) {
    var cid = 'case-' + m.id + '-' + uc.id;
    var classes =
      'sec-case' +
      (uc.wide ? ' is-wide' : '') +
      (uc.manual ? ' is-manual' : '');
    var card = layui.$(
      '<article class="' +
        classes +
        '" id="' +
        cid +
        '" data-case="' +
        esc(uc.id) +
        '" data-state="pending">' +
        '<div class="sec-case-head">' +
        '<h3 class="sec-case-title" title="定位到此用例" data-vt-action="focus-case" data-mod="' +
        esc(m.id) +
        '" data-cid="' +
        esc(uc.id) +
        '"><span class="sec-case-idx"></span><span class="vt-c-title"></span></h3>' +
        (uc.manual ? '<span class="sec-case-tag">手工</span>' : '') +
        '<span class="sec-case-state">待运行</span>' +
        '</div>' +
        '<p class="sec-case-anchors"></p>' +
        '<div class="sec-case-body"></div>' +
        '<div class="sec-case-actions"></div>' +
        '<div class="sec-case-detail" hidden></div>' +
        '</article>'
    );
    card.find('.sec-case-idx').text(index + 1 + '.');
    card.find('.vt-c-title').text(uc.title);
    var anchorRow = card.find('.sec-case-anchors');
    layui.each(uc.anchors || [], function (_, a) {
      anchorRow.append(layui.$('<code></code>').text(a));
    });
    uc.elem = card;
    return card;
  }

  function mountFixtureFor(uc) {
    uc.elem.find('.sec-case-body').empty();
    var cache = {};
    uc.ctx = {
      fixtureOnce: function (key) {
        if (!cache[key]) cache[key] = buildBox(uc, uc.fixture);
        return cache[key];
      },
      caseState: {}
    };
    uc.fixtureElem = null;
    if (uc.fixture !== undefined || uc.setup) {
      uc.fixtureElem = buildBox(uc, uc.fixture);
    }
    if (uc.setup && uc.fixtureElem) {
      uc.setup(uc.fixtureElem, uc.ctx);
    }
  }

  function buildBox(uc, html) {
    var box = layui
      .$('<div class="sec-fixture"></div>')
      .html(html !== undefined ? html : '<div></div>');
    // 稳定且唯一的表格 id 使重跑时 table.render 复用实例键并 dispose 旧实例，避免缓存与监听累积
    var boxIndex = uc.elem.find('.sec-case-body > .sec-fixture').length;
    box.find('table').each(function (i) {
      var t = layui.$(this);
      if (!t.attr('id')) {
        t.attr(
          'id',
          'vt-table-' +
            (uc.__groupId || 'group') +
            '-' +
            uc.id +
            '-' +
            boxIndex +
            '-' +
            i
        );
      }
    });
    uc.elem.find('.sec-case-body').append(box);
    return box;
  }

  // 判断夹具盒是否有可见内容：先走纯 DOM 文本避免布局抖动，再检查非脚本元素高度
  function hasFixtureContent(elem) {
    function walkText(node) {
      for (var i = 0; i < node.childNodes.length; i++) {
        var child = node.childNodes[i];
        if (child.nodeType === 3 && /\S/.test(child.nodeValue)) return true;
        if (
          child.nodeType === 1 &&
          !/^(SCRIPT|STYLE|LINK)$/.test(child.tagName) &&
          walkText(child)
        ) {
          return true;
        }
      }
      return false;
    }
    if (walkText(elem)) return true;
    var nodes = elem.querySelectorAll('*');
    for (var j = 0; j < nodes.length; j++) {
      if (/^(SCRIPT|STYLE|LINK)$/.test(nodes[j].tagName)) continue;
      if (nodes[j].getBoundingClientRect().height > 0) return true;
    }
    return false;
  }

  function paintOne(uc) {
    var $ = layui.$;
    var label =
      uc.state === 'pass'
        ? '通过'
        : uc.state === 'fail'
          ? '失败'
          : uc.manual
            ? '待手工'
            : '待运行';
    uc.elem.attr('data-state', uc.state);
    uc.elem.find('.sec-case-state').text(label);
    // 仅在执行结束后清理未使用的占位夹具（如 body 弹层用例或闲置初始盒），避免隐藏态影响组件测量；下次执行由 mountFixture 重建
    if (uc.state !== 'pending') {
      uc.elem.find('.sec-case-body > .sec-fixture').each(function () {
        if (!hasFixtureContent(this)) $(this).remove();
      });
    }
    var box = uc.elem.find('.sec-case-detail');
    if (uc.state === 'pending') {
      box.prop('hidden', true).empty();
      return;
    }

    var summary = uc.detailText || '';
    var lines =
      uc.detailItems && uc.detailItems.length
        ? uc.detailItems
        : summary
          ? summary
              .split('；')
              .filter(function (s) {
                return s.trim();
              })
              .map(function (s) {
                return { passed: uc.state === 'pass', detail: s };
              })
          : [{ passed: uc.state === 'pass', detail: '' }];
    if (!lines.length) lines = [{ passed: uc.state === 'pass', detail: '' }];

    var f = 0;
    layui.each(lines, function (_, x) {
      if (!x.passed) f++;
    });

    box.empty();
    box.append(
      '<div class="sec-detail-head">' +
        '<i class="layui-icon ' +
        (f ? 'layui-icon-close-fill' : 'layui-icon-ok-circle') +
        '"></i>' +
        '<span class="sec-detail-title">断言明细</span>' +
        '<em class="sec-detail-badge">通过 ' +
        (lines.length - f) +
        '</em>' +
        (f ? '<em class="sec-detail-badge is-fail">失败 ' + f + '</em>' : '') +
        '</div>'
    );
    var ul = $('<ul class="sec-asserts"></ul>');
    layui.each(lines, function (_, x) {
      // 断言文案含 XSS 载荷原文，必须以文本写入
      var li = $('<li><i class="layui-icon"></i><span></span></li>').addClass(
        x.passed ? 'is-pass' : 'is-fail'
      );
      li.find('i').addClass(x.passed ? 'layui-icon-ok' : 'layui-icon-close');
      li.find('span').text(x.detail || '');
      ul.append(li);
    });
    box.append(ul).prop('hidden', false);
  }

  function setActiveNav(groupId) {
    if (!groupId) return;
    activeGroupId = groupId;
    layui.$('#sec-nav > li[data-vt-group]').each(function () {
      var n = layui.$(this);
      n.toggleClass(
        'layui-menu-item-checked',
        n.attr('data-vt-group') === groupId
      );
    });
  }

  function paintStats(modules) {
    var $ = layui.$;
    var total = 0,
      pass = 0,
      fail = 0,
      autoN = 0;
    layui.each(modules, function (_, m) {
      var mp = 0,
        mf = 0;
      layui.each(m.cases, function (_, uc) {
        total++;
        if (uc.state === 'pass') {
          pass++;
          mp++;
        } else if (uc.state === 'fail') {
          fail++;
          mf++;
        }
        if (!uc.manual) autoN++;
      });
      $('[data-nav-count="' + m.id + '"]')
        .text(mp + '/' + m.cases.length)
        .toggleClass('is-pass', mp === m.cases.length)
        .toggleClass('is-fail', mf > 0);
    });
    $('#sec-total').text(total);
    $('#sec-pass').text(pass);
    $('#sec-fail').text(fail);
    $('#sec-pending').text(total - pass - fail);
    $('#vt-todo-btn-count').text(total - pass - fail);
    $('#vt-fail-count').text(fail);
    var running = document.body.getAttribute('data-vt-running') === 'true';
    var runBtnHtml = running
      ? '<i class="layui-icon layui-icon-loading layui-anim layui-anim-rotate layui-anim-loop"></i> 执行中…'
      : '<i class="layui-icon layui-icon-play"></i> 运行测试 (<span id="sec-auto-count">' +
        autoN +
        '</span>)';
    var runBtn = $('#sec-run-all').prop('disabled', running);
    if (runBtnHtml !== lastRunBtnHtml) {
      runBtn.html(runBtnHtml);
      lastRunBtnHtml = runBtnHtml;
    }
    $('#sec-reset').prop('disabled', false);
    $('#vt-fail-jump, #vt-run-fails').prop('disabled', running || fail === 0);
    // 分组、单条与手工按钮在执行中保持可用，点击即抢占切换目标，不做静默禁用
    $(
      '[data-vt-action="run-group"], [data-vt-action="one"], [data-vt-action="manual"]'
    ).prop('disabled', false);
    $('#sec-progress')
      .toggleClass('is-fail', fail > 0)
      .find('i')
      .css('width', (total ? Math.round((pass / total) * 100) : 0) + '%');
  }

  return {
    mount: mountCards,
    mountFixture: mountFixtureFor,
    paintOne: paintOne,
    paintStats: paintStats,
    setActiveNav: setActiveNav,
    activeGroup: function () {
      return activeGroupId;
    }
  };
})();
