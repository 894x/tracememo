# 布局与滚动

## 顶栏与导航

`App.tsx` 通过 `activePage`、`handlePageChange` 和工作区分支切换页面。新增一级入口时核对 `components/layout/navigation.ts` 的 `AppPage` 与 `PRIMARY_NAV_ITEMS`、`components/layout/PrimaryNavigation.tsx` 的图标和选中状态，以及 `components/layout/AppShell.tsx` 的工作区名称。保留固定扩展页面、未读数和选中项自动滚入视区的行为。

- `components/layout/DesktopHeader.tsx` 贯穿启动、登录和主工作区。固定高度 48 px，标记 28 px。左侧放品牌和文字导航，右侧保留固定扩展、设置、引导、主题、账户和 Windows 窗口控制。紧凑导航由用户偏好 `compactMode` 决定。
- `styles/foundation.scss` 保留至少 32 px 拖动区域。交互控件及其容器要能接收点击，模态遮罩打开时关闭顶栏拖动。Windows 的最小化、最大化、还原、关闭沿用 `window.api.windowControls`，其他平台保留原生窗口控制。
- 宽度不超过 1100 px 时，固定扩展槽位从 4 个降到 2 个。超出容量后最后一格用于更多菜单，保留汇总未读数、菜单内分项未读数和当前项。品牌文字在 1099 px 及以下收起。允许导航组自身横向滚动。

## 面板与抽屉

使用 `styles/_tokens.scss` 的 `--tm-pane-gap` 统一外侧留白和面板间隙，当前为 `clamp(6px, 0.65vw, 10px)`。父布局负责列间距，子面板负责内容内边距，常用 16 px。固定工具栏下的内容区设置 `min-height: 0`，可伸缩的列及其子级设置 `min-width: 0`。

| 区域 | 当前实现 |
| --- | --- |
| 常规三栏 | 左栏 `--tm-sidebar-width` 默认 256 px，主栏 `minmax(0, 1fr)`，详情栏 `--tm-inspector-width` 默认 320 px |
| 不超过 1180 px | 左栏和详情变量变为 224、272 px。日报信息、导出预览、API 运行状态分别切换为 `InspectorSheet`，抽屉宽度上限 340 px，边缘留 8 px |
| 聊天档案 | `App.tsx` 自有可拖动侧栏，范围 224–380 px。搜索展开时根据聊天栏本身的宽度精简操作文字 |
| 问问微信 | `components/search/AISearchWorkspace.tsx` 自行控制证据面板的常驻、折叠和窄窗打开状态，保留查询、输入草稿和焦点 |

响应式结构变化复用 `hooks/useMediaQuery.ts`，与对应 SCSS 边界一致。状态放在切换分支上方，避免重复渲染两份相同交互控件。抽屉关闭时清理敏感显示，参考 `features/api-center/ApiWorkspace.tsx` 的 `onDismiss`。

表单重排按实际容器判断。供应商编辑器使用 `@container ai-provider`，760 px 及以下操作独立成行，560 px 及以下字段单列。其他面板按自身内容决定阈值。长名称、路径和错误用 `overflow-wrap: anywhere`，保留可读的输入宽度。

## 滚动与虚拟列表

每个受限区域只有一个负责滚动的视口。根窗口不滚动，工具栏与内容区分开。选择与当前区域匹配的机制。

| 场景 | 做法 |
| --- | --- |
| 侧栏、会话选择、菜单 | 使用 `components/ui/scroll-area.tsx`。根容器控制布局，`viewportProps` 传入实际滚动节点的 ref、类名和事件 |
| 键盘可滚动的 Select | 保持 `data-radix-select-viewport` 与 `data-radix-scroll-area-viewport` 在同一元素。弹出列表高度受可用空间和自身上限共同约束 |
| 编辑器、文档、直接测量的滚动区 | 延用原有 `overflow: auto` 或轴向滚动。主进程及测试入口在应用就绪前通过 `src/main/window-controls.mjs` 启用 Chromium 的 `OverlayScrollbar` |
| 长列表 | 参考 `components/conversation/ConversationSidebar.tsx` 和 `components/chat/MessageList.tsx`。让虚拟化测量、滚动事件、定位和回到最新消息操作指向同一节点。加载旧消息后保留阅读锚点 |

Radix 滑块可见宽度为 5 px，边缘留 4 px，命中区为 13 px，滚动结束后的隐藏延迟设置为 650 ms。保留边缘唤醒与拖动，内容不足一屏时空轨道不应挡住点击。Chromium 自行决定普通滚动区的滑块尺寸。避免指定 `::-webkit-scrollbar` 的宽高或永久预留滚动槽。两种机制都要验证滚动条出现前后可用空间不变。
