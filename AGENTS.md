# AGENTS.md

## 分支与兼容性

- `main` 作为主干分支，代表的是项目当前最新版本（当前为 3.x），接受 feature 和 hotfix 。
- `*.x-stable` 作为历史稳定版本分支，如 `2.x-stable` 即代表 2.x 系列稳定版本，原则上只接受向下兼容的 hotfix，不接受破坏性变更。
- `dev/*` 作为未来大版本开发分支，如 `dev/5.0` 即代表 5.0 的开发版本，接受 feature 和 hotfix，但不保证稳定性。

## 常用校验

- ESLint：`npm run lint`
- 格式：`npm run format`

## 测试目录与协作规范

- `tests/unit/`：单元测试目录（当前仅占位，后续统一补充测试运行器）。
- `tests/visual/`：浏览器可视化测试，按「测试类型 / 所属模块」划分：
  - 现有类型：`regression`（非注入类缺陷修复回归）、`security`（DOM XSS / 注入与转义防护）。
  - 新增类型：当有实际用例时在 `assets/shell.js` 的 `TYPES` 类别表登记一项，并在 `tests/visual/<type>/` 下创建入口页与 `cases/`；页面骨架、顶部 `nav` 菜单与运行脚本加载均由 `shell.js` 统一生成，入口页仅声明样式引入、`body` 的 `data-vt-kind`，并按序引入 `core.js`、`cases/*.js`、`shell.js`（`core.js` 须先于用例注册加载），不重复书写公共基础结构；
  - 模块命名：UI/工具模块使用 `src/modules/` 的标准模块名（如 `table`）；`src/layui.js` 核心 API（如 `layui.use`）归类为 `core`。跨模块缺陷按主要断言归类。
  - 防冲突约定：修改某模块用例只改对应 `cases/<module>.js`，避免修改其他无关模块文件或公共 runner。
  - 测试锚点与 API：分组 `id` 与用例 `id` 一经提交应保持稳定和唯一性。
  - 测试清理：避免遗留弹窗、定时器与全局状态污染。
  - 代码注释：保持言简意赅且通俗易懂，只阐述重点（如功能职责等），不逐行复述代码，不赘述长篇说明。
