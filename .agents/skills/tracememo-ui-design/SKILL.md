---
name: tracememo-ui-design
description: 设计、实现和评审 TraceMemo 的 Electron 桌面界面。用于 src/renderer/src 中的工作区、顶部导航、响应式表单、彩色图标、深浅主题、弹层、动效和悬浮滚动条，以及相关的视觉回归检查。
---

# TraceMemo 桌面界面

以本仓库当前的 React、Radix、Tailwind 和 SCSS 实现为准。布局源于 LLM Test Studio，图标源于 LLM Test Web，交互动效参考 [UI Moments](https://github.com/guanmo-ai/ui-moments)。保留用户正在处理的会话、筛选条件和草稿。

## 按任务查阅

下文的渲染端路径相对 `src/renderer/src/`。先看目标工作区及相邻测试，只读本次需要的参考。

| 要改的内容 | 先看哪里 |
| --- | --- |
| 颜色、圆角、密度、图标、动效 | [设计变量与视觉语言](references/design-tokens.md)，对照 `styles/_tokens.scss` 和 `styles/tailwind.css` |
| 表单、模型选择、菜单、确认、反馈 | [组件用法](references/component-patterns.md)，核对 `components/ui/index.ts` 与组件的实际导出 |
| 顶栏、侧栏、抽屉、窄窗口、虚拟列表 | [布局与滚动](references/responsive-layout.md)，对照 `App.tsx` 和 `components/layout/` |
| 修复截断、键盘交互或视觉回归 | [验证清单](references/visual-review-checklist.md)，按风险选用现有测试 |

## 项目约定

- 顶栏固定，主工作区占剩余空间。用留白、字重和背景层次区分区域。面板、控件、菜单和选中行使用圆角，去掉常驻边框、分隔线、侧边色条和模拟描边的阴影。保留键盘焦点提示。
- 浅色采用冷灰，深色采用石墨灰。通过根节点变量让页面、Portal 弹层和系统主题同步变化。功能图标使用有辨识度的色彩，状态同时给出文字或形状。
- 先给用户输入的内容留空间。按面板实际宽度分行，避免操作按钮挤窄名称、ID、路径和搜索框。下拉框的触发器和每个选项都要有图标，长标签可换行。
- 应用内使用自定义菜单、日历、确认框和提示。系统文件、目录选择与托盘沿用 Electron 集成。滚动条悬浮显示，出现时不改变布局。
- 延续现有 IPC 和数据语义。通过 `window.api` 访问能力，保留服务端返回的进度、错误和统计口径。截图、诊断和测试使用脱敏或合成数据，避免暴露聊天内容与凭据。

只改 skill 时检查路径、实际导出、规则一致性和 skill 结构。改产品时验证受影响的交互与布局，说明测试环境和未覆盖的平台。
