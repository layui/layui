/**
 * 锚点解析与滚动定位：滚动偏移自动让开吸顶头部
 */
window.layuiVisualNav = {
  findTarget: function (core, hashValue) {
    return core.findByHash(hashValue);
  },

  setHash: function (hashText) {
    try {
      window.history.replaceState(null, '', hashText);
    } catch (err) {
      window.location.hash = hashText;
    }
  },

  toElement: function (element, topGap) {
    if (!element) return;
    var header = document.querySelector('.vt-header');
    var gap =
      typeof topGap === 'number'
        ? topGap
        : (header ? header.offsetHeight : 0) + 16;
    var top =
      element.getBoundingClientRect().top + (window.pageYOffset || 0) - gap;
    window.scrollTo(0, top < 0 ? 0 : top);
  },

  flashNode: function (node) {
    if (!node || !node.classList) return;
    node.classList.remove('is-flash');
    void node.offsetWidth;
    node.classList.add('is-flash');
    window.clearTimeout(node.__vtFlashTimer);
    node.__vtFlashTimer = window.setTimeout(function () {
      node.classList.remove('is-flash');
    }, 1800);
  },

  focus: function (dom, anchorHash, opts) {
    if (!dom || !dom.element) return false;
    this.toElement(dom.element);
    this.flashNode(dom.element);
    if (!opts || opts.updateHash !== false) {
      this.setHash(anchorHash);
    }
    return true;
  }
};
