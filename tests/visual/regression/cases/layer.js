/**
 * 缺陷修复回归测试 - layer 弹层
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var $ = layui.$;
  var layer = layui.layer;
  var assert = h.assert;
  var judge = h.judge;
  var wait = h.wait;
  var queueLayerCase = h.queueLayerCase;
  var IFRAME_LOAD_TIMEOUT = h.IFRAME_LOAD_TIMEOUT;

  return [
    {
      id: 'layer',
      title: 'layer 弹层',
      icon: 'layui-icon-layer',
      desc: '弹层关闭回调、restore 守卫与 iframe 属性写入安全等回归保护。',
      cases: [
        {
          id: 'restore-without-record',
          title: 'restore 对未记录还原状态与不存在的层不抛错',
          anchors: ['layer.js#restore'],
          run: function () {
            var index = layer.open({
              type: 1,
              content: '<div style="padding:20px">还原守卫</div>'
            });
            var errNotRecorded = '';
            var errNotExist = '';

            try {
              layer.restore(index);
            } catch (e) {
              errNotRecorded = (e && e.message) || String(e);
            }
            layer.close(index);

            try {
              layer.restore(99999);
            } catch (e) {
              errNotExist = (e && e.message) || String(e);
            }

            return judge([
              assert.truthy(!errNotRecorded, '未最小化或最大化的层不抛错'),
              assert.truthy(!errNotExist, '不存在的层不抛错')
            ]);
          }
        },
        {
          id: 'close-all-callback',
          title: 'closeAll 的回调不因层不匹配类型或已在关闭中而丢失',
          anchors: ['layer.js#closeAll'],
          run: function () {
            return queueLayerCase(function () {
              var dialogIndex = layer.open({
                type: 0,
                content: '对话框'
              });
              var pageIndex = layer.open({
                type: 1,
                content: '<div style="padding:20px">页面层</div>'
              });
              var typeCallback = 0;
              var closingCallback = 0;

              // 最后一个 DOM 层是页面层，与 type 不匹配，回调仍需触发
              layer.closeAll('dialog', function () {
                typeCallback++;
              });

              return wait(700)
                .then(function () {
                  // 页面层仍在，此时直接关闭它使其进入关闭动画
                  layer.close(pageIndex);
                  layer.closeAll(null, function () {
                    closingCallback++;
                  });
                  return wait(700);
                })
                .then(function () {
                  return judge([
                    assert.truthy(
                      typeCallback === 1,
                      '最后一个 DOM 层不匹配 type 时回调触发'
                    ),
                    assert.truthy(
                      closingCallback === 1,
                      '最后一个匹配的层已在关闭动画中时回调触发'
                    ),
                    assert.truthy(
                      !document.getElementById('layui-layer' + dialogIndex),
                      '对话框层已移除'
                    )
                  ]);
                });
            });
          }
        },
        {
          id: 'iframe-load-callback',
          title: 'iframe 加载和复用时不重复绑定 success 回调',
          anchors: ['layer.js#callback'],
          run: function () {
            // 串行执行，避免 closeAll 用例关闭此弹层
            return queueLayerCase(function () {
              return new Promise(function (resolve) {
                var calls = 0;
                var reopenedCalls = 0;
                var loads = 0;
                var callsPerLoad = [];
                var loadingRemoved = true;
                var finished = false;
                var index = layer.open({
                  type: 2,
                  id: 'frt-iframe-compat',
                  hideOnClose: true,
                  isOutAnim: false,
                  content: 'about:blank',
                  success: function () {
                    calls++;
                  },
                  // 外部清理关闭弹层时立即结束等待并释放串行队列，避免挂到 8s 超时
                  end: function () {
                    finish();
                  }
                });
                var layero = $('#layui-layer' + index);
                var iframe = layero.find('iframe')[0];
                var timer = setTimeout(finish, IFRAME_LOAD_TIMEOUT);

                function finish() {
                  if (finished) return;
                  finished = true;
                  clearTimeout(timer);
                  var config = layero.data('config');
                  if (config) config.hideOnClose = false;
                  layer.close(index);
                  resolve(
                    judge([
                      assert.truthy(
                        callsPerLoad.join(',') === '1,2,3',
                        '首次加载及两次导航各调用一次 success：' +
                          callsPerLoad.join(',')
                      ),
                      assert.truthy(
                        reopenedCalls === 0,
                        '隐藏后复用弹层未绑定新的 success'
                      ),
                      assert.truthy(
                        loadingRemoved,
                        '每次加载后移除 loading 样式'
                      )
                    ])
                  );
                }

                $(iframe).on('load', function () {
                  if (finished || !layero[0].isConnected) return;
                  loads++;
                  callsPerLoad.push(calls);
                  loadingRemoved =
                    loadingRemoved && !$(iframe).hasClass('layui-layer-load');
                  if (loads === 1) {
                    layer.close(index);
                    layer.open({
                      type: 2,
                      id: 'frt-iframe-compat',
                      hideOnClose: true,
                      content: 'about:blank',
                      success: function () {
                        reopenedCalls++;
                      }
                    });
                  }
                  if (loads < 3) {
                    iframe.srcdoc = '<p>reload ' + loads + '</p>';
                  } else {
                    finish();
                  }
                });
              });
            });
          }
        },
        {
          id: 'iframe-load-without-success',
          title:
            '未配置 success 时 iframe 仍移除 loading 样式（绑定不依赖 success）',
          anchors: ['layer.js#callback'],
          run: function () {
            return queueLayerCase(function () {
              return new Promise(function (resolve) {
                var loaded = false;
                var finished = false;
                var index = layer.open({
                  type: 2,
                  content: 'about:blank',
                  isOutAnim: false,
                  end: function () {
                    finish();
                  }
                });
                var iframe = $('#layui-layer' + index).find('iframe');
                var timer = setTimeout(finish, IFRAME_LOAD_TIMEOUT);

                function finish() {
                  if (finished) return;
                  finished = true;
                  clearTimeout(timer);
                  var result = assert.truthy(
                    loaded && !iframe.hasClass('layui-layer-load'),
                    '未配置 success 时加载完成且 loading 样式已移除'
                  );
                  layer.close(index);
                  resolve(result);
                }

                iframe.one('load', function () {
                  loaded = true;
                  finish();
                });
              });
            });
          }
        },
        {
          id: 'iframe-lay-src-value-preserved',
          title: 'iframe 的 lay-src 迁移保留原始 URL 属性值且不产生属性注入',
          anchors: ['layer.js#creat'],
          run: function () {
            var rawUrl = 'about:blank?a=1&b=2" marker="smoke';
            var rawScroll = 'auto\' data-esc="1';
            var index = layer.open({
              type: 2,
              title: 'frt-iframe-attr',
              content: [rawUrl, rawScroll],
              isOutAnim: false
            });
            var domIframe = $('#layui-layer' + index).find('iframe')[0];
            var result = assert.truthy(
              domIframe &&
                domIframe.getAttribute('src') === rawUrl &&
                domIframe.getAttribute('scrolling') === rawScroll &&
                domIframe.getAttribute('marker') === null &&
                domIframe.getAttribute('data-esc') === null &&
                domIframe.getAttribute('lay-src') === null,
              'iframe src=' +
                (domIframe && domIframe.getAttribute('src')) +
                ', scrolling=' +
                (domIframe && domIframe.getAttribute('scrolling'))
            );
            layer.close(index);
            return result;
          }
        }
      ]
    }
  ];
});
