# 界面验证清单

按改动选择验证项。以下测试路径和命令均相对仓库根目录。文档或 skill 单独修改时，核对引用路径、组件导出、实际约定和 skill 结构即可。

## 用可复现的界面验证

`tests/e2e/support/electron.ts` 中的 `launchTestApp` 使用隔离的 Electron 测试环境。可以通过 `uiRedesignDemo`、`largeContacts`、`appearanceTheme` 和 `mode` 准备场景。关闭测试实例，保留用户的常用数据目录与运行中的窗口。避免把真实会话、账号、凭据、完整路径放进测试或截图。

| 改动 | 检查重点 | 对应测试 |
| --- | --- | --- |
| 布局、主题和表单 | 1440 × 900、1024 × 768、960 × 640，检查显式浅色、石墨深色和跟随系统。跨断点缩放后保留草稿、选中项和焦点 | `tests/e2e/workspace-ui.spec.ts` |
| 导航、扩展固定和未读数 | 普通及紧凑模式、多个固定扩展、菜单溢出、键盘导航和未读数 | `tests/e2e/ui-redesign-phase3.spec.ts` |
| 窗口操作 | 还原与最大化、取消关闭、托盘、记住选择和正常退出。Windows 专属行为需在 Windows 验证 | `tests/e2e/window-controls.spec.ts` |
| 滚动 | 短列表和 1500 条会话相互切换，滚轮、拖动、PageDown、End、闲置淡出和 Esc 焦点恢复 | `tests/e2e/overlay-scrollbars.spec.ts` |
| 图标、日期、状态 | 选中值只出现一个图标，自定义模型有回退，日期草稿可取消，禁用内容仍可读 | `tests/component/select-icons.test.tsx`、`tests/component/date-field.test.tsx`、`tests/component/ui-control-states.test.tsx` |
| 原有业务流程 | 连接、聊天、导出、设置、搜索与生成日报，按测试名筛选 | `tests/e2e/app.spec.ts` |

组件依赖确认和 Toast 上下文时，可用 `tests/component/support/renderWithFeedback.tsx`。使用提示气泡的测试另检查 `TooltipProvider`。

## 容易漏掉的回归

- **输入可读性**　不能只看整页有没有横向滚动。用实际字体测量占位文字，扣除输入框内边距和操作区。检查连续输入长 ID、失焦、重新聚焦、增删第二行以及七位 Token 值。确认密钥没有进入额外的预览节点。
- **滚动几何**　无边框视口出现滚动条时，`offsetWidth` 与 `clientWidth` 应相等。横向滚动时对应检查高度。在下拉框按 End 后，末项进入视区且滑块跟着移动。拖动后列表不变宽。
- **浮层与焦点**　在抽屉内展开选择器，检查底部避让、列表可滚动、选择后编辑器仍在、Esc 先关最上层。取消危险操作不触发请求。按键激活、禁用和恢复焦点都要检查。
- **视觉与动效**　检查 Portal 颜色、语义图标和选中背景。表头滚动时保持不透明。分别测试正常动效和 `prefers-reduced-motion: reduce`。静态截图不能证明动画或拖动行为。
- **数据规模**　检查加载、空数据、无匹配、错误和重试。长文本、长 URL 和大计数不应推宽侧栏。切换筛选和加载历史消息时留意阅读位置。

## 常用命令

```powershell
pnpm typecheck:web
pnpm test:component
pnpm test:e2e:build
pnpm exec playwright test tests/e2e/workspace-ui.spec.ts tests/e2e/overlay-scrollbars.spec.ts --reporter=list
git diff --check
```

Electron 测试读取构建产物。产品代码变化后先重新构建。涉及主进程或预加载时运行 `pnpm typecheck`，测试代码的检查会跟踪历史基线，单独报告新增错误。

用 `git ls-files tests/e2e/__screenshots__` 确认可比较的基线。当前仓库跟踪 Windows 登录和档案页，可在 Windows 构建后运行以下检查。

```powershell
pnpm exec playwright test tests/e2e/visual.spec.ts -g 'NAV-01 login page visual|ARCH-01 archive page visual' --reporter=list
```

先检查截图差异，再决定是否更新相应基线。缺少基线或平台跳过时说明覆盖范围。`tests/e2e/ui-redesign-phase3.spec.ts` 会把临时截图写到 `ui-redesign-artifacts/phase3-c/`，提交前检查暂存区，保留明确需要的基线。
