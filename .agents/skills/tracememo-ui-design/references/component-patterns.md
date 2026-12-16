# 组件用法

## 从项目现有实现开始

`components/ui/index.ts` 是公共导出入口。下表中的独立文件使用直接导入。先检查导出和调用点，再决定是否扩展共享组件。

| 需求 | 项目实现 |
| --- | --- |
| 常规操作、紧凑操作 | `Button`、`IconButton`，用 `variant` 和 `size` 表达层级 |
| 文本、多行、日期时间 | `Input`、`Textarea`，日期从 `components/ui/date-field.tsx` 导入 `DateField` |
| 单选、多选、即时开关 | `Select`、`RadioGroup`、`Checkbox`、`Switch`，少量同级模式可用 `SegmentedControl` |
| 可搜索会话多选 | `components/search/ConversationMultiSelect.tsx`，保留搜索、排序、选中统计和虚拟列表 |
| 切换视图、次要操作、局部编辑 | `Tabs`、`DropdownMenu`、`Popover` |
| 编辑弹窗、阻塞式决策、详情 | `Dialog`、`AlertDialog`、`components/layout/InspectorSheet.tsx` |
| 空态、等待、可测进度 | `EmptyState`、`Spinner`、`Skeleton`、`Progress` |

自由文本带建议时保留用户输入，可参考 `components/search/AISearchComposer.tsx` 的输入区和历史记录弹层。避免浏览器原生 select、datalist 和自绘无键盘行为的菜单。

## 模型与下拉选择

`components/ui/select.tsx` 由 `Select` 的 `icon` 提供占位和默认图标，`SelectItem` 的 `icon` 可按项覆盖。Radix 会把选中项的内容传递给 `SelectValue`。只放一次图标，保持选项名称、键盘按字定位和选中值都是文本语义。

```tsx
<Select value={modelId} onValueChange={onModelChange} icon={<ModelIcon />}>
  <SelectTrigger aria-label="文字总结模型">
    <SelectValue placeholder="选择模型" />
  </SelectTrigger>
  <SelectContent>
    {models.map((model) => (
      <SelectItem key={model.id} value={model.id} icon={<ModelIcon model={model.id} />}>
        {model.name || model.id}
      </SelectItem>
    ))}
  </SelectContent>
</Select>
```

示例适用于同一供应商内的唯一 ID。跨供应商时沿用 `components/reports/ModelSummary.tsx` 的组合键和名称。直接从 `components/ui/ModelIcon.tsx` 导入图标，按需传 `model`、`provider` 和 `vision`。优先识别模型系列，再尝试供应商，未知项保留通用图标。素材来自 `assets/model-providers/`，保留来源和许可。不要把模型名、地址或供应商配置发送给外部图标服务。

长标签允许换行，触发器使用最小高度。图标、文字、箭头和选中标记各自留出空间。在下拉框内保留 `SelectPrimitive.Viewport asChild` 包住 `ScrollAreaViewport` 的顺序，详见[滚动规则](responsive-layout.md#滚动与虚拟列表)。

## 表单与搜索

- 参考 `features/settings/ai-model/AIProviderEditor.tsx` 与 `styles/settings.scss`。让模型名称和 ID 共用独立的一行。能力选项、Token、默认和移除操作另组，随容器宽度换行。地址占整行。网格轨道使用 `minmax(0, 1fr)`，字段、标签和中间弹性容器允许收缩。
- 受控、非敏感的纯文本名称或 ID 可启用 `<Input showOverflow />`。失焦时全文换行，聚焦时仍为单行编辑。`data-display-value` 会保留原值，密钥、令牌和敏感地址不要启用。可编辑行的 React key 保持稳定，避免每输入一个字符就重建控件。
- 搜索图标、结果数和清空按钮会消耗宽度。参考 `components/chat/ConversationContentSearch.tsx` 的弹性布局。测量左右内边距、图标及操作占位后剩余的文字空间，检查空提示、有结果和长输入三种状态。
- 显式关联标签。错误用语义底色、`aria-invalid` 和邻近文案表达。保留无效输入以便更正。日期用 `DateField` 的 `label`、`value`、`onChange` 和可选 `withTime`，保持本地日历日期及部分输入的处理方式。
- 表格使用语义化 `table`、`thead`、`tbody`，复用 `styles/theme.scss` 的无框圆角行、粘性表头和选中优先级。详情属性可用 `dl`，先显示说明，再显示可换行的值。

## 弹层、反馈和异步操作

`main.tsx` 已挂载 `TooltipProvider`、`ToastProvider` 和 `ConfirmationProvider`。普通二次确认直接从 `components/ui/useConfirmation.ts` 导入 `useConfirmation`。在组件顶层调用 Hook，在操作回调中等待布尔结果。

```tsx
const ask = useConfirmation()
const remove = async () => {
  const accepted = await ask({
    title: '移除供应商',
    description: '移除后将无法继续使用该供应商的模型。',
    action: '移除',
    destructive: true
  })
  if (accepted) await onRemove()
}
```

- 退出工作区、关闭或取消时保留原数据。请求执行时防止重复提交。短反馈用 `useToast()`，需要重试的错误和任务进度保留在原工作区。
- 右键操作参考 `components/MediaContextMenu.tsx`。通过 Portal 避免裁切，跟随实际锚点，在窗口边缘避让。嵌套弹层先关闭最上层并归还焦点，父层快捷键尊重 `event.defaultPrevented`。
- 关闭窗口由 `components/layout/WindowClosePrompt.tsx` 和主进程协作处理。首次数据迁移在 React 启动前运行，沿用 `src/main/migration-prompt.ts` 的隔离窗口。普通业务弹层留在渲染端。
