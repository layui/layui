/**
 * 缺陷修复回归测试 - util 实用模块
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var assert = h.assert;
  var judge = h.judge;

  return [
    {
      id: 'util',
      title: 'util 实用模块',
      icon: 'layui-icon-util',
      desc: 'util 模块（openWin 新窗口等）实用方法回归保护。',
      cases: [
        {
          id: 'open-win-blocked',
          title: '弹窗被拦截时不抛错',
          anchors: ['util.js#openWin'],
          run: function () {
            var open = window.open;
            var calls = 0;
            try {
              window.open = function () {
                calls++;
                return null;
              };
              layui.util.openWin({ content: '<p>test</p>' });
              return judge([
                assert.truthy(calls === 1, '尝试打开窗口且未抛错')
              ]);
            } finally {
              window.open = open;
            }
          }
        },
        {
          id: 'open-win-content',
          title: '正常窗口写入内容且 url 模式优先',
          anchors: ['util.js#openWin'],
          run: function () {
            var open = window.open;
            var doc = {
              opened: 0,
              written: [],
              closed: 0,
              open: function () {
                doc.opened++;
              },
              write: function (html) {
                doc.written.push(html);
              },
              close: function () {
                doc.closed++;
              }
            };
            try {
              window.open = function () {
                return { document: doc };
              };
              layui.util.openWin({ content: '<p>hello</p>' });
              layui.util.openWin({
                url: '/target.html',
                content: '<p>ignore</p>'
              });
              return judge([
                assert.truthy(
                  doc.opened === 1 && doc.closed === 1,
                  '正常窗口执行 document.open 与 close 各一次'
                ),
                assert.truthy(
                  doc.written.length === 1 && doc.written[0] === '<p>hello</p>',
                  '仅写入 content 内容，url 模式不写 content'
                )
              ]);
            } finally {
              window.open = open;
            }
          }
        }
      ]
    }
  ];
});
