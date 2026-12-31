/**
 * XSS 安全测试 - tree 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var i18n = layui.i18n;
  var lay = layui.lay;
  var tree = layui.tree;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;
  var show = ctx.show;
  var HREF_VECTORS = ctx.HREF_VECTORS;

  return [
    {
      id: 'tree',
      title: 'tree 树组件',
      icon: 'layui-icon-share',
      desc:
        '节点 <code>title</code> / <code>id</code> / <code>field</code> 写入文本与属性，' +
        '<code>href</code> 经 scheme 白名单校验；空态、编辑回调与删除确认同样做编码处理。',
      cases: [
        {
          id: 'attribute-breakout',
          title: 'id/field/title 无法逃逸属性与文本',
          anchors: ['tree.js#tree'],
          wide: true,
          fixture: '<div></div>',
          setup: function (fx) {
            tree.render({
              id: 'sec-tree-attr-inst',
              elem: fx[0],
              showCheckbox: true,
              data: [
                {
                  id: 'node" data-xss="1',
                  field: 'name" data-xss="2',
                  title: PAYLOAD.attr
                },
                // 未显式提供 field 时，name 回退为 layuiTreeCheck_ + id
                { id: 'fallback" data-xss="3', title: '回退字段名节点' }
              ]
            });
          },
          run: function (fx) {
            var root = fx[0];
            var sets = root.querySelectorAll('.layui-tree-set');
            var checks = root.querySelectorAll('input[same="layuiTreeCheck"]');
            return judge([
              assert.truthy(
                sets[0] &&
                  sets[0].getAttribute('data-id') === 'node" data-xss="1',
                'data-id 应保留载荷原文：' +
                  show(sets[0] && sets[0].getAttribute('data-id'))
              ),
              assert.truthy(
                checks[0] &&
                  checks[0].name === 'name" data-xss="2' &&
                  checks[0].value === 'node" data-xss="1',
                'checkbox name/value 应保留载荷原文'
              ),
              assert.truthy(
                checks[1] &&
                  checks[1].name === 'layuiTreeCheck_fallback" data-xss="3',
                'field 缺省时的回退 name 应被编码：' +
                  show(checks[1] && checks[1].name)
              ),
              assert.text(
                root,
                '.layui-tree-set:first-child .layui-tree-txt',
                PAYLOAD.attr
              ),
              assert.none(root, 'img'),
              assert.none(root, '[data-xss]')
            ]);
          }
        },
        {
          id: 'href-scheme-whitelist',
          title: '危险 scheme 降级为文本，安全链接保留',
          anchors: ['lay.js#isSafeUrl', 'tree.js#tree'],
          wide: true,
          fixture: '<div></div>',
          setup: function (fx) {
            tree.render({
              id: 'sec-tree-href-inst',
              elem: fx[0],
              isJump: true,
              data: (function () {
                var data = [];
                layui.each(HREF_VECTORS, function (index, vector) {
                  data.push({
                    id: index + 1,
                    title: vector.title,
                    href: vector.href
                  });
                });
                return data;
              })()
            });
          },
          run: function (fx) {
            var root = fx[0];
            var allowedCount = 0;
            var blockedCount = 0;
            var results = [
              assert.truthy(
                root.querySelectorAll('.layui-tree-set').length ===
                  HREF_VECTORS.length,
                '节点数量：期望 ' +
                  HREF_VECTORS.length +
                  '，实际 ' +
                  root.querySelectorAll('.layui-tree-set').length
              )
            ];

            layui.each(HREF_VECTORS, function (index, vector) {
              var set = root.querySelector(
                '.layui-tree-set[data-id="' + (index + 1) + '"]'
              );
              var node = set ? set.querySelector('.layui-tree-txt') : null;
              var expectTag = vector.allowed ? 'A' : 'SPAN';
              var expectHref = vector.allowed ? vector.href : null;
              var actualTag = node ? node.tagName : null;
              var actualHref = node ? node.getAttribute('href') : null;
              var actualAllowed = lay.isSafeUrl(vector.href);

              if (vector.allowed) allowedCount += 1;
              else blockedCount += 1;

              results.push(
                assert.truthy(
                  actualAllowed === vector.allowed,
                  vector.title +
                    '：lay.isSafeUrl 期望 ' +
                    vector.allowed +
                    '，实际 ' +
                    actualAllowed
                )
              );
              results.push(
                assert.truthy(
                  actualTag === expectTag,
                  vector.title +
                    '：元素应为 <' +
                    expectTag.toLowerCase() +
                    '>，实际 ' +
                    (actualTag ? '<' + actualTag.toLowerCase() + '>' : '未渲染')
                )
              );
              results.push(
                assert.truthy(
                  actualHref === expectHref,
                  vector.title +
                    '：href 期望 ' +
                    show(expectHref) +
                    '，实际 ' +
                    show(actualHref)
                )
              );
            });

            var dangerousLinks = [];
            Array.prototype.forEach.call(
              root.querySelectorAll('a[href]'),
              function (link) {
                if (/^(javascript|data|vbscript):$/i.test(link.protocol)) {
                  dangerousLinks.push(link.getAttribute('href'));
                }
              }
            );

            results.push(
              assert.count(root, 'a.layui-tree-txt', allowedCount),
              assert.count(root, '.layui-tree-txt:not(a)', blockedCount),
              assert.count(root, 'a[href^="javascript:"]', 0),
              assert.count(root, 'a[href^="data:"]', 0),
              assert.count(root, 'a[href^="vbscript:"]', 0),
              assert.truthy(
                dangerousLinks.length === 0,
                '不应生成危险协议链接，实际 ' + show(dangerousLinks)
              )
            );

            return judge(results);
          }
        },
        {
          id: 'none-view-text',
          title: '空态文案按纯文本渲染',
          anchors: ['tree.js#render', 'options.text.none'],
          fixture: '<div></div>',
          setup: function (fx) {
            tree.render({
              id: 'sec-tree-none-inst',
              elem: fx[0],
              data: [],
              text: { none: PAYLOAD.text }
            });
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-tree-emptyText', PAYLOAD.text),
              assert.none(root, '.layui-tree-emptyText img')
            ]);
          }
        },
        {
          id: 'none-view-i18n',
          title: 'i18n 空态与默认节点名不重复编码',
          anchors: ['tree.js#beforeRender', 'i18n.js#translate'],
          fixture: '<div></div>',
          run: function (fx, ctx) {
            var messages = i18n.config.messages['zh-CN'];
            var originalNone = messages.tree.noData;
            var originalName = messages.tree.defaultNodeName;
            messages.tree.noData = '树空态 & <tree>';
            messages.tree.defaultNodeName = '未命名 & <name>';
            i18n.set({ locale: 'zh-CN' });
            var emptyHost = ctx.fixtureOnce('empty');
            var defaultHost = ctx.fixtureOnce('default');
            try {
              tree.render({
                id: 'sec-tree-i18n-empty-inst',
                elem: emptyHost[0],
                data: []
              });
              tree.render({
                id: 'sec-tree-i18n-default-inst',
                elem: defaultHost[0],
                data: [{ id: 1 }]
              });
            } finally {
              messages.tree.noData = originalNone;
              messages.tree.defaultNodeName = originalName;
              i18n.set({ locale: 'zh-CN' });
            }
            return judge([
              assert.text(
                emptyHost[0],
                '.layui-tree-emptyText',
                '树空态 & <tree>'
              ),
              assert.text(defaultHost[0], '.layui-tree-txt', '未命名 & <name>'),
              assert.none(defaultHost[0], 'name')
            ]);
          }
        },
        {
          id: 'edit-roundtrip',
          title: '节点重命名往返不产生双重编码',
          anchors: ['tree.js#operate', 'lay.unescape'],
          fixture: '<div></div>',
          setup: function (fx, ctx) {
            ctx.lastOperate = null;
            tree.render({
              id: 'sec-tree-edit-inst',
              elem: fx[0],
              edit: ['update'],
              data: [{ id: 'edit', title: '原始节点' }],
              operate: function (obj) {
                ctx.lastOperate = obj;
              }
            });
          },
          action: {
            title: '模拟重命名为 A & B <c>',
            handler: function (fx) {
              fx.find('[data-type="update"]').trigger('click');
              var input = fx.find('.layui-tree-editInput');
              input.val('A & B <c>');
              input.trigger('blur');
            }
          },
          run: function (fx, ctx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-tree-txt', 'A & B <c>'),
              assert.none(root, '.layui-tree-txt c'),
              assert.truthy(
                ctx.lastOperate &&
                  ctx.lastOperate.data &&
                  ctx.lastOperate.data.title === 'A & B <c>',
                'operate 回调应返回原始文本而非实体：' +
                  show(
                    ctx.lastOperate &&
                      ctx.lastOperate.data &&
                      ctx.lastOperate.data.title
                  )
              )
            ]);
          }
        },
        {
          id: 'delete-confirm-entity',
          title: '删除确认保留字面实体文本',
          anchors: ['tree.js#operate', 'i18n.js#translate'],
          fixture: '<div></div>',
          setup: function (fx) {
            tree.render({
              id: 'sec-tree-del-inst',
              elem: fx[0],
              edit: ['del'],
              data: [{ id: 'del', title: 'A &lt; B' }]
            });
          },
          action: {
            title: '打开删除确认弹窗',
            handler: function (fx) {
              fx.find('[data-type="del"]').trigger('click');
            }
          },
          run: function () {
            var dialog = document.querySelector(
              '.layui-layer-dialog .layui-layer-content'
            );
            var text = dialog ? dialog.textContent : '';
            return judge([
              assert.truthy(
                text.indexOf('A &lt; B') !== -1,
                '确认文案应包含字面实体 "A &lt; B"，实际：' + show(text)
              ),
              assert.truthy(
                text.indexOf('A < B') === -1,
                '确认文案不应出现被解码后的 "A < B"'
              )
            ]);
          }
        }
      ]
    }
  ];
});
