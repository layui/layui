/**
 * 缺陷修复回归测试 - collapse 折叠面板
 */

layuiVisualTest.register('regression', function (h) {
  'use strict';

  var $ = layui.$;
  var assert = h.assert;
  var judge = h.judge;

  return [
    {
      id: 'collapse',
      title: 'collapse 折叠面板',
      icon: 'layui-icon-cols',
      desc: '折叠面板链接项折叠图标与标题样式范围回归保护。',
      cases: [
        {
          id: 'collapse-link-title-scope',
          title: '无内容与带内容链接标题的图标和样式范围正确分离',
          anchors: ['collapse.js#render'],
          run: function () {
            return new Promise(function (resolve) {
              layui.use(['element'], function () {
                resolve(runLayoutOnce());
              });
            });

            function runLayoutOnce() {
              var wrap = $(
                '<div class="layui-collapse" id="frt-collapse-scope" lay-filter="frt-col">' +
                  '<div class="layui-colla-item" id="frt-col-none">' +
                  '<a class="layui-colla-title" href="#none">链接项</a></div>' +
                  '<div class="layui-colla-item layui-show" id="frt-col-has">' +
                  '<a class="layui-colla-title" href="#has">带内容项</a>' +
                  '<div class="layui-colla-content">内容</div>' +
                  '</div></div>'
              ).appendTo('body');
              layui.element.render('collapse');

              var $noneTitle = $('#frt-col-none > .layui-colla-title');
              var $hasTitle = $('#frt-col-has > .layui-colla-title');
              var iconsNone = $noneTitle.find('.layui-colla-icon').length;
              var iconsHas = $hasTitle.find('.layui-colla-icon').length;
              var bgNone = window.getComputedStyle(
                $noneTitle[0]
              ).backgroundColor;
              var bgHas = window.getComputedStyle($hasTitle[0]).backgroundColor;
              var padHas = $hasTitle.css('padding-left');
              wrap.remove();

              return judge([
                assert.truthy(iconsNone === 0, '无内容链接不渲染折叠图标'),
                assert.truthy(iconsHas === 1, '带内容链接仍渲染折叠图标'),
                assert.truthy(
                  bgHas === 'rgb(250, 250, 250)' && bgNone !== bgHas,
                  '仅无内容链接背景透明，带内容链接保留 #fafafa（实际=' +
                    bgHas +
                    '）'
                ),
                assert.truthy(
                  padHas === '35px',
                  '带内容标题左缩进保持 35px（实际=' + padHas + '）'
                )
              ]);
            }
          }
        }
      ]
    }
  ];
});
