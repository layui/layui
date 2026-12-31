/**
 * 缺陷修复回归测试 - core 核心 API
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var assert = h.assert;
  var judge = h.judge;

  return [
    {
      id: 'core',
      title: 'core 核心 API',
      icon: 'layui-icon-engine',
      desc: '核心内置方法（layui.img 图片预加载、layui.data 与 layui.sessionData 本地存储）回归保护。',
      cases: [
        {
          id: 'image-load-callbacks',
          title: '普通、缓存、零尺寸、损坏和空地址图片',
          anchors: ['layui.js#img'],
          run: function () {
            var image =
              'data:image/png;base64,' +
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
            var zero =
              'data:image/svg+xml,' +
              encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"></svg>'
              );
            var broken = 'data:image/png;base64,abc';
            var results = [];

            function probe(name, url, expected) {
              return new Promise(function (resolve) {
                var calls = { success: 0, error: 0 };
                var timer = setTimeout(function () {
                  resolve(assert.truthy(false, name + '回调超时'));
                }, 3000);
                function finish(type) {
                  calls[type]++;
                  setTimeout(function () {
                    clearTimeout(timer);
                    resolve(
                      assert.truthy(
                        calls[expected] === 1 &&
                          calls[
                            expected === 'success' ? 'error' : 'success'
                          ] === 0,
                        name + '仅触发一次对应回调'
                      )
                    );
                  }, 100);
                }
                layui.img(
                  url,
                  function () {
                    finish('success');
                  },
                  function () {
                    finish('error');
                  }
                );
              });
            }

            return [
              ['有效图片', image, 'success'],
              ['缓存图片', image, 'success'],
              ['零尺寸图片', zero, 'success'],
              ['缓存零尺寸图片', zero, 'success'],
              ['损坏图片', broken, 'error'],
              ['缓存损坏图片', broken, 'error'],
              ['空地址', '', 'error']
            ]
              .reduce(function (chain, args) {
                return chain.then(function () {
                  return probe(args[0], args[1], args[2]).then(
                    function (result) {
                      results.push(result);
                    }
                  );
                });
              }, Promise.resolve())
              .then(function () {
                return judge(results);
              });
          }
        },
        {
          id: 'image-cached-return',
          title: '缓存同步命中时保留回调返回值',
          anchors: ['layui.js#img'],
          run: function () {
            var ImageConstructor = window.Image;
            try {
              window.Image = function () {
                return { complete: true, naturalWidth: 1 };
              };
              var value = layui.img('cached', function () {
                return 'cached-result';
              });
              return judge([
                assert.truthy(
                  value === 'cached-result',
                  '同步回调的返回值与原有行为一致'
                )
              ]);
            } finally {
              window.Image = ImageConstructor;
            }
          }
        },
        {
          id: 'image-zero-deferred',
          title: '零尺寸缓存等待加载事件',
          anchors: ['layui.js#img'],
          run: function () {
            var ImageConstructor = window.Image;
            var image;
            var calls = 0;
            try {
              window.Image = function () {
                image = { complete: true, naturalWidth: 0 };
                return image;
              };
              var value = layui.img('zero', function () {
                calls++;
                return 'result';
              });
              var deferred = calls === 0 && value === undefined;
              image.onload();
              return judge([
                assert.truthy(deferred, '加载事件前无回调及返回值'),
                assert.truthy(calls === 1, '加载事件后触发一次成功回调')
              ]);
            } finally {
              window.Image = ImageConstructor;
            }
          }
        },
        {
          id: 'storage-primitive-write',
          title: '非对象存储值可正常写入',
          anchors: ['layui.js#data'],
          run: function () {
            var results = ['null', '"text"', '42', 'true'].map(
              function (value) {
                var storage = { items: value };
                layui.data('items', { key: 'name', value: 'saved' }, storage);
                return assert.truthy(
                  JSON.parse(storage.items).name === 'saved',
                  value + ' 写入成功'
                );
              }
            );
            return judge(results);
          }
        },
        {
          id: 'storage-primitive-read',
          title: '纯读取非对象存储值不覆盖原数据',
          anchors: ['layui.js#data'],
          run: function () {
            var cases = [
              ['null', null],
              ['"text"', 'text'],
              ['42', 42],
              ['true', true]
            ];
            var results = [];
            layui.each(cases, function (_, item) {
              var storage = { items: item[0] };
              var whole = layui.data('items', undefined, storage);
              results.push(
                assert.truthy(
                  whole === item[1] && storage.items === item[0],
                  item[0] + ' 整表读取返回值及存储保持不变'
                )
              );
            });
            var textStorage = { items: '"text"' };
            var firstChar = layui.data('items', '0', textStorage);
            var numStorage = { items: '42' };
            var numKeyRead = layui.data('items', 'name', numStorage);
            results.push(
              assert.truthy(
                firstChar === 't' && textStorage.items === '"text"',
                '字符串按键读取不覆盖存储'
              ),
              assert.truthy(
                numKeyRead === undefined && numStorage.items === '42',
                '数值按键读取返回值及存储保持不变'
              )
            );
            return judge(results);
          }
        },
        {
          id: 'storage-array-read',
          title: '读取数组表不改变数组及其存储值',
          anchors: ['layui.js#data'],
          run: function () {
            var storage = { items: '["first","second"]' };
            var result = layui.data('items', undefined, storage);
            var item = layui.data('items', '1', storage);
            return judge([
              assert.truthy(
                Array.isArray(result) && result[0] === 'first',
                '整表读取仍返回数组'
              ),
              assert.truthy(item === 'second', '按索引读取正常'),
              assert.truthy(
                storage.items === '["first","second"]',
                '读取不会覆盖数组内容'
              )
            ]);
          }
        },
        {
          id: 'storage-array-write',
          title: '数组索引写入保持数组语义，非索引键不翻转数组类型',
          anchors: ['layui.js#data'],
          run: function () {
            var indexed = { items: '["first","second"]' };
            var named = { items: '["first","second"]' };
            var longKey = { items: '[1,3,5,7]' };
            var removed = { items: '["first","second"]' };
            layui.data('items', { key: '1', value: 'changed' }, indexed);
            var updated = JSON.parse(indexed.items);
            layui.data('items', { key: 'length', value: 1 }, indexed);
            layui.data('items', { key: 'name', value: 'named' }, named);
            layui.data('items', { key: '01', value: 'x' }, named);
            layui.data(
              'items',
              { key: '11111111111111111111111111111', value: '123' },
              longKey
            );
            layui.data(
              'items',
              { key: 'name', value: 'removed', remove: true },
              removed
            );
            var indexedResult = JSON.parse(indexed.items);
            return judge([
              assert.truthy(
                Array.isArray(updated) &&
                  updated[1] === 'changed' &&
                  Array.isArray(indexedResult) &&
                  indexedResult.length === 1 &&
                  indexedResult[0] === 'first',
                '索引和 length 写入保留原生数组语义'
              ),
              assert.truthy(
                Array.isArray(JSON.parse(longKey.items)) &&
                  longKey.items === '[1,3,5,7]',
                '超长数字命名键写入不翻转数组类型'
              ),
              assert.truthy(
                named.items === '["first","second"]',
                '普通字段写入保持原数组内容及类型'
              ),
              assert.truthy(
                Array.isArray(JSON.parse(removed.items)) &&
                  removed.items === '["first","second"]',
                '同时设置 value 和 remove 时保留数组类型'
              )
            ]);
          }
        },
        {
          id: 'session-storage-array',
          title: '会话存储同样保留已有数组',
          anchors: ['layui.js#sessionData'],
          run: function () {
            var table = 'layui-regression-' + Date.now() + Math.random();
            try {
              sessionStorage.setItem(table, '["first","second"]');
              var result = layui.sessionData(table);
              layui.sessionData(table, { key: '1', value: 'changed' });
              var stored = JSON.parse(sessionStorage.getItem(table));
              return judge([
                assert.truthy(
                  Array.isArray(result) && result[1] === 'second',
                  '会话存储读取保留数组'
                ),
                assert.truthy(
                  Array.isArray(stored) &&
                    stored[0] === 'first' &&
                    stored[1] === 'changed',
                  '会话存储写入保留数组类型及元素'
                )
              ]);
            } finally {
              sessionStorage.removeItem(table);
            }
          }
        }
      ]
    }
  ];
});
