/**
 * XSS 安全测试 - transfer 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var i18n = layui.i18n;
  var transfer = layui.transfer;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;
  var show = ctx.show;

  return [
    {
      id: 'transfer',
      title: 'transfer 穿梭框',
      icon: 'layui-icon-component',
      layout: 'roomy',
      desc:
        '数据项 <code>title</code> / <code>value</code> 会写入 checkbox 属性；' +
        '空数据与搜索无匹配文案经由 <code>noneView</code> 渲染。',
      cases: [
        {
          id: 'attribute-breakout',
          title: 'title/value 无法逃逸引号注入元素',
          anchors: ['transfer.js#renderData'],
          fixture: '<div></div>',
          setup: function (fx) {
            transfer.render({
              id: 'sec-transfer-attr-inst',
              elem: fx[0],
              width: 200,
              height: 190,
              data: [
                { title: PAYLOAD.attr, value: PAYLOAD.attr },
                { title: PAYLOAD.attrSingle, value: 'single' }
              ]
            });
          },
          run: function (fx) {
            var root = fx[0];
            var checkboxes = root.querySelectorAll(
              '.layui-transfer-data input[type="checkbox"]'
            );
            var labels = root.querySelectorAll(
              '.layui-transfer-data .layui-form-checkbox div'
            );
            return judge([
              assert.truthy(
                checkboxes.length === 2,
                '数据项 checkbox 数量：期望 2，实际 ' + checkboxes.length
              ),
              assert.truthy(
                checkboxes[0] &&
                  checkboxes[0].title === PAYLOAD.attr &&
                  checkboxes[0].value === PAYLOAD.attr,
                'title/value 应保留载荷原文'
              ),
              assert.truthy(
                labels[0] && labels[0].textContent === PAYLOAD.attr,
                '标签文本应显示载荷原文：' +
                  show(labels[0] && labels[0].textContent)
              ),
              assert.truthy(
                labels[1] && labels[1].textContent === PAYLOAD.attrSingle,
                '单引号载荷标签文本应显示原文'
              ),
              assert.none(root, 'img'),
              assert.none(root, '[data-xss]')
            ]);
          }
        },
        {
          id: 'entity-not-double-encoded',
          title: '正常标题中的 & 与尖括号不重复编码',
          anchors: ['transfer.js#renderData'],
          fixture: '<div></div>',
          setup: function (fx) {
            transfer.render({
              id: 'sec-transfer-entity-inst',
              elem: fx[0],
              width: 200,
              height: 190,
              data: [{ title: '李白 & <杜甫>', value: 'poet' }]
            });
          },
          run: function (fx) {
            var root = fx[0];
            var input = root.querySelector(
              '.layui-transfer-data input[type="checkbox"]'
            );
            return judge([
              assert.truthy(
                input && input.title === '李白 & <杜甫>',
                'title 属性应保留原文：' + show(input && input.title)
              ),
              assert.text(
                root,
                '.layui-transfer-data .layui-form-checkbox div',
                '李白 & <杜甫>'
              ),
              assert.none(root, '.layui-transfer-data b')
            ]);
          }
        },
        {
          id: 'none-view-text',
          title: '空数据文案按纯文本渲染',
          anchors: ['transfer.js#noneView', 'options.text.none'],
          fixture: '<div></div>',
          setup: function (fx) {
            transfer.render({
              id: 'sec-transfer-none-inst',
              elem: fx[0],
              width: 200,
              height: 150,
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
          id: 'none-view-i18n',
          title: 'i18n 空数据文案不重复编码',
          anchors: ['transfer.js#beforeRender', 'i18n.js#translate'],
          fixture: '<div></div>',
          run: function (fx, ctx) {
            var messages = i18n.config.messages['zh-CN'];
            var original = messages.transfer.noData;
            messages.transfer.noData = '穿梭框空态 & <transfer>';
            i18n.set({ locale: 'zh-CN' });
            var host = ctx.fixtureOnce();
            try {
              transfer.render({
                id: 'sec-transfer-i18n-inst',
                elem: host[0],
                width: 200,
                height: 150,
                data: []
              });
            } finally {
              messages.transfer.noData = original;
              i18n.set({ locale: 'zh-CN' });
            }
            return judge([
              assert.text(host[0], '.layui-none', '穿梭框空态 & <transfer>')
            ]);
          }
        },
        {
          id: 'search-none-text',
          title: '搜索无匹配文案按纯文本渲染',
          anchors: ['transfer.js#noneView', 'options.text.searchNone'],
          fixture: '<div></div>',
          setup: function (fx) {
            transfer.render({
              id: 'sec-transfer-search-inst',
              elem: fx[0],
              width: 200,
              height: 190,
              showSearch: true,
              data: [{ title: '正常数据', value: 'normal' }],
              text: { searchNone: PAYLOAD.text }
            });
          },
          action: {
            title: '输入不匹配关键词',
            handler: function (fx) {
              var input = fx.find('.layui-transfer-search input')[0];
              input.value = '__no_match__';
              input.dispatchEvent(
                new KeyboardEvent('keyup', {
                  bubbles: true,
                  key: 'Enter'
                })
              );
            }
          },
          run: function (fx) {
            var root = fx[0];
            return judge([
              assert.text(root, '.layui-none', PAYLOAD.text),
              assert.none(root, '.layui-none img')
            ]);
          }
        }
      ]
    }
  ];
});
