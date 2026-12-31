/**
 * 可视化测试核心引擎：模块注册、用例执行状态管理与锚点解析
 */
(function (window) {
  'use strict';

  var buckets = {};

  window.layuiVisualTest = {
    register: function (kind, factory) {
      buckets[kind] = buckets[kind] || [];
      buckets[kind].push(factory);
    },
    collect: function (kind, context) {
      var result = [];
      layui.each(buckets[kind] || [], function (_, builder) {
        var list = typeof builder === 'function' ? builder(context) : builder;
        if (Object.prototype.toString.call(list) !== '[object Array]') {
          list = [list];
        }
        layui.each(list, function (_, group) {
          result.push(group);
        });
      });
      return result;
    },
    createCore: createCore
  };

  function markError(message) {
    return { passed: false, detail: String(message || '断言失败') };
  }

  function normalizeResult(value) {
    if (!value || typeof value.passed !== 'boolean') {
      return markError('用例未返回有效断言结果');
    }
    return value;
  }

  /**
   * @param {Object} opts { modules, mark, onStateChange, onManualReset, onInvalidate }
   */
  function createCore(opts) {
    var MARK = opts.mark || [];
    var modules = opts.modules.map(normalizeModule);
    var generation = 0;

    layui.each(modules, function (_, module) {
      layui.each(module.cases, function (_, c) {
        c._groupId = module.id;
        c._group = module;
      });
    });

    function normalizeModule(def) {
      return {
        id: def.id,
        title: def.title || def.id,
        icon: def.icon || 'layui-icon-component',
        layout: def.layout || '',
        desc: def.desc || '',
        cases: (def.cases || []).map(normalizeCase)
      };
    }

    function normalizeCase(c) {
      var item = {};
      layui.each(Object.keys(c), function (_, key) {
        item[key] = c[key];
      });
      item.anchors = item.anchors || [];
      item.manual = !!item.action;
      item.state = 'pending';
      item.detailText = '';
      item.detailItems = null;
      item.seqGen = 0;
      return item;
    }

    function findModule(id) {
      var found = null;
      layui.each(modules, function (_, m) {
        if (m.id === id) found = m;
      });
      return found;
    }

    function findCase(moduleId, caseId) {
      var m = findModule(moduleId);
      if (!m) return null;
      for (var i = 0; i < m.cases.length; i++) {
        if (m.cases[i].id === caseId) return m.cases[i];
      }
      return null;
    }

    function findByHash(hashValue) {
      var raw = String(hashValue || '').replace(/^#/, '');
      if (!raw) return null;
      var strippedMod = raw.replace(/^module-/, '');
      if (findModule(strippedMod)) {
        return { module: findModule(strippedMod), useCase: null };
      }
      var cleanKey = raw.replace(/^case-/, '');
      if (cleanKey.indexOf('/') !== -1) {
        var slashParts = cleanKey.split('/');
        var bySlashM = findModule(slashParts[0]);
        var bySlashC =
          bySlashM && findCase(bySlashM.id, slashParts.slice(1).join('/'));
        if (bySlashC) return { module: bySlashM, useCase: bySlashC };
      }

      // moduleId 与 caseId 均可能含 '-'，按已知模块 id 前缀匹配
      for (var i = 0; i < modules.length; i++) {
        var mod = modules[i];
        var pfx = mod.id + '-';
        if (cleanKey.indexOf(pfx) !== 0) continue;
        var uc = findCase(mod.id, cleanKey.slice(pfx.length));
        if (uc) return { module: mod, useCase: uc };
      }
      return null;
    }

    function filterStatus(kind) {
      var list = [];
      layui.each(modules, function (_, m) {
        layui.each(m.cases, function (_, c) {
          if (c.state === kind) {
            list.push({ module: m, useCase: c, moduleId: m.id, caseId: c.id });
          }
        });
      });
      return list;
    }

    function summary() {
      var models = [];
      var total = 0,
        pass = 0,
        fail = 0,
        manual = 0;
      layui.each(modules, function (_, m) {
        layui.each(m.cases, function (_, c) {
          total++;
          if (c.state === 'pass') pass++;
          if (c.state === 'fail') fail++;
          if (c.manual) manual++;
          models.push({
            id: m.id + '/' + c.id,
            title: c.title,
            state: c.state,
            manual: c.manual,
            detail: c.detailText || ''
          });
        });
      });
      return {
        total: total,
        pass: pass,
        fail: fail,
        pending: total - pass - fail,
        markFired: MARK.slice(),
        manual: manual,
        cases: models
      };
    }

    function resetState() {
      generation++;
      if (opts.onInvalidate) opts.onInvalidate();
      MARK.length = 0;
      layui.each(modules, function (_, m) {
        layui.each(m.cases, function (_, c) {
          c.seqGen = (c.seqGen || 0) + 1;
          c.state = 'pending';
          c.detailText = '';
          c.detailItems = null;
        });
      });
      if (opts.onManualReset) opts.onManualReset();
    }

    function execCase(c) {
      var runGen = generation;
      var seq = (c.seqGen = (c.seqGen || 0) + 1);
      c.state = 'pending';
      c.detailText = '';
      c.detailItems = null;
      notifyState(opts, c);

      var out;
      if (c.manual && c.action) {
        try {
          c.action.handler(c.fixtureElem || null, c.ctx);
        } catch (actionErr) {
          out = markError(
            '交互触发异常：' + ((actionErr && actionErr.message) || actionErr)
          );
        }
      }
      if (!out) {
        try {
          out =
            c.fixtureElem ||
            c.setup ||
            c.fixture !== undefined ||
            c.run.length > 0
              ? c.run(c.fixtureElem || null, c.ctx)
              : c.run();
        } catch (err) {
          out = markError('断言执行异常：' + ((err && err.message) || err));
        }
      }
      var p =
        out && typeof out.then === 'function'
          ? out.then(normalizeResult, function (err) {
              return markError(
                '断言执行异常：' + ((err && err.message) || err)
              );
            })
          : Promise.resolve(normalizeResult(out));

      return new Promise(function (resolve) {
        p.then(
          function (res) {
            if (c.seqGen === seq && generation === runGen) {
              c.state = res.passed ? 'pass' : 'fail';
              c.detailText = res.detail || '';
              c.detailItems = res.items || null;
              notifyState(opts, c);
            }
            resolve(c.state);
          },
          function (err) {
            if (c.seqGen === seq && generation === runGen) {
              c.state = 'fail';
              c.detailText = String((err && err.message) || err);
              c.detailItems = [{ passed: false, detail: c.detailText }];
              notifyState(opts, c);
            }
            resolve(c.state);
          }
        );
      });
    }

    return {
      modules: modules,
      getGeneration: function () {
        return generation;
      },
      bumpRunGen: function () {
        generation++;
        if (opts.onInvalidate) opts.onInvalidate();
        return generation;
      },
      exec: execCase,
      resetState: resetState,
      summary: summary,
      findModule: findModule,
      findCase: findCase,
      findByHash: findByHash,
      filterStatus: filterStatus
    };
  }

  function notifyState(opts, c) {
    if (opts.onStateChange) opts.onStateChange(c, c._group || null);
  }
})(window);
