/**
 * XSS 安全测试 - layer 模块（注入与转义防护）
 */

layuiVisualTest.register('security', function (ctx) {
  'use strict';

  var $ = layui.$;
  var layer = layui.layer;
  var PAYLOAD = ctx.PAYLOAD;
  var judge = ctx.judge;
  var assert = ctx.assert;

  var SECURE_SVG =
    'data:image/svg+xml;base64,' +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>');

  var QUOTED_DATA =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" data-note="a&amp;b"/></svg>';

  var RELATIVE_SVG = '../assets/fixtures/relative-image.svg';
  var photosSeq = 0;

  // 每次调用生成唯一浮层 id，避免 layer 对同 id 去重及旧轮询关闭新批次的浮层
  function nextPhotosId(prefix) {
    photosSeq++;
    return prefix + '-' + photosSeq;
  }

  function waitForPhotosRoot(matchSrc, layerId, timeout) {
    return new Promise(function (resolve) {
      var deadline = Date.now() + (timeout || 8000);
      (function poll() {
        var roots = document.querySelectorAll('#' + layerId);
        for (var i = 0; i < roots.length; i++) {
          var img = roots[i].querySelector('.layer-layer-photos-main img');
          if (img && img.getAttribute('src') === matchSrc) {
            return resolve(roots[i]);
          }
        }
        if (Date.now() > deadline) return resolve(null);
        setTimeout(poll, 50);
      })();
    });
  }

  function closePhotosLayer(root) {
    if (!root) return;
    var wrapper = root.closest('.layui-layer');
    var times = wrapper ? Number(wrapper.getAttribute('times')) : 0;
    if (times) layer.close(times);
  }

  return [
    {
      id: 'layer',
      title: 'layer 弹层',
      icon: 'layui-icon-picture',
      desc:
        'photos 数据来自接口 JSON 或页面图片属性，' +
        '<code>alt</code> / <code>pid</code> / <code>src</code> 写入元素属性与底部栏时需转义；' +
        '"查看原图" 链接仅允许安全协议（data: 相册不再渲染该链接）。' +
        'iframe 层 <code>content</code> 地址与滚动模式写入 iframe 属性时亦需转义。',
      cases: [
        {
          id: 'alt-text-injection',
          title: 'alt 注入无法逃逸 img 属性与底部栏文本',
          anchors: ['layer.js#photos', 'lay.escape'],
          fixture: '<div></div>',
          run: function () {
            var layerId = nextPhotosId('sec-photos-alt-escape');
            layer.photos({
              id: layerId,
              photos: {
                title: '',
                id: 1,
                start: 0,
                data: [{ src: SECURE_SVG, alt: PAYLOAD.text, pid: 'clean' }]
              }
            });
            return waitForPhotosRoot(SECURE_SVG, layerId).then(function (root) {
              if (!root) {
                layer.closeAll('loading');
                return {
                  passed: false,
                  detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                };
              }
              try {
                return judge([
                  assert.attr(
                    root,
                    '.layer-layer-photos-main img',
                    'alt',
                    PAYLOAD.text
                  ),
                  assert.text(
                    root,
                    '.layui-layer-photos-footer h3',
                    PAYLOAD.text
                  ),
                  assert.none(root, '.layui-layer-photos-footer h3 img')
                ]);
              } finally {
                closePhotosLayer(root);
              }
            });
          }
        },
        {
          id: 'pid-attribute-breakout',
          title: 'pid 无法逃逸 layer-pid 属性注入元素',
          anchors: ['layer.js#photos', 'lay.escape'],
          fixture: '<div></div>',
          run: function () {
            var layerId = nextPhotosId('sec-photos-pid-escape');
            layer.photos({
              id: layerId,
              photos: {
                title: '',
                id: 1,
                start: 0,
                data: [
                  {
                    src: SECURE_SVG,
                    alt: 'clean-alt',
                    pid: PAYLOAD.attr
                  }
                ]
              }
            });
            return waitForPhotosRoot(SECURE_SVG, layerId).then(function (root) {
              if (!root) {
                layer.closeAll('loading');
                return {
                  passed: false,
                  detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                };
              }
              try {
                return judge([
                  assert.attr(
                    root,
                    '.layer-layer-photos-main img',
                    'layer-pid',
                    PAYLOAD.attr
                  ),
                  assert.count(root, '.layer-layer-photos-main img', 1),
                  assert.none(root, '.layer-layer-photos-main [onerror]')
                ]);
              } finally {
                closePhotosLayer(root);
              }
            });
          }
        },
        {
          id: 'src-attribute-breakout',
          title: '含引号与 & 的 src 无法逃逸 img 属性注入元素',
          anchors: ['layer.js#photos', 'lay.escape'],
          fixture: '<div></div>',
          run: function () {
            // id 需自定义：相册浮层默认 id 固定，layer 对同 id 弹层去重，
            // 并行异步用例会互相阻塞挂载
            var layerId = nextPhotosId('sec-photos-quoted');
            layer.photos({
              id: layerId,
              photos: {
                title: '',
                id: 1,
                start: 0,
                data: [{ src: QUOTED_DATA, alt: 'clean-alt', pid: 'clean' }]
              }
            });
            // data URI 的图片解码为异步完成，浮层在预加载回调中挂载，
            // 轮询等待挂载完成后再断言
            return waitForPhotosRoot(QUOTED_DATA, layerId).then(
              function (root) {
                if (!root) {
                  layer.closeAll('loading');
                  return {
                    passed: false,
                    detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                  };
                }
                try {
                  return judge([
                    assert.attr(
                      root,
                      '.layer-layer-photos-main img',
                      'src',
                      QUOTED_DATA
                    ),
                    assert.count(root, '.layer-layer-photos-main img', 1),
                    assert.none(root, '.layer-layer-photos-main [onmouseover]')
                  ]);
                } finally {
                  closePhotosLayer(root);
                }
              }
            );
          }
        },
        {
          id: 'view-link-blocks-unsafe-protocol',
          title: 'data: 地址不渲染查看原图链接，图片本身正常展示',
          anchors: ['layer.js#photos', 'lay.js#isSafeUrl'],
          fixture: '<div></div>',
          run: function () {
            var layerId = nextPhotosId('sec-photos-safe-scheme');
            layer.photos({
              id: layerId,
              photos: {
                title: '',
                id: 1,
                start: 0,
                data: [{ src: SECURE_SVG, alt: 'clean-alt', pid: 'clean' }]
              }
            });
            return waitForPhotosRoot(SECURE_SVG, layerId).then(function (root) {
              if (!root) {
                layer.closeAll('loading');
                return {
                  passed: false,
                  detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                };
              }
              try {
                return judge([
                  assert.count(root, '.layer-layer-photos-main img', 1),
                  assert.none(root, '.layui-layer-photos-footer a')
                ]);
              } finally {
                closePhotosLayer(root);
              }
            });
          }
        },
        {
          id: 'view-link-preserves-safe-url',
          title: '相对地址保留查看原图链接且 href 不被注入',
          anchors: ['layer.js#photos', 'lay.js#isSafeUrl'],
          fixture: '<div></div>',
          run: function () {
            // id 需自定义：相册浮层默认 id 固定，layer 对同 id 弹层去重，
            // 并行异步用例会互相阻塞挂载
            var layerId = nextPhotosId('sec-photos-relative');
            layer.photos({
              id: layerId,
              photos: {
                title: '',
                id: 1,
                start: 0,
                data: [{ src: RELATIVE_SVG, alt: 'clean-alt', pid: 'clean' }]
              }
            });
            // 相对地址需经网络加载，浮层在预加载回调中异步挂载，
            // 轮询等待挂载完成后再断言
            return waitForPhotosRoot(RELATIVE_SVG, layerId).then(
              function (root) {
                if (!root) {
                  layer.closeAll('loading');
                  return {
                    passed: false,
                    detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                  };
                }
                try {
                  return judge([
                    assert.count(root, '.layer-layer-photos-main img', 1),
                    assert.count(root, '.layui-layer-photos-footer a', 1),
                    assert.attr(
                      root,
                      '.layui-layer-photos-footer a',
                      'href',
                      RELATIVE_SVG
                    )
                  ]);
                } finally {
                  closePhotosLayer(root);
                }
              }
            );
          }
        },
        {
          id: 'dom-mode-alt-escape',
          title: 'DOM 模式下页面图片的 alt 同样按纯文本渲染',
          anchors: ['layer.js#photos', 'layer.js#pushData'],
          fixture: '<div id="sec-album"></div>',
          setup: function (fx, ctx) {
            var album = fx.find('#sec-album');
            // 属性以 attr 方式写入，保证 fixture 自身不引入注入
            $('<img>')
              .attr('src', RELATIVE_SVG)
              .attr('alt', PAYLOAD.text)
              .attr('layer-pid', 'clean')
              .css({ width: '96px', height: '72px' })
              .appendTo(album);
            ctx.caseState.photosId = nextPhotosId('sec-photos-dom-alt');
            layer.photos({ id: ctx.caseState.photosId, photos: '#sec-album' });
          },
          run: function (fx, ctx) {
            fx.find('#sec-album img').trigger('click');
            return waitForPhotosRoot(RELATIVE_SVG, ctx.caseState.photosId).then(
              function (root) {
                if (!root) {
                  layer.closeAll('loading');
                  return {
                    passed: false,
                    detail: '相册浮层未在限时内挂载（图片预加载失败或超时）'
                  };
                }
                try {
                  return judge([
                    assert.attr(
                      root,
                      '.layer-layer-photos-main img',
                      'alt',
                      PAYLOAD.text
                    ),
                    assert.text(
                      root,
                      '.layui-layer-photos-footer h3',
                      PAYLOAD.text
                    ),
                    assert.none(root, '.layui-layer-photos-footer h3 img')
                  ]);
                } finally {
                  closePhotosLayer(root);
                }
              }
            );
          }
        },
        {
          id: 'prompt-formtype-escape',
          title: 'prompt 的 formType 注入无法逃逸 type 属性',
          anchors: ['layer.js#prompt', 'formType'],
          fixture: '<div></div>',
          run: function () {
            // layer.open 的 id 选项会写入浮层容器，按 id 定位避免
            // 关闭动画期间残留的同类浮层干扰断言
            var index = layer.prompt(
              {
                formType: 'number" data-xss="1',
                id: 'sec-prompt-escape'
              },
              function () {}
            );
            var wrapper = document.getElementById('sec-prompt-escape');
            var results;
            try {
              results = judge([
                assert.truthy(!!wrapper, 'prompt 浮层已挂载'),
                assert.attr(
                  wrapper,
                  'input.layui-layer-input',
                  'data-xss',
                  null
                ),
                assert.attr(
                  wrapper,
                  'input.layui-layer-input',
                  'type',
                  'number" data-xss="1'
                )
              ]);
            } finally {
              layer.close(index);
              if (wrapper) wrapper.remove();
              var shade = document.getElementById('layui-layer-shade' + index);
              if (shade) shade.remove();
            }
            return results;
          }
        },
        {
          id: 'prompt-formtype-native-types',
          title: 'prompt 的 formType 原生类型与 textarea 兼容保留',
          anchors: ['layer.js#prompt', 'formType'],
          fixture: '<div></div>',
          run: function () {
            // 2.13+ 起支持 MDN input 类型（#2873），转义方案不得改变该行为
            var numberIndex = layer.prompt(
              { formType: 'number', id: 'sec-prompt-number' },
              function () {}
            );
            var numberWrapper = document.getElementById('sec-prompt-number');
            layer.close(numberIndex);
            if (numberWrapper) numberWrapper.remove();
            var numberShade = document.getElementById(
              'layui-layer-shade' + numberIndex
            );
            if (numberShade) numberShade.remove();

            var textareaIndex = layer.prompt(
              { formType: 2, id: 'sec-prompt-textarea' },
              function () {}
            );
            var textareaWrapper = document.getElementById(
              'sec-prompt-textarea'
            );
            layer.close(textareaIndex);
            if (textareaWrapper) textareaWrapper.remove();
            var textareaShade = document.getElementById(
              'layui-layer-shade' + textareaIndex
            );
            if (textareaShade) textareaShade.remove();

            return judge([
              assert.attr(
                numberWrapper,
                'input.layui-layer-input',
                'type',
                'number'
              ),
              assert.truthy(
                !!textareaWrapper &&
                  !!textareaWrapper.querySelector('textarea.layui-layer-input'),
                'formType: 2 仍渲染为 textarea'
              )
            ]);
          }
        },
        {
          id: 'prompt-placeholder-escape',
          title: 'prompt 的 placeholder 注入无法逃逸属性',
          anchors: ['layer.js#prompt', 'placeholder'],
          fixture: '<div></div>',
          run: function () {
            var index = layer.prompt(
              {
                placeholder: PAYLOAD.attr,
                id: 'sec-prompt-placeholder'
              },
              function () {}
            );
            var wrapper = document.getElementById('sec-prompt-placeholder');
            var results;
            try {
              results = judge([
                assert.truthy(!!wrapper, 'prompt 浮层已挂载'),
                assert.attr(
                  wrapper,
                  'input.layui-layer-input',
                  'data-xss',
                  null
                ),
                assert.attr(
                  wrapper,
                  'input.layui-layer-input',
                  'placeholder',
                  PAYLOAD.attr
                )
              ]);
            } finally {
              layer.close(index);
              if (wrapper) wrapper.remove();
              var shade = document.getElementById('layui-layer-shade' + index);
              if (shade) shade.remove();
            }
            return results;
          }
        },
        {
          id: 'prompt-area-escape',
          title: 'prompt 的 area 注入无法逃逸 style 属性',
          anchors: ['layer.js#prompt', 'area'],
          fixture: '<div></div>',
          run: function () {
            var index = layer.prompt(
              {
                formType: 2,
                area: [PAYLOAD.attr, '300px'],
                id: 'sec-prompt-area'
              },
              function () {}
            );
            var wrapper = document.getElementById('sec-prompt-area');
            var results;
            try {
              results = judge([
                assert.truthy(!!wrapper, 'prompt 浮层已挂载'),
                assert.truthy(
                  !!(
                    wrapper &&
                    wrapper.querySelector('textarea.layui-layer-input')
                  ),
                  'formType: 2 渲染为 textarea'
                ),
                assert.attr(
                  wrapper,
                  'textarea.layui-layer-input',
                  'data-xss',
                  null
                ),
                assert.none(wrapper, '.layui-layer-content img')
              ]);
            } finally {
              layer.close(index);
              if (wrapper) wrapper.remove();
              var shade = document.getElementById('layui-layer-shade' + index);
              if (shade) shade.remove();
            }
            return results;
          }
        },
        {
          id: 'iframe-lay-src-attr-escape',
          title: 'iframe 层 content URL 与滚动参数无法逃逸属性注入脚本事件',
          anchors: ['layer.js#creat', 'lay.escape'],
          fixture: '<div></div>',
          run: function () {
            var url =
              '/view-intent.html?u=" onload="window.__layuiXssFired.push(917)" data-z="';
            var scrollVal = 'auto" onerror="window.__layuiXssFired.push(918)';
            var index = layer.open({
              type: 2,
              title: 'sec-iframe-xss',
              isOutAnim: false,
              content: [url, scrollVal]
            });
            var wrapper = document.getElementById('layui-layer' + index);
            var results;
            try {
              var iframe = wrapper && wrapper.querySelector('iframe');
              results = judge([
                assert.truthy(!!wrapper && !!iframe, 'iframe 浮层已挂载'),
                assert.attr(wrapper, 'iframe', 'onload', null),
                assert.attr(wrapper, 'iframe', 'onerror', null),
                assert.attr(wrapper, 'iframe', 'data-z', null),
                assert.count(wrapper, 'img, script', 0),
                assert.attr(wrapper, 'iframe', 'scrolling', scrollVal),
                assert.truthy(
                  iframe && iframe.getAttribute('src') === url,
                  'src 属性保留原输入 URL 字符串：' +
                    (iframe && iframe.getAttribute('src'))
                )
              ]);
            } finally {
              layer.close(index);
              if (wrapper) wrapper.remove();
              var shade = document.getElementById('layui-layer-shade' + index);
              if (shade) shade.remove();
            }
            return results;
          }
        }
      ]
    }
  ];
});
