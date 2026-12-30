/**
 * XSS 安全测试 - table 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var i18n = layui.i18n;
  var table = layui.table;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;

  return [
    {
      id: 'table',
      title: 'table 表格',
      icon: 'layui-icon-table',
      desc:
        '空数据与请求异常文案经由 <code>errorView</code> 渲染，' +
        'i18n 默认文案不应被二次编码。',
      cases: [
        {
          id: 'error-view-text',
          title: '空数据文案中的 HTML 按纯文本渲染',
          anchors: ['table.js#errorView', 'options.text.none'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'username', title: '用户名' }]],
              data: [],
              text: { none: PAYLOAD.text }
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-none', PAYLOAD.text),
              assert.none(root, '.layui-none img')
            ]);
          }
        },
        {
          id: 'error-view-entity',
          title: '文案中的实体与标签保持字面显示',
          anchors: ['table.js#errorView'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'username', title: '用户名' }]],
              data: [],
              text: { none: '空态 A &amp; B <b>加粗</b>' }
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-none', '空态 A &amp; B <b>加粗</b>'),
              assert.none(root, '.layui-none b')
            ]);
          }
        },
        {
          id: 'error-view-i18n',
          title: 'i18n 空态文案不重复编码',
          anchors: ['table.js#options.text', 'i18n.js#translate'],
          fixture: '<table></table>',
          setup: function (fx, ctx) {
            fx.attr('data-ready', '1');
            ctx.caseState = {};
          },
          run: function (fx, ctx) {
            var messages = i18n.config.messages['zh-CN'];
            var original = messages.table.noData;
            messages.table.noData = '表格空态 & <table>';
            i18n.set({ locale: 'zh-CN' });
            var host = ctx.fixtureOnce();
            try {
              table.render({
                elem: host.find('table')[0],
                cols: [[{ field: 'username', title: '用户名' }]],
                data: []
              });
            } finally {
              messages.table.noData = original;
              i18n.set({ locale: 'zh-CN' });
            }
            return judge([
              assert.text(host[0], '.layui-none', '表格空态 & <table>')
            ]);
          }
        },
        {
          id: 'ajax-status-msg',
          title: '接口错误 msg 按纯文本渲染',
          anchors: ['table.js#errorView', 'response.msgName'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'username', title: '用户名' }]],
              ajax: function (options) {
                // 模拟状态码不符：应走 errorView(res[msgName])
                options.success({
                  code: 1,
                  msg: PAYLOAD.text,
                  count: 0,
                  data: []
                });
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-none', PAYLOAD.text),
              assert.none(root, '.layui-none img')
            ]);
          }
        },
        {
          id: 'xhr-error-i18n',
          title: '请求异常文案中的 msg 不重复编码',
          anchors: ['table.js#errorView', 'i18n.js#translate'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'username', title: '用户名' }]],
              ajax: function (options) {
                // 模拟请求失败：应走 errorView(i18n.$t('table.xhrError'))
                options.error({ status: 500 }, '<b>timeout</b> & retry');
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(
                root,
                '.layui-none',
                '请求异常，错误提示：<b>timeout</b> & retry'
              ),
              assert.none(root, '.layui-none b')
            ]);
          }
        },
        {
          id: 'total-row-injection',
          title: '服务端合计值（totalRow）中的 HTML 按纯文本渲染',
          anchors: ['table.js#renderTotal', 'response.totalRowName'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'score', title: '分数', totalRow: true }]],
              totalRow: true,
              ajax: function (options) {
                // 模拟服务端返回预计算合计值（文档化用法）
                options.success({
                  code: 0,
                  msg: '',
                  count: 1,
                  data: [{ score: 88 }],
                  totalRow: { score: PAYLOAD.text }
                });
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(
                root,
                '.layui-table-total tbody td .layui-table-cell',
                PAYLOAD.text
              ),
              assert.none(root, '.layui-table-total img')
            ]);
          }
        },
        {
          id: 'total-row-escape-off',
          title: '列级 escape 为 false 时服务端合计按原文渲染',
          anchors: ['table.js#renderTotal', 'options.cols.escape'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [
                [
                  {
                    field: 'score',
                    title: '分数',
                    totalRow: true,
                    escape: false
                  }
                ]
              ],
              totalRow: true,
              ajax: function (options) {
                // escape 关闭是文档化的信任入口，HTML 应按原文输出
                options.success({
                  code: 0,
                  msg: '',
                  count: 1,
                  data: [{ score: 88 }],
                  totalRow: {
                    score: '<b class="sec-total-raw">HTML</b>'
                  }
                });
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.count(root, '.layui-table-total b.sec-total-raw', 1)
            ]);
          }
        },
        {
          id: 'total-row-zero',
          title: '服务端合计值为 0 时按 0 输出而非回退前端合计',
          anchors: ['table.js#renderTotal', 'response.totalRowName'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'score', title: '分数', totalRow: true }]],
              totalRow: true,
              ajax: function (options) {
                // 服务端显式合计 0：不得回退到前端自动合计（3 + 5）
                options.success({
                  code: 0,
                  msg: '',
                  count: 2,
                  data: [{ score: 3 }, { score: 5 }],
                  totalRow: { score: 0 }
                });
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(
                root,
                '.layui-table-total tbody td .layui-table-cell',
                '0'
              )
            ]);
          }
        },
        {
          id: 'total-row-template-zero',
          title: '合计模板中后端返回的 0 不回退前端合计',
          anchors: ['table.js#renderTotal', 'cols.totalRow'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [
                [
                  {
                    field: 'score',
                    title: '分数',
                    totalRow: '{{= d.TOTAL_NUMS }} 分'
                  }
                ]
              ],
              totalRow: true,
              ajax: function (options) {
                // totalRow 模板路径与直接渲染路径的 null 检查保持一致
                options.success({
                  code: 0,
                  msg: '',
                  count: 2,
                  data: [{ score: 3 }, { score: 5 }],
                  totalRow: { score: 0 }
                });
              },
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(
                root,
                '.layui-table-total tbody td .layui-table-cell',
                '0 分'
              )
            ]);
          }
        },
        {
          id: 'th-title-attr-escape',
          title: '表头 title 中的双引号不逃逸 title 属性',
          anchors: ['table.js#parseHtmlText', 'cols.title'],
          fixture: '<table></table>',
          setup: function (fx) {
            table.render({
              elem: fx.find('table')[0],
              cols: [[{ field: 'username', title: '用户名" data-xss="1' }]],
              data: []
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.attr(
                root,
                '.layui-table-header th[data-field="username"]',
                'data-xss',
                null
              ),
              assert.attr(
                root,
                '.layui-table-header th[data-field="username"]',
                'title',
                '用户名" data-xss="1'
              )
            ]);
          }
        }
      ]
    }
  ];
});
