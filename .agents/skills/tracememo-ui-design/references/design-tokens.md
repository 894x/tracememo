# 设计变量与视觉语言

## 样式入口

`main.tsx` 先引入 `styles/tailwind.css`，再引入 `styles/index.scss`。后者用 Sass `@use` 聚合各功能样式，末段加载主题、图标、日历和动效。仓库根目录的 `tailwind.config.cjs` 关闭了 Preflight。新增元素时检查默认的 margin、padding、字体和列表样式。

| 场景 | 复用的变量或样式 |
| --- | --- |
| 应用外层、主画布、侧栏、浮层 | `--wxex-bg-app`、`--wxex-bg-main`、`--wxex-bg-sidebar`、`--wxex-bg-elevated` |
| 分组、输入区、悬停、选中 | `--tm-panel`、`--tm-control`、`--tm-hover`、`--wxex-brand-soft` |
| 正文、说明、次要信息 | `--wxex-text-primary`、`--wxex-text-secondary`、`--wxex-text-muted` |
| 操作、焦点、状态 | `--wxex-brand`、`hsl(var(--tm-focus-ring))`、`--wxex-success`、`--wxex-warning`、`--wxex-danger` |

`--tm-canvas` 等存 HSL 通道值，需包在 `hsl()` 中。`--tm-panel` 和上表的 `--wxex-*` 颜色别名已是完整颜色。新增语义色时，在 `styles/tailwind.css` 和 `styles/_tokens.scss` 的 `graphite` 中一起检查浅色、深色及对比度。阴影主要用于悬浮层和模态框。

## 主题与密度

- `src/renderer/index.html` 默认 `data-theme="system"`。`App.tsx` 将用户偏好 `light`、`dark` 或 `system` 写入 `document.documentElement.dataset.theme`。系统偏好由 CSS 媒体查询解析，显式深色和系统深色共用 `graphite`。保留 `system` 原值，使系统切换后页面与弹层一起更新。
- 顶栏入口在 `components/layout/AppShell.tsx`，设置页在 `features/settings/pages/AppearancePage.tsx`。通过既有设置回调持久化偏好，保持菜单勾选、设置页和重载后的状态一致。
- `--tm-radius-sm/md/lg/xl` 依次为 6、9、12、16 px，对应小型标记、常规控件、分组或弹层、工作区面板。旧 `--wxex-radius-sm/md/lg` 分别映射到新变量的 md、lg、xl。
- 图标按钮通常 28 px，常规和表单控件通常 32 px。允许长选项增高。局部间距常用 8 px，分组间距 12–16 px，工作区外侧使用 `--tm-pane-gap`。
- 继承 `--wxex-font`。页面标题约 20 px，分组标题 14–16 px，正文 12–14 px，说明 11–12 px。比较计数和耗时时使用等宽数字。

## 彩色图标

从 `components/ui/icons.tsx` 选取现有图标。新图形沿用文件内的 `createCuteIcon`，24 × 24 画布、默认 2.25 描边、圆头圆角、少量同色填充。紧凑工具栏常用 16–18 px。原始 [Cute Icon 参考](../assets/icons.tsx) 只用于比对，应用导入路径留在渲染端。

`styles/icons.scss` 按 `data-cute-icon` 名称和 `$icon-groups` 分组配色。`light-dark()` 取决于根节点的 `color-scheme`。细节可用 `icon-detail`。新增图标检查普通、实色主按钮、选中、禁用和危险操作的对比度，避免给全部 SVG 强制相同颜色。

`IconButton` 传入 `label`，必要时加 `tooltip`。装饰性 SVG 默认隐藏于辅助技术。独立表达信息的图标提供可访问名称。品牌图标走 [ModelIcon](component-patterns.md#模型与下拉选择)。

## 动效

复用 `styles/motion.scss` 中的状态选择器和缓动。菜单跟随 Radix 的弹出原点，弹窗与遮罩分别过渡。常见入场为 180–220 ms，退出为 120–150 ms。使用透明度或位移，保持点击区域和文本位置稳定。

`components/layout/PrimaryNavigation.tsx` 只移动选中背景。`tm-switch` 使用填色过渡。CSS 在 `prefers-reduced-motion: no-preference` 下启用主要动效，调用 Web Animations API 前也要检查减少动态效果偏好。关闭时停用退出中弹层的指针事件。
