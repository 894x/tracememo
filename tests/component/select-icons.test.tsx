import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ModelIcon } from '../../src/renderer/src/components/ui/ModelIcon'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from '../../src/renderer/src/components/ui/select'
import { ConversationMultiSelect } from '../../src/renderer/src/components/search/ConversationMultiSelect'
import { ExtensionActionList } from '../../src/renderer/src/features/automation/ExtensionActionList'

describe('Colored selectors', () => {
  it('carries a provider mark and plain accessible name into the trigger, including fallback models', async () => {
    const user = userEvent.setup()
    render(
      <Select icon={<ModelIcon vision />}>
        <SelectTrigger aria-label="模型">
          <SelectValue placeholder="选择模型" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="q" icon={<ModelIcon model="org/qwen-plus" />}>
            Qwen Plus
          </SelectItem>
          <SelectItem value="g" icon={<ModelIcon model="gpt-4o" />}>
            GPT-4o
          </SelectItem>
          <SelectItem value="x" icon={<ModelIcon model="custom-model" />}>
            自建模型
          </SelectItem>
        </SelectContent>
      </Select>
    )
    const trigger = screen.getByRole('combobox', { name: '模型' })
    expect(trigger.querySelector('[data-cute-icon="Eye"]')).toBeInTheDocument()
    await user.click(trigger)
    const option = screen.getByRole('option', { name: 'Qwen Plus' })
    expect(option.querySelector('img[data-provider="qwen"]')).toHaveAttribute('alt', '')
    expect(
      screen.getByRole('option', { name: '自建模型' }).querySelector('[data-cute-icon="Cpu"]')
    ).toBeInTheDocument()
    await user.click(option)
    expect(trigger.querySelectorAll('[data-select-icon]')).toHaveLength(1)
    expect(trigger.querySelector('[data-provider="qwen"]')).toBeInTheDocument()
    await waitFor(() => expect(trigger).toHaveFocus())
    await user.keyboard('g')
    await waitFor(() => expect(trigger).toHaveTextContent('GPT-4o'))
    const openai = trigger.querySelector('svg[data-provider="openai"]')
    expect(openai).toHaveAttribute('fill', 'none')
    expect(openai).toHaveAttribute('aria-hidden', 'true')
    expect(openai?.querySelectorAll('path')).toHaveLength(6)
  })

  it('keeps the conversation picker open when choosing or dismissing the nested sort popup', async () => {
    const user = userEvent.setup()
    render(<ConversationMultiSelect options={[]} selectedIds={[]} onChange={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: /选择会话/ })
    await user.click(trigger)
    const sort = screen.getByRole('combobox', { name: '排序方式' })
    await user.click(sort)
    await user.click(screen.getByRole('option', { name: '最近活跃' }))
    expect(sort).toHaveTextContent('最近活跃')
    expect(sort.querySelector('[data-cute-icon="Clock"]')).toBeInTheDocument()
    await user.click(sort)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(sort).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('resets dependent extension actions and leaves unavailable entries disabled', async () => {
    const user = userEvent.setup()
    const available = {
      extensionId: 'com.example.demo',
      extensionName: '演示',
      actionId: 'create',
      title: '创建记录',
      declared: true,
      registered: true,
      enabled: true,
      available: true
    }
    const onChange = vi.fn()
    render(
      <ExtensionActionList
        available={[
          available,
          { ...available, actionId: 'edit', title: '更新记录', available: false }
        ]}
        actions={[]}
        onChange={onChange}
      />
    )
    const extension = screen.getByRole('combobox', { name: '选择扩展' })
    const action = screen.getByRole('combobox', { name: '选择动作' })
    expect(action).toBeDisabled()
    await user.click(extension)
    await user.click(screen.getByRole('option', { name: '演示' }))
    await user.click(action)
    expect(screen.getByRole('option', { name: /更新记录/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await user.click(screen.getByRole('option', { name: '创建记录' }))
    const add = screen.getByRole('button', { name: '添加扩展动作' })
    await user.click(add)
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ extensionId: available.extensionId, actionId: available.actionId })
    ])
    expect(add).toBeDisabled()
    await user.click(extension)
    await user.click(screen.getByRole('option', { name: '清除扩展' }))
    expect(action).toBeDisabled()
    expect(extension).toHaveTextContent('选择扩展…')
  })
})
