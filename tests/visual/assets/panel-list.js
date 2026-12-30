/**
 * 用例定位浮层（失败 / 待运行与手工）列表渲染与位置计算
 */
window.layuiVisualPanel = (function () {
  var mode = 'pending';
  var open = false;
  var lastSignature = '';

  function render(items) {
    var $ = layui.$;
    var titleText = mode === 'fail' ? '失败用例定位' : '待运行 / 手工用例';
    $('#sec-pending-title').text(titleText);
    $('#sec-pending-summary').text(
      items.length
        ? '共 ' + items.length + ' 项，点击可直接跳转对应卡片并定位锚点。'
        : mode === 'fail'
          ? '当前无失败用例。'
          : '所有用例均已执行。'
    );

    $('[data-vt-mode]').each(function () {
      var btn = $(this);
      btn.toggleClass('layui-btn-warm', btn.attr('data-vt-mode') === mode);
    });
    $('#vt-next-fail-ava').toggle(mode === 'fail' && items.length > 1);

    var signature =
      mode +
      '|' +
      items
        .map(function (e) {
          return e.moduleId + '/' + e.caseId;
        })
        .join(',');
    if (signature === lastSignature) return;
    lastSignature = signature;

    var list = $('#sec-pending-list').empty();
    layui.each(items, function (_, entry) {
      var tagClass =
        mode === 'fail' ? 'is-fail' : entry.manual ? 'is-manual' : 'is-auto';
      var tagText = mode === 'fail' ? '失败' : entry.manual ? '手工' : '待运行';
      var item = $(
        '<li role="listitem"><button type="button" class="sec-pending-item">' +
          '<span class="sec-pending-item-module"></span>' +
          '<span class="sec-pending-item-case"></span>' +
          '<em class="sec-pending-flag ' +
          tagClass +
          '">' +
          tagText +
          '</em>' +
          '</button></li>'
      );
      item.find('.sec-pending-item-module').text(entry.moduleTitle || '');
      item.find('.sec-pending-item-case').text(entry.title);
      item.find('.sec-pending-item').on('click', function () {
        entry.onSelect();
      });
      list.append(item);
    });
    $('#sec-pending-empty').prop('hidden', items.length > 0);
  }

  function position() {
    var $ = layui.$;
    var panel = $('#sec-pending-panel');
    if (!open || panel.prop('hidden')) return;
    var elem = panel[0];
    elem.style.left = '';
    elem.style.right = '';
    elem.style.bottom = '';
    elem.style.maxHeight = '';
    if (window.matchMedia('(max-width: 720px)').matches) return;

    var side = document.querySelector('.sec-side');
    var header = document.querySelector('.vt-header');
    var jump = document.getElementById('sec-pending-jump');
    if (!side || !jump) return;

    var sideRect = side.getBoundingClientRect();
    var jumpRect = jump.getBoundingClientRect();
    var headerBottom = header ? header.getBoundingClientRect().bottom : 0;
    var width = elem.offsetWidth || 460;
    var left = Math.round(sideRect.right);
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, Math.round(window.innerWidth - width - 8));
    }
    var bottom = Math.max(8, Math.round(window.innerHeight - jumpRect.bottom));
    var available = window.innerHeight - bottom - headerBottom - 12;

    elem.style.left = left + 'px';
    elem.style.bottom = bottom + 'px';
    if (available > 160) elem.style.maxHeight = Math.min(520, available) + 'px';
  }

  return {
    render: render,
    position: position,
    set: function (nextOpen, nextMode, invalidateFn) {
      var $ = layui.$;
      open = nextOpen;
      if (nextMode && mode !== nextMode) {
        mode = nextMode;
        lastSignature = '';
      }
      $('#sec-pending-panel').prop('hidden', !open);
      $('#sec-pending-jump').attr('aria-expanded', open ? 'true' : 'false');
      if (invalidateFn) invalidateFn();
      if (open) position();
      return { open: open, mode: mode };
    },
    mode: function () {
      return mode;
    },
    isOpen: function () {
      return open;
    }
  };
})();
