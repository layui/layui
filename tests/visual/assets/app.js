/**
 * 可视化测试工作台调度：串联 core、DOM 渲染、定位浮层与锚点导航
 */
(function () {
  'use strict';

  var KIND = document.body.getAttribute('data-vt-kind') || '';
  var shell = window.layuiVisualShell;
  var DEPS = shell
    ? shell.depsFor(KIND)
    : ['jquery', 'layer', 'util', 'nav', 'dropdown'];

  var scrollRestoreTimer = null;

  // layer 的 loading 层与业务层叠开时，退出动画未完成会导致 layer 未恢复 <html> 滚动锁，这里做延迟兜底恢复
  function restorePageScrollSoon() {
    window.clearTimeout(scrollRestoreTimer);
    scrollRestoreTimer = window.setTimeout(function () {
      if (!document.querySelector('.layui-layer')) {
        document.documentElement.style.overflow = '';
      }
    }, 400);
  }

  // 用例级隔离：走 layer 原生关闭同步清理回调与 resize 监听，再兜底移除残留节点
  function isolateCaseOverlays() {
    var layer = layui.layer;
    if (layer) {
      var layers = document.querySelectorAll('.layui-layer');
      for (var i = 0; i < layers.length; i++) {
        var layero = layui.$(layers[i]);
        var config = layero.data('config') || {};
        config.hideOnClose = false;
        config.isOutAnim = false;
        layer.close(layero.attr('times'));
      }
    }
    var nodes = document.querySelectorAll('.layui-layer, .layui-layer-shade');
    for (var j = 0; j < nodes.length; j++) {
      if (nodes[j].parentNode) nodes[j].parentNode.removeChild(nodes[j]);
    }
    document.documentElement.style.overflow = '';
  }

  // http(s) 下将 .../index.html 归一化为目录路径；file:// 下目录链接不会自动加载 index.html，需回退到文件路径
  function normalizeEntryUrls() {
    var loc = window.location;
    if (loc.protocol === 'http:' || loc.protocol === 'https:') {
      if (/\/index\.html$/.test(loc.pathname)) {
        try {
          window.history.replaceState(
            null,
            '',
            loc.pathname.replace(/index\.html$/, '') + loc.search + loc.hash
          );
        } catch (err) {
          // 受限环境下禁止 replaceState 时保持原地址即可
        }
      }
      return;
    }
    if (loc.protocol === 'file:') {
      var links = document.querySelectorAll('.vt-brand, .vt-header-nav a');
      for (var i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href');
        if (href && /\/$/.test(href)) {
          links[i].setAttribute('href', href + 'index.html');
        }
      }
    }
  }

  function boot() {
    normalizeEntryUrls();
    layui.use(DEPS, function () {
      var $ = layui.$;
      var view = window.layuiVisualDom;
      var nav = window.layuiVisualNav;
      var panel = window.layuiVisualPanel;
      var shared = layuiVisualTest.sharedContext(layui);

      layui.nav.render();

      var core = layuiVisualTest.createCore({
        modules: layuiVisualTest.collect(KIND, shared),
        mark: shared.MARK,
        onStateChange: function (c) {
          view.paintOne(c);
          view.paintStats(groups);
          fillDrawer();
        },
        onManualReset: function () {
          view.paintStats(groups);
          layui.each(core.modules, function (_, g) {
            layui.each(g.cases, function (_, c) {
              view.paintOne(c);
            });
          });
          fillDrawer();
        },
        onInvalidate: function () {
          shared.cancelLayerQueue();
        }
      });
      var groups = core.modules;
      var failCursor = 0;
      var activeBatchSeq = 0;
      var isRunning = false;
      var barShownAt = 0;
      var barHideTimer = null;
      var MIN_BAR_SHOW_MS = 1200;

      // deferBarHide：正常完成时保证进度卡片至少展示足够时长，避免快组/单条一闪而过看不出反馈
      function setRunning(flag, deferBarHide) {
        isRunning = !!flag;
        window.clearTimeout(barHideTimer);
        if (isRunning) {
          barShownAt = Date.now();
          document.body.setAttribute('data-vt-running', 'true');
          $('#vt-run-bar').prop('hidden', false);
        } else {
          document.body.removeAttribute('data-vt-running');
          if (deferBarHide) {
            var elapsed = Date.now() - barShownAt;
            if (elapsed < MIN_BAR_SHOW_MS) {
              $('#vt-run-bar-fill').css('width', '100%');
              barHideTimer = window.setTimeout(function () {
                if (!isRunning) $('#vt-run-bar').prop('hidden', true);
              }, MIN_BAR_SHOW_MS - elapsed);
            } else {
              $('#vt-run-bar').prop('hidden', true);
            }
          } else {
            $('#vt-run-bar').prop('hidden', true);
          }
        }
        view.paintStats(groups);
      }

      var noticeTimer = null;

      function updateRunProgress(done, total, runTitle) {
        window.clearTimeout(noticeTimer);
        notifyStatus(
          runTitle + '（已完成 ' + done + ' / ' + total + '）',
          false
        );
        $('#vt-run-bar .vt-run-bar-title').text(runTitle);
        $('#vt-run-bar-sub').text('已完成 ' + done + ' / ' + total + ' 项');
        $('#vt-run-bar-fill').css(
          'width',
          (total ? Math.round((done / total) * 100) : 0) + '%'
        );
      }

      // 分组无自动用例时的明确卡片提示，避免点击后“没反应”
      function showNoticeCard(title, sub, group) {
        setRunning(false);
        $('#vt-run-bar').prop('hidden', false);
        $('#vt-run-bar .vt-run-bar-title').text(title);
        $('#vt-run-bar-sub').text(sub);
        $('#vt-run-bar-fill').css('width', '100%');
        notifyStatus(title + '：' + sub, false);
        if (group) locateUsingGroup(group);
        window.clearTimeout(noticeTimer);
        noticeTimer = window.setTimeout(function () {
          if (!isRunning) $('#vt-run-bar').prop('hidden', true);
        }, 2800);
      }

      function stopCurrentRun() {
        window.clearTimeout(noticeTimer);
        if (!isRunning) {
          $('#vt-run-bar').prop('hidden', true);
          return;
        }
        activeBatchSeq++;
        core.bumpRunGen();
        isolateCaseOverlays();
        setRunning(false);
        fillDrawer();
        notifyStatus('已停止执行（已完成的用例结果已保留）。', false);
      }

      view.mount(groups);
      bindDelegatedControls();
      restoreHashIntoView({ replaceHash: false });
      restoreHashAfterLoad();
      runAllAuto();

      var api = {
        runAll: runAllAuto,
        runModule: runModuleAuto,
        run_module: runModuleAuto,
        runFailed: runFailedOnly,
        runCase: runCaseById,
        reset: resetAll,
        summary: core.summary,
        pending: function () {
          return core.filterStatus('pending');
        },
        failed: function () {
          return core.filterStatus('fail');
        },
        focus: focusFromText,
        focusFailed: focusFailedApi,
        showPending: function (vis) {
          panel.set(vis !== false, 'pending', fillDrawer);
        },
        showFailed: function (vis) {
          panel.set(vis !== false, 'fail', fillDrawer);
        },
        modules: groups,
        mark: shared.MARK
      };

      window.layuiVisualRunner = api;
      var specificKey = shell && shell.runnerGlobalName(KIND);
      if (specificKey) window[specificKey] = api;

      function runAllAuto() {
        isolateCaseOverlays();
        core.resetState();
        return enqueueList(allAutoList(), '全部测试执行完成', '测试用例执行中');
      }

      function allAutoList() {
        var list = [];
        layui.each(groups, function (_, g) {
          layui.each(g.cases, function (_, c) {
            if (!c.manual) list.push({ module: g, useCase: c });
          });
        });
        return list;
      }

      function runModuleAuto(moduleId) {
        var group = core.findModule(moduleId);
        if (!group) {
          notifyStatus('未找到模块：' + moduleId, true);
          return Promise.resolve(core.summary());
        }
        isolateCaseOverlays();
        var list = [];
        layui.each(group.cases, function (_, c) {
          if (!c.manual) list.push({ module: group, useCase: c });
        });
        return enqueueList(
          list,
          group.title + ' 分组执行完成',
          group.title + '执行中',
          group
        );
      }

      function runFailedOnly() {
        var list = core.filterStatus('fail').map(function (e) {
          return { module: e.module, useCase: e.useCase };
        });
        if (!list.length) {
          notifyStatus('当前没有失败用例可重跑。', false);
          return Promise.resolve(core.summary());
        }
        isolateCaseOverlays();
        return enqueueList(list, '失败用例执行完成', '失败用例执行中');
      }

      function enqueueList(entries, title, runningTitle, group, keepOverlays) {
        if (!entries.length) {
          activeBatchSeq++;
          core.bumpRunGen();
          showNoticeCard(
            (runningTitle || title).replace(/执行中$/, '') + '需手工触发',
            '该分组没有可直接自动运行的用例，请点击卡片内操作按钮执行',
            group || null
          );
          return Promise.resolve(core.summary());
        }
        var batchSeq = core.bumpRunGen();
        var myRunSeq = ++activeBatchSeq;
        var runTitle = runningTitle || title.replace(/完成$/, '中');
        var doneCount = 0;
        setRunning(true);
        updateRunProgress(0, entries.length, runTitle);

        // 新批次立即独立启动；被取消的旧批次在下一个用例边界自动退出且不写回状态
        var task = Promise.resolve().then(function () {
          if (
            core.getGeneration() !== batchSeq ||
            myRunSeq !== activeBatchSeq
          ) {
            return null;
          }
          var inner = Promise.resolve();
          entries.forEach(function (entry) {
            inner = inner.then(function () {
              if (
                core.getGeneration() !== batchSeq ||
                myRunSeq !== activeBatchSeq ||
                !entry.useCase
              ) {
                return null;
              }
              var c = entry.useCase;
              isolateCaseOverlays();
              var step;
              try {
                view.mountFixture(c);
                step = core.exec(c);
              } catch (err) {
                applyCaseResultSafe(c, {
                  passed: false,
                  detail:
                    '夹具初始化异常：' + ((err && err.message) || String(err))
                });
                step = Promise.resolve();
              }
              return Promise.resolve(step).then(function (state) {
                if (
                  core.getGeneration() !== batchSeq ||
                  myRunSeq !== activeBatchSeq
                ) {
                  return state;
                }
                if (!keepOverlays) isolateCaseOverlays();
                doneCount++;
                updateRunProgress(doneCount, entries.length, runTitle);
                return state;
              });
            });
          });
          return inner;
        });

        return task.then(
          function () {
            if (myRunSeq !== activeBatchSeq) return core.summary();
            setRunning(false, true);
            if (core.getGeneration() !== batchSeq) return core.summary();
            var s = core.summary();
            view.paintStats(groups);
            fillDrawer();
            notifyBatchStatus(title + '：', s);
            restorePageScrollSoon();
            return s;
          },
          function (err) {
            if (myRunSeq === activeBatchSeq) {
              setRunning(false);
              notifyStatus(
                title + ' 中断：' + ((err && err.message) || err),
                true
              );
            }
            return core.summary();
          }
        );
      }

      function resetAll() {
        window.clearTimeout(noticeTimer);
        activeBatchSeq++;
        isolateCaseOverlays();
        core.resetState();
        setRunning(false);
        var s = core.summary();
        notifyBatchStatus('已重置，待执行：', s);
        return s;
      }

      function runOneTarget(entry) {
        if (!entry || !entry.useCase) return Promise.resolve(core.summary());
        isolateCaseOverlays();
        return enqueueList(
          [{ module: entry.module, useCase: entry.useCase }],
          '单条用例执行完成',
          '单条用例执行中'
        );
      }

      function runOneSilent(m, c) {
        var promise = runOneTarget({ module: m, useCase: c });
        var myRunSeq = activeBatchSeq;
        return promise.then(function (s) {
          if (myRunSeq === activeBatchSeq) locateUsingCase(m, c, true);
          return s;
        });
      }

      function runCaseById(id) {
        var found = core.findByHash(id);
        if (!found || !found.useCase) return Promise.resolve(core.summary());
        return runOneTarget({
          module: found.module,
          useCase: found.useCase
        });
      }

      function locateUsingGroup(group) {
        if (!group) return false;
        view.setActiveNav(group.id);
        return nav.focus(
          { element: document.getElementById('module-' + group.id) },
          '#module-' + group.id
        );
      }

      function locateUsingCase(group, c, updateHash) {
        if (!group || !c) return false;
        var hash = '#case-' + group.id + '-' + c.id;
        view.setActiveNav(group.id);
        var element = document.getElementById(hash.slice(1));
        if (!element) return false;
        nav.toElement(element);
        nav.flashNode(element);
        if (updateHash !== false) nav.setHash(hash);
        return true;
      }

      function focusFailedStep(keepPanel) {
        var entries = core.filterStatus('fail');
        if (!entries.length) {
          notifyStatus('当前无失败用例。', false);
          return false;
        }
        var idx = failCursor >= entries.length ? 0 : failCursor;
        var entry = entries[idx];
        failCursor = (idx + 1) % entries.length;
        var mObj = core.findModule(entry.moduleId);
        var cObj = core.findCase(entry.moduleId, entry.caseId);
        if (!mObj || !cObj) return false;
        locateUsingCase(mObj, cObj, true);
        notifyStatus(
          '失败定位 ' +
            (idx + 1) +
            '/' +
            entries.length +
            '：' +
            cObj.title +
            '（锚点 #case-' +
            mObj.id +
            '-' +
            cObj.id +
            '）',
          true
        );
        if (keepPanel) panel.set(true, 'fail', fillDrawer);
        else panel.set(false);
        return true;
      }

      function focusFailedApi(resetFlag) {
        if (resetFlag || failCursor >= core.filterStatus('fail').length) {
          failCursor = 0;
        }
        return focusFailedStep(false);
      }

      function focusFromText(arg) {
        if (arg && typeof arg === 'object' && arg.moduleId) {
          var m0 = core.findModule(arg.moduleId);
          if (!m0) return false;
          var c0 = arg.caseId ? core.findCase(m0.id, arg.caseId) : null;
          return c0 ? locateUsingCase(m0, c0, true) : locateUsingGroup(m0);
        }
        var raw = String(arg || '');
        if (!raw) return false;
        var t = nav.findTarget(core, raw.indexOf('#') === 0 ? raw : '#' + raw);
        if (!t) return false;
        return t.useCase
          ? locateUsingCase(t.module, t.useCase, true)
          : locateUsingGroup(t.module);
      }

      function restoreHashIntoView(opts) {
        var hash = window.location.hash;
        if (!hash) return false;
        var found = core.findByHash(hash);
        if (!found) return false;
        if (found.useCase) {
          return locateUsingCase(
            found.module,
            found.useCase,
            !opts || opts.replaceHash !== false
          );
        }
        return locateUsingGroup(found.module);
      }

      // 首次进入带锚点时，表格等组件异步布局会改变页面高度，需在 load 后二次校准
      function restoreHashAfterLoad() {
        if (!window.location.hash) return;
        window.setTimeout(function () {
          restoreHashIntoView({ replaceHash: false });
        }, 200);
        if (document.readyState !== 'complete') {
          $(window).one('load', function () {
            restoreHashIntoView({ replaceHash: false });
          });
        }
      }

      function fillDrawer() {
        var mode = panel.mode();
        var list =
          mode === 'fail'
            ? core.filterStatus('fail')
            : core.filterStatus('pending');
        var items = list.map(function (e) {
          var group = core.findModule(e.moduleId);
          return {
            moduleId: e.moduleId,
            caseId: e.caseId,
            title: e.useCase.title,
            moduleTitle: group ? group.title : e.moduleId,
            manual: e.useCase.manual,
            onSelect: function () {
              locateUsingCase(group, e.useCase, true);
              panel.set(false);
            }
          };
        });
        panel.render(items);
        panel.position();
      }

      function notifyStatus(text, hasFail) {
        $('#sec-run-status').text(text).toggleClass('is-fail', !!hasFail);
      }

      // 汇总状态：待运行中若含手工用例，追加标红「（其中手工 N）」说明（仅统计仍处待运行状态的手工项）
      function notifyBatchStatus(prefix, s) {
        var pendingManual = 0;
        layui.each(groups, function (_, g) {
          layui.each(g.cases, function (_, c) {
            if (c.manual && c.state === 'pending') pendingManual++;
          });
        });
        var $status = $('#sec-run-status')
          .toggleClass('is-fail', s.fail > 0)
          .empty()
          .text(
            prefix +
              '总计 ' +
              s.total +
              ' 项，通过 ' +
              s.pass +
              '、失败 ' +
              s.fail +
              '、待运行 ' +
              s.pending
          );
        if (pendingManual > 0) {
          $status.append(
            layui
              .$('<em class="sec-status-manual"></em>')
              .text('（其中手工 ' + pendingManual + '）')
          );
        }
      }

      function applyCaseResultSafe(c, res) {
        c.seqGen = (c.seqGen || 0) + 1;
        var pass = !!(res && res.passed);
        c.state = pass ? 'pass' : 'fail';
        c.detailText = (res && res.detail) || '';
        c.detailItems = (res && res.items) || null;
        view.paintOne(c);
        view.paintStats(groups);
        fillDrawer();
      }

      function triggerManualHuman(m, c) {
        // 与通用重跑共用串行执行链路，完整重放交互与断言；显式操作保留结果弹窗供核对
        var promise = enqueueList(
          [{ module: m, useCase: c }],
          '手工用例执行完成',
          '手工用例执行中',
          null,
          true
        );
        var myRunSeq = activeBatchSeq;
        return promise.then(function (s) {
          if (myRunSeq !== activeBatchSeq) return s;
          locateUsingCase(m, c, true);
          notifyStatus(
            '手工用例结果：' + (c.state === 'pass' ? '通过' : '失败'),
            c.state === 'fail'
          );
          return s;
        });
      }

      function bindDelegatedControls() {
        $(document).on('click', '[data-vt-group]', function (e) {
          e.preventDefault();
          var group = core.findModule($(this).attr('data-vt-group'));
          if (group) locateUsingGroup(group);
        });

        $(document).on('click', '[data-vt-action]', function (e) {
          e.stopPropagation();
          var btn = $(this);
          var action = btn.attr('data-vt-action');
          var modId = btn.attr('data-mod');
          var cid = btn.attr('data-cid');
          var m = core.findModule(modId);
          var c = cid ? core.findCase(modId, cid) : null;
          if (action === 'run-group') {
            runModuleAuto(modId);
            return;
          }
          if (!m || !c) return;
          if (action === 'focus-case') {
            locateUsingCase(m, c, true);
          } else if (action === 'one') {
            runOneSilent(m, c);
          } else if (action === 'anchor') {
            locateUsingCase(m, c, true);
            if (navigator.clipboard && window.location.protocol !== 'file:') {
              navigator.clipboard
                .writeText(
                  window.location.href.split('#')[0] +
                    '#case-' +
                    m.id +
                    '-' +
                    c.id
                )
                .catch(function () {});
            }
            notifyStatus('已定位并同步锚点 #case-' + m.id + '-' + c.id, false);
          } else if (action === 'manual') {
            triggerManualHuman(m, c, btn);
          }
        });

        $('#sec-run-all').prop('disabled', false).on('click', runAllAuto);
        $('#sec-reset').prop('disabled', false).on('click', resetAll);
        $('#vt-run-stop').on('click', stopCurrentRun);
        $('#vt-run-fails').on('click', runFailedOnly);
        $('#vt-fail-jump').on('click', function () {
          focusFailedStep(false);
        });
        $('#sec-pending-jump').on('click', function () {
          panel.set(
            !panel.isOpen(),
            panel.mode() === 'fail' ? 'fail' : 'pending',
            fillDrawer
          );
        });
        $('#sec-pending-close').on('click', function () {
          panel.set(false);
        });
        $('#vt-next-fail-ava').on('click', function () {
          focusFailedStep(true);
        });
        $('[data-vt-mode]').on('click', function () {
          panel.set(true, $(this).attr('data-vt-mode'), fillDrawer);
        });

        $(document).on('keydown', function (ev) {
          if (ev.key === 'Escape' || ev.keyCode === 27) panel.set(false);
        });
        $(document).on('mousedown', function (ev) {
          if (!panel.isOpen()) return;
          if (
            $(ev.target).closest('#sec-pending-panel, #sec-pending-jump').length
          ) {
            return;
          }
          panel.set(false);
        });
        window.addEventListener('hashchange', function () {
          restoreHashIntoView({ replaceHash: false });
        });
        window.addEventListener('resize', function () {
          panel.position();
        });

        // 滚动高亮仅在用户主动滚动时触发：避免点击末项等程序滚动到底部受限时，把选中态改写到前一项
        var spyTicking = false;
        var userScrollActive = false;
        var scrollbarDragging = false;
        var userScrollTimer = null;

        function isUserScrolling() {
          return scrollbarDragging || userScrollActive;
        }

        function armUserScrollIdle(delay) {
          window.clearTimeout(userScrollTimer);
          userScrollTimer = window.setTimeout(function () {
            if (scrollbarDragging) return;
            updateActiveByScrollNow();
            userScrollActive = false;
          }, delay || 200);
        }

        function markUserScroll(ev) {
          if (
            ev &&
            ev.target &&
            ev.target.closest &&
            ev.target.closest('.sec-side')
          ) {
            return;
          }
          userScrollActive = true;
          armUserScrollIdle(250);
        }

        function updateActiveByScrollNow() {
          spyTicking = false;
          var header = document.querySelector('.vt-header');
          var threshold = (header ? header.offsetHeight : 0) + 48;
          var currentId = null;
          var atBottom =
            window.innerHeight + (window.pageYOffset || 0) >=
            document.documentElement.scrollHeight - 4;
          if (atBottom) {
            currentId = groups.length ? groups[groups.length - 1].id : null;
          } else {
            for (var i = 0; i < groups.length; i++) {
              var el = document.getElementById('module-' + groups[i].id);
              if (el && el.getBoundingClientRect().top <= threshold) {
                currentId = groups[i].id;
              }
            }
            if (!currentId && groups.length) currentId = groups[0].id;
          }
          if (currentId && currentId !== view.activeGroup()) {
            view.setActiveNav(currentId);
          }
        }

        function scheduleSpyUpdate() {
          if (!isUserScrolling() || spyTicking) return;
          spyTicking = true;
          window.requestAnimationFrame(updateActiveByScrollNow);
        }

        window.addEventListener(
          'wheel',
          function (ev) {
            markUserScroll(ev);
            scheduleSpyUpdate();
          },
          { passive: true }
        );
        window.addEventListener(
          'touchmove',
          function (ev) {
            markUserScroll(ev);
            scheduleSpyUpdate();
          },
          { passive: true }
        );
        window.addEventListener('keydown', function (ev) {
          if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
          if (/^(PageDown|PageUp|Home|End|ArrowDown|ArrowUp| )$/.test(ev.key)) {
            markUserScroll();
            window.setTimeout(scheduleSpyUpdate, 60);
          }
        });
        document.addEventListener('mousedown', function (ev) {
          if (
            ev.target === document.documentElement &&
            ev.clientX >= document.documentElement.clientWidth
          ) {
            scrollbarDragging = true;
          }
        });
        function resetScrollbarDragNow() {
          if (!scrollbarDragging) return;
          window.clearTimeout(userScrollTimer);
          scrollbarDragging = false;
          userScrollActive = false;
        }

        window.addEventListener('mouseup', function () {
          if (!scrollbarDragging) return;
          window.setTimeout(function () {
            scrollbarDragging = false;
            armUserScrollIdle(80);
          }, 60);
        });
        // 拖出窗口松开或切出窗口时可能收不到 mouseup，需在重新进入或无按键移动/失焦时兜底复位
        window.addEventListener('mousemove', function (ev) {
          if (scrollbarDragging && !(ev.buttons & 1)) resetScrollbarDragNow();
        });
        window.addEventListener('blur', resetScrollbarDragNow);
        document.addEventListener('mouseleave', function (ev) {
          if (!ev.relatedTarget) resetScrollbarDragNow();
        });
        window.addEventListener(
          'scroll',
          function () {
            if (!isUserScrolling()) return;
            scheduleSpyUpdate();
            armUserScrollIdle(150);
          },
          { passive: true }
        );
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, false);
  } else {
    boot();
  }
})();
