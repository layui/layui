/**
 * XSS 安全测试 - progress 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var $ = layui.$;
  var progress = layui.progress;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;
  var show = ctx.show;

  return [
    {
      id: 'progress',
      title: 'progress 进度条',
      icon: 'layui-icon-loading',
      desc:
        '<code>lay-percent</code> 的分数写法仅按数字除法解析，不做动态表达式求值；' +
        '进度值文本（<code>lay-showpercent</code>）按纯文本写入。' +
        '注：showpercent 的文本写入发生在渲染后 350ms 的延时器内，' +
        '由异步用例覆盖。',
      cases: [
        {
          id: 'progress-eval-blocked',
          title: 'lay-percent 的分数形态表达式不被求值',
          anchors: ['progress.js#getPercentValue', 'lay-percent'],
          fixture: '<div></div>',
          setup: function (fx) {
            var wrap = $(
              '<div class="layui-progress" lay-filter="sec-progress-eval"></div>'
            );
            wrap
              .append(
                $('<div class="layui-progress-bar"></div>').attr(
                  'lay-percent',
                  PAYLOAD.evalExpr
                )
              )
              .appendTo(fx);
            progress.render({
              id: 'sec-progress-eval-inst',
              elem: wrap[0]
            });
          },
          run: function (fx) {
            var root = fx[0];
            var width = root.querySelector('.layui-progress-bar').style.width;
            return judge([
              assert.truthy(
                window.__layuiXssFired.indexOf('eval') === -1,
                'lay-percent 不应被当作表达式执行'
              ),
              assert.truthy(
                width !== '100%',
                '宽度不应为表达式求值结果，实际：' + show(width)
              )
            ]);
          }
        },
        {
          id: 'progress-setvalue-safe',
          title: 'setValue 传入分数形态表达式不被求值且原样写回',
          anchors: ['progress.js#setValue', 'lay-percent'],
          fixture: '<div></div>',
          setup: function (fx) {
            var wrap = $(
              '<div class="layui-progress" lay-filter="sec-progress-sv"></div>'
            );
            wrap
              .append(
                $('<div class="layui-progress-bar"></div>').attr(
                  'lay-percent',
                  '0%'
                )
              )
              .appendTo(fx);
            progress.render({
              id: 'sec-progress-sv-inst',
              elem: wrap[0]
            });
            progress.setValue('sec-progress-sv', PAYLOAD.evalExpr);
          },
          run: function (fx) {
            var root = fx[0];
            var width = root.querySelector('.layui-progress-bar').style.width;
            return judge([
              assert.truthy(
                window.__layuiXssFired.indexOf('eval') === -1,
                'setValue 的 percent 不应被当作表达式执行'
              ),
              assert.attr(
                root,
                '.layui-progress-bar',
                'lay-percent',
                PAYLOAD.evalExpr
              ),
              assert.truthy(
                width !== '100%',
                '宽度不应为表达式求值结果，实际：' + show(width)
              )
            ]);
          }
        },
        {
          id: 'progress-showpercent-text',
          title: 'showpercent 进度值文本按纯文本写入',
          anchors: ['progress.js#render', 'lay-showpercent'],
          fixture: '<div></div>',
          setup: function (fx) {
            // lay-showpercent 需置于进度条容器上（组件从容器读取该属性）
            var wrap = $(
              '<div class="layui-progress" lay-filter="sec-progress-text"></div>'
            ).attr('lay-showpercent', 'true');
            wrap
              .append(
                $('<div class="layui-progress-bar"></div>').attr(
                  'lay-percent',
                  PAYLOAD.text
                )
              )
              .appendTo(fx);
            progress.render({
              id: 'sec-progress-text-inst',
              elem: wrap[0]
            });
          },
          run: function (fx) {
            // showpercent 文本在渲染后 350ms 的延时器内写入，需异步等待
            return new Promise(function (resolve) {
              setTimeout(function () {
                var root = fx[0];
                resolve(
                  judge([
                    assert.text(root, '.layui-progress-text', PAYLOAD.text),
                    assert.none(root, '.layui-progress-text img')
                  ])
                );
              }, 400);
            });
          }
        }
      ]
    }
  ];
});
