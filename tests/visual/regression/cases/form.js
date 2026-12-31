/**
 * 缺陷修复回归测试 - form 表单
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var $ = layui.$;
  var layer = layui.layer;
  var form = layui.form;
  var assert = h.assert;
  var judge = h.judge;
  var wait = h.wait;
  var queueLayerCase = h.queueLayerCase;

  function probeFormValidation(html, options) {
    options = options || {};
    return queueLayerCase(function () {
      var box = $('<div class="vt-live-fixture"></div>');
      var tag = $(
        '<div class="vt-live-fixture-tag">测试夹具 · 表单校验执行中</div>'
      );
      var viewport = $('<div class="vt-live-fixture-viewport"></div>');
      box.append(tag, viewport);
      var formElem = $('<div class="layui-form"></div>');
      var scrollElem = viewport;
      var target, visibleTarget, tabindex, valid;
      var fields = [];
      var changeCount = 0;
      var focusCalls = 0;
      var scrollCalls = 0;
      var initiallyFocused = false;

      function cleanup(result) {
        layer.closeAll('dialog');
        layer.closeAll('tips');
        box.remove();
        return result;
      }

      return Promise.resolve()
        .then(function () {
          if (options.nested) {
            scrollElem = $('<div style="height:120px;overflow:auto"></div>');
            viewport.append(
              '<div style="height:240px"></div>',
              scrollElem,
              '<div style="height:240px"></div>'
            );
          }
          formElem.append(
            '<div style="height:320px"></div>',
            html,
            '<div style="height:320px"></div>'
          );
          scrollElem.append(formElem);
          $('body').append(box);
          form.render(formElem);
          form.verify({
            frtLocate: function () {
              return '请选择一个选项';
            },
            frtPass: function () {}
          });

          target = formElem.find('[lay-verify]').eq(0);
          visibleTarget = options.visible
            ? formElem.find(options.visible).eq(0)
            : target;
          tabindex = target.attr('tabindex');
          formElem.find('input, select, textarea').each(function () {
            fields.push({
              elem: this,
              value: JSON.stringify($(this).val()),
              checked: this.checked
            });
          });
          formElem.on('change', function () {
            changeCount++;
          });
          var node = visibleTarget[0];
          if (options.alreadyFocused) {
            node.focus();
            initiallyFocused = node.ownerDocument.activeElement === node;
            scrollElem.scrollTop(0);
          }
          var nativeFocus = node.focus;
          var nativeScroll = node.scrollIntoView;
          node.focus = function () {
            focusCalls++;
            return nativeFocus.apply(this, arguments);
          };
          node.scrollIntoView = function () {
            scrollCalls++;
            return nativeScroll.apply(this, arguments);
          };
          valid = form.validate(target);
          return wait(80);
        })
        .then(function () {
          var rect = visibleTarget[0].getBoundingClientRect();
          var bounds = scrollElem[0].getBoundingClientRect();
          var unchanged = fields.every(function (field) {
            return (
              field.elem.checked === field.checked &&
              JSON.stringify($(field.elem).val()) === field.value
            );
          });
          var results = [
            assert.truthy(valid === !!options.pass, '校验返回值正确'),
            assert.truthy(
              target.hasClass('layui-form-danger') === !options.pass,
              '警示样式正确'
            ),
            assert.truthy(
              options.pass
                ? scrollElem.scrollTop() === 0
                : scrollElem.scrollTop() > 0 &&
                    rect.top >= bounds.top - 1 &&
                    rect.bottom <= bounds.bottom + 1,
              options.pass ? '校验通过不滚动' : '失败项进入滚动区域可视范围'
            ),
            assert.truthy(
              unchanged && changeCount === 0,
              '定位不改变任何控件的值、选中状态或触发 change'
            ),
            assert.truthy(
              target.attr('tabindex') === tabindex,
              '不添加或改写 tabindex'
            )
          ];
          if (options.focus) {
            results.push(
              assert.truthy(
                document.activeElement === formElem.find(options.focus)[0],
                '原生输入控件获得焦点'
              )
            );
          }
          if (options.alreadyFocused) {
            results.push(
              assert.truthy(initiallyFocused, '验证前目标已聚焦且被滚出视口')
            );
          }
          if (options.focusCalls !== undefined) {
            results.push(
              assert.truthy(
                focusCalls === options.focusCalls,
                '程序性聚焦调用次数正确'
              )
            );
          }
          if (options.scrollCalls !== undefined) {
            results.push(
              assert.truthy(
                scrollCalls === options.scrollCalls,
                '显式滚动调用次数正确'
              )
            );
          }
          if (options.nested) {
            var outerBounds = viewport[0].getBoundingClientRect();
            results.push(
              assert.truthy(
                viewport.scrollTop() > 0 &&
                  rect.top >= outerBounds.top - 1 &&
                  rect.bottom <= outerBounds.bottom + 1,
                '嵌套外层滚动区域也可定位'
              )
            );
          }
          return judge(results);
        })
        .then(cleanup, function (error) {
          cleanup();
          throw error;
        });
    });
  }

  return [
    {
      id: 'form',
      title: 'form 表单',
      icon: 'layui-icon-form',
      desc: '表单校验失败定位、焦点保留与容器滚动行为回归保护。',
      cases: [
        {
          id: 'validate-radio-group',
          title: '单选组容器校验失败时滚动定位',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<div lay-verify="frtLocate">' +
                '<input type="radio" name="frt-group" value="1" title="是">' +
                '<input type="radio" name="frt-group" value="0" title="否">' +
                '</div>'
            );
          }
        },
        {
          id: 'validate-checked-radio-group',
          title: '已选中单选组定位不改变具体选中项',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<div lay-verify="frtLocate">' +
                '<input type="radio" name="frt-checked-group" value="1" title="是">' +
                '<input type="radio" name="frt-checked-group" value="0" title="否" checked>' +
                '</div>'
            );
          }
        },
        {
          id: 'validate-radio',
          title: '美化单选框校验定位到可见包装',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input type="radio" name="frt-radio" value="1"' +
                ' title="选项" lay-verify="frtLocate">',
              { visible: '.layui-form-radio' }
            );
          }
        },
        {
          id: 'validate-checkbox',
          title: '美化复选框校验定位且不切换选中状态',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input type="checkbox" title="选项" lay-verify="frtLocate">',
              { visible: '.layui-form-checkbox' }
            );
          }
        },
        {
          id: 'validate-switch',
          title: '美化开关定位不改变已有选中状态',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input type="checkbox" lay-skin="switch" checked lay-verify="frtLocate">',
              { visible: '.layui-form-switch' }
            );
          }
        },
        {
          id: 'validate-input',
          title: '普通输入框仍获得焦点',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input class="layui-input" lay-verify="frtLocate">',
              { focus: 'input', focusCalls: 1, scrollCalls: 0 }
            );
          }
        },
        {
          id: 'validate-focusable-container',
          title: 'tabindex=-1 容器聚焦成功后不额外滚动',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<div tabindex="-1" lay-verify="frtLocate">可程序性聚焦的容器</div>',
              { focus: '[lay-verify]', focusCalls: 1, scrollCalls: 0 }
            );
          }
        },
        {
          id: 'validate-focused-input',
          title: '已聚焦输入框被滚出视口后只滚动、不重复聚焦',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input class="layui-input" lay-verify="frtLocate">',
              {
                focus: 'input',
                alreadyFocused: true,
                focusCalls: 0,
                scrollCalls: 1
              }
            );
          }
        },
        {
          id: 'validate-select',
          title: '美化 select 仍聚焦替代输入框',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<select lay-verify="frtLocate"><option value="">请选择</option></select>',
              {
                visible: '.layui-form-select input',
                focus: '.layui-form-select input',
                focusCalls: 1,
                scrollCalls: 0
              }
            );
          }
        },
        {
          id: 'validate-focused-select',
          title: '已聚焦 select 替代输入框只滚动、不重复聚焦',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<select lay-verify="frtLocate"><option value="">请选择</option></select>',
              {
                visible: '.layui-form-select input',
                focus: '.layui-form-select input',
                alreadyFocused: true,
                focusCalls: 0,
                scrollCalls: 1
              }
            );
          }
        },
        {
          id: 'validate-ignore-radio',
          title: 'lay-ignore 单选框使用原生控件定位',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input type="radio" lay-ignore lay-verify="frtLocate">',
              { focus: 'input', focusCalls: 1, scrollCalls: 0 }
            );
          }
        },
        {
          id: 'validate-nested-scroll',
          title: '容器校验支持嵌套滚动区域',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<div lay-verify="frtLocate">待验证区域</div>',
              { nested: true }
            );
          }
        },
        {
          id: 'validate-pass',
          title: '校验通过时不改变滚动位置',
          anchors: ['form.js#validate'],
          run: function () {
            return probeFormValidation(
              '<input class="layui-input" lay-verify="frtPass" value="已填写">',
              { pass: true }
            );
          }
        }
      ]
    }
  ];
});
