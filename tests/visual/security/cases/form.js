/**
 * XSS 安全测试 - form 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var $ = layui.$;
  var form = layui.form;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;
  var show = ctx.show;

  return [
    {
      id: 'form',
      title: 'form 表单',
      icon: 'layui-icon-form',
      desc:
        '开关在切换状态时同步更新文案，<code>title</code> 属性中的内容按纯文本写入，' +
        '与初始渲染的转义行为保持一致，避免通过状态切换触发 HTML 注入。',
      cases: [
        {
          id: 'switch-title-text',
          title: '开关切换时 title 中的 HTML 按纯文本渲染',
          anchors: ['form.js#checkbox', 'util.escape'],
          fixture:
            '<form class="layui-form" lay-filter="sec-form-switch"></form>',
          setup: function (fx) {
            fx.find('form').append(
              $(
                '<input type="checkbox" name="secSwitch" lay-skin="switch">'
              ).attr('title', PAYLOAD.text + '|关闭')
            );
            form.render('checkbox', 'sec-form-switch');
          },
          run: function (fx) {
            var root = fx[0];
            var input = root.querySelector('input[name="secSwitch"]');
            var switchElem = root.querySelector('.layui-form-switch');
            var titleElem = switchElem.querySelector('div');

            // 先还原为未选中状态，保证重复运行时用例结果稳定
            input.checked = false;
            var initialText = titleElem.textContent.trim();
            switchElem.click();

            var toggledText = titleElem.textContent.trim();
            var injected = titleElem.querySelectorAll('img').length;

            // 切回未选中状态，恢复初始文案
            switchElem.click();

            return judge([
              assert.truthy(
                initialText === '关闭',
                '初始文案：期望 "关闭"，实际 ' + show(initialText)
              ),
              assert.truthy(
                toggledText === PAYLOAD.text,
                '切换后文案：期望 ' +
                  show(PAYLOAD.text) +
                  '，实际 ' +
                  show(toggledText)
              ),
              assert.truthy(
                injected === 0,
                '开关文案内 img 数量：期望 0，实际 ' + injected
              ),
              assert.text(root, '.layui-form-switch div', '关闭')
            ]);
          }
        },
        {
          id: 'switch-title-entity',
          title: '开关切换时标题中的 & 与尖括号按字面显示',
          anchors: ['form.js#checkbox', 'util.escape'],
          fixture:
            '<form class="layui-form" lay-filter="sec-form-switch-entity">' +
            '<input type="checkbox" name="secSwitchEntity" lay-skin="switch" title="A &amp; B &lt;C&gt;|OFF">' +
            '</form>',
          setup: function (fx) {
            form.render('checkbox', 'sec-form-switch-entity');
          },
          run: function (fx) {
            var root = fx[0];
            var input = root.querySelector('input[name="secSwitchEntity"]');
            var switchElem = root.querySelector('.layui-form-switch');

            input.checked = false;
            switchElem.click();
            var checkedText = switchElem
              .querySelector('div')
              .textContent.trim();

            switchElem.click();

            return judge([
              assert.truthy(
                checkedText === 'A & B <C>',
                '切换后文案：期望 ' +
                  show('A & B <C>') +
                  '，实际 ' +
                  show(checkedText)
              ),
              assert.none(root, '.layui-form-switch div *'),
              assert.text(root, '.layui-form-switch div', 'OFF')
            ]);
          }
        }
      ]
    }
  ];
});
