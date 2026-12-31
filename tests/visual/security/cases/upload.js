/**
 * XSS 安全测试 - upload 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var $ = layui.$;
  var upload = layui.upload;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;
  var show = ctx.show;

  return [
    {
      id: 'upload',
      title: 'upload 上传',
      icon: 'layui-icon-upload',
      desc:
        '手动上传模式下，选择文件后的文件名提示按纯文本写入，' +
        '文件名中的 HTML 不会被执行或解析。',
      cases: [
        {
          id: 'choose-text-escaped',
          title: '文件名中的 HTML 按纯文本渲染',
          anchors: ['upload.js#setChooseText', 'lay.escape'],
          fixture:
            '<button type="button" class="layui-btn" id="sec-upload-escaped">选择文件</button>',
          setup: function (fx) {
            upload.render({
              elem: fx.find('button')[0],
              auto: false,
              accept: 'file',
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            var elemFile = root.querySelector('.layui-upload-file');
            var fileName = PAYLOAD.text + '.txt';
            var dataTransfer = new DataTransfer();
            dataTransfer.items.add(
              new File(['x'], fileName, { type: 'text/plain' })
            );
            elemFile.files = dataTransfer.files;
            $(elemFile).trigger('change');

            var choose = root.querySelector('.layui-upload-choose');
            return judge([
              assert.truthy(!!choose, '应插入文件名提示元素'),
              assert.truthy(
                choose && choose.textContent === fileName,
                '文件名提示文本：期望 ' +
                  show(fileName) +
                  '，实际 ' +
                  show(choose && choose.textContent)
              ),
              assert.none(root, '.layui-upload-choose img')
            ]);
          }
        },
        {
          id: 'choose-text-entity',
          title: '文件名中的 & 与尖括号按字面显示',
          anchors: ['upload.js#setChooseText', 'lay.escape'],
          fixture:
            '<button type="button" class="layui-btn" id="sec-upload-entity">选择文件</button>',
          setup: function (fx) {
            upload.render({
              elem: fx.find('button')[0],
              auto: false,
              accept: 'file',
              url: '/__stub'
            });
          },
          run: function (fx) {
            var root = fx[0];
            var elemFile = root.querySelector('.layui-upload-file');
            var fileName = 'A & B <C>.txt';
            var dataTransfer = new DataTransfer();
            dataTransfer.items.add(
              new File(['x'], fileName, { type: 'text/plain' })
            );
            elemFile.files = dataTransfer.files;
            $(elemFile).trigger('change');
            return judge([
              assert.text(root, '.layui-upload-choose', fileName),
              assert.none(root, '.layui-upload-choose *')
            ]);
          }
        }
      ]
    }
  ];
});
