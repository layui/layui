/**
 * 缺陷修复回归测试 - lay 基础工具
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var $ = layui.$;
  var lay = layui.lay;
  var assert = h.assert;
  var judge = h.judge;

  return [
    {
      id: 'lay',
      title: 'lay 基础工具',
      icon: 'layui-icon-fonts-code',
      desc: 'lay 基础方法（深合并 extend、onClickOutside 等）回归保护。',
      cases: [
        {
          id: 'extend-proto-pollution',
          title: 'extend 拦截 __proto__ 原型污染',
          anchors: ['lay.js#extend'],
          run: function () {
            // JSON 反序列化可产生名为 __proto__ 的自有属性，是经典污染入口
            var payload = JSON.parse(
              '{"__proto__":{"polluted":"xss"},' +
                '"constructor":{"prototype":{"polluted":"xss"}}}'
            );
            var merged = lay.extend({}, payload);
            function Victim() {}
            return judge([
              assert.truthy(
                {}.polluted === undefined,
                'Object.prototype 未被污染'
              ),
              assert.truthy(
                merged.polluted === undefined,
                '__proto__ 键未写入目标原型链'
              ),
              assert.truthy(
                Victim.prototype.polluted === undefined,
                'constructor.prototype 链未被污染'
              ),
              assert.truthy(
                merged.constructor &&
                  merged.constructor.prototype &&
                  merged.constructor.prototype.polluted === 'xss',
                'constructor 键仍按普通键正常合并（向下兼容）'
              )
            ]);
          }
        },
        {
          id: 'extend-normal-merge',
          title: 'extend 拦截污染键后普通键合并不受影响',
          anchors: ['lay.js#extend'],
          run: function () {
            var merged = lay.extend(
              { a: 1, nested: { x: 1 } },
              { b: 2, nested: { y: 2 } }
            );
            return judge([
              assert.truthy(merged.a === 1 && merged.b === 2, '顶层键正常合并'),
              assert.truthy(
                merged.nested.x === 1 && merged.nested.y === 2,
                '嵌套对象正常深合并'
              )
            ]);
          }
        },
        {
          id: 'click-outside-ignore-multi',
          title: 'onClickOutside 的 ignore 多个选择器均生效',
          anchors: ['lay.js#onClickOutside'],
          run: function () {
            // ignore 遍历的内层索引需与选择器匹配结果对应，否则非首个选择器会被漏判
            var box = $(
              '<div style="position:fixed;left:-9999px;top:0"></div>'
            );
            var target = document.createElement('div');
            var ig1 = document.createElement('div');
            var ig2a = document.createElement('div');
            var ig2b = document.createElement('div');
            var other = document.createElement('div');
            ig1.className = 'frt-ig-1';
            ig2a.className = 'frt-ig-2';
            ig2b.className = 'frt-ig-2';
            other.className = 'frt-other';
            box.append(target, ig1, ig2a, ig2b, other);
            $('body').append(box);

            var fired = 0;
            var stop = lay.onClickOutside(
              target,
              function () {
                fired++;
              },
              { event: 'click', ignore: ['.frt-ig-1', '.frt-ig-2'] }
            );

            var fire = function (el) {
              var event = document.createEvent('MouseEvents');
              event.initEvent('click', true, true);
              el.dispatchEvent(event);
            };

            fire(ig1);
            fire(ig2a);
            fire(ig2b);
            var ignoredCount = fired;
            fire(other);
            var normalCount = fired;

            typeof stop === 'function' && stop();
            box.remove();

            return judge([
              assert.truthy(ignoredCount === 0, 'ignore 命中的元素不触发回调'),
              assert.truthy(normalCount === 1, '非 ignore 元素正常触发回调')
            ]);
          }
        }
      ]
    }
  ];
});
