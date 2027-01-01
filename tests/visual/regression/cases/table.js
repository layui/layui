/**
 * 缺陷修复回归测试 - table 表格
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var $ = layui.$;
  var lay = layui.lay;
  var table = layui.table;
  var assert = h.assert;
  var judge = h.judge;
  var wait = h.wait;

  return [
    {
      id: 'table',
      title: 'table 表格',
      icon: 'layui-icon-table',
      desc: '表格表头标题纯文本转义、合计行模板规则与列模板选择器回归保护。',
      cases: [
        {
          id: 'header-title-plain-text',
          title: '表头 title 属性取纯文本，单元格仍按 HTML 渲染',
          anchors: ['lay.js#parseHtmlText', 'cols.title'],
          run: function () {
            var elem = $('<table id="frt-table-header-title"></table>');
            $('body').append(elem);
            table.render({
              elem: elem[0],
              cols: [[{ field: 'a', title: '<b>姓名</b>' }]],
              data: [{ a: 'x' }]
            });

            return wait(500).then(function () {
              var th = elem
                .next('.layui-table-view')
                .find('.layui-table-header th');
              var title = th.attr('title');
              var html = th.find('.layui-table-cell span').html();
              elem.next('.layui-table-view').remove();
              elem.remove();

              return judge([
                assert.truthy(title === '姓名', 'title 属性为纯文本'),
                assert.truthy(html === '<b>姓名</b>', '单元格仍按 HTML 渲染'),
                assert.truthy(
                  lay.parseHtmlText('  Alice') === '  Alice',
                  '纯文本提取保留开头空白'
                ),
                assert.truthy(
                  lay.parseHtmlText('A &amp; B') === 'A & B',
                  'HTML 实体正常解码'
                )
              ]);
            });
          }
        },
        {
          id: 'total-row-literal-template',
          title: '合计行原文模板不作为选择器解析',
          anchors: ['table.js#totalRow'],
          run: function () {
            var elem = $('<table id="frt-table-total-template"></table>');
            var tpl = $(
              '<script type="text/html" id="frt-cell-template">' +
                '{{= d.e }} units</' +
                'script>'
            );
            $('body').append(elem, tpl);
            table.render({
              elem: elem[0],
              data: [{ a: 2, b: 3, c: 4, d: 5, e: 6 }],
              totalRow: true,
              cols: [
                [
                  { field: 'a', totalRow: 'total' },
                  { field: 'b', totalRow: 'span' },
                  { field: 'c', totalRow: '{{= d.TOTAL_NUMS }}' },
                  {
                    field: 'd',
                    totalRow: function () {
                      return 0;
                    }
                  },
                  { field: 'e', templet: '#frt-cell-template' }
                ]
              ]
            });

            var view = elem.next('.layui-table-view');
            var cells = view.find('.layui-table-total td');
            var bodyCell = view.find('.layui-table-body td[data-field="e"]');
            var result = judge([
              assert.truthy(
                cells.eq(0).text() === 'total',
                '无匹配选择器的原文'
              ),
              assert.truthy(
                cells.eq(1).text() === 'span',
                '有匹配选择器的原文'
              ),
              assert.truthy(cells.eq(2).text() === '4', '合计模板表达式'),
              assert.truthy(cells.eq(3).text() === '0', '合计函数返回零'),
              assert.truthy(
                bodyCell.text().trim() === '6 units',
                '列模板选择器仍正常渲染'
              )
            ]);
            view.remove();
            elem.remove();
            tpl.remove();
            return result;
          }
        },
        {
          id: 'export-cells',
          title: '导出时保留 0，且内容中的逗号和双引号不影响分列',
          anchors: ['table.exportFile'],
          run: function () {
            var file = '';
            var proto = HTMLAnchorElement.prototype;
            var click = proto.click;
            // 读取导出内容，不触发下载
            proto.click = function () {
              file = decodeURIComponent(this.href).split('\ufeff')[1];
            };

            try {
              table.exportFile(['商品', '价格, 元'], [['显示器 27"', 0]]);
            } finally {
              proto.click = click;
            }

            var lines = file.split('\r\n');
            return judge([
              assert.truthy(lines[0] === '"商品","价格, 元"', '表头'),
              assert.truthy(lines[1] === '"显示器 27""","0"', '内容')
            ]);
          }
        }
      ]
    }
  ];
});
