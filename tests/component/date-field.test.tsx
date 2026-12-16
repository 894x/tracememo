import { useState, type ReactElement } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DateField } from '../../src/renderer/src/components/ui/date-field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '../../src/renderer/src/components/ui/dialog'

function Harness({ withTime = false }: { withTime?: boolean }): ReactElement {
  const [value, setValue] = useState(withTime ? '2024-01-31T08:45' : '2024-02-28')
  return (
    <>
      <DateField
        label={withTime ? '开始时间' : '开始日期'}
        withTime={withTime}
        value={value}
        onChange={setValue}
      />
      <output>{value}</output>
    </>
  )
}

describe('DateField', () => {
  it('accepts local ISO dates and keeps impossible dates out of the filter', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByLabelText('开始日期')
    expect(input).toHaveAttribute('type', 'text')
    await user.clear(input)
    await user.type(input, '2026-02-29')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await user.clear(input)
    await user.type(input, '2026-09-13')
    expect(screen.getByRole('status')).toHaveTextContent('2026-09-13')
    await user.click(screen.getByRole('button', { name: '打开日历' }))
    await user.click(screen.getByRole('button', { name: '清空' }))
    expect(input).toHaveValue('')
  })

  it('keeps focus in the picker inside a dialog, restores it on Escape, and supports day keys', async () => {
    const user = userEvent.setup()
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>群发言统计</DialogTitle>
          <DialogDescription>自定义时间</DialogDescription>
          <Harness />
        </DialogContent>
      </Dialog>
    )
    const open = screen.getByRole('button', { name: '打开日历' })
    await user.click(open)
    const picker = await screen.findByRole('dialog', { name: '开始日期日历' })
    await waitFor(() =>
      expect(within(picker).getByRole('button', { name: '2024-02-28' })).toHaveFocus()
    )
    await user.keyboard('{ArrowRight}{Escape}')
    await waitFor(() => expect(open).toHaveFocus())
    expect(screen.getByRole('dialog', { name: '群发言统计' })).toBeVisible()
    expect(screen.getByLabelText('开始日期')).toHaveValue('2024-02-28')
    await user.click(open)
    await user.keyboard('{ArrowRight}{Enter}')
    expect(screen.getByLabelText('开始日期')).toHaveValue('2024-02-29')
  })

  it('clamps a month jump to leap day and commits minutes only when confirmed', async () => {
    const user = userEvent.setup()
    render(<Harness withTime />)
    const input = screen.getByLabelText('开始时间')
    await user.click(screen.getByRole('button', { name: '打开日历' }))
    await user.click(screen.getByRole('button', { name: '下个月' }))
    expect(screen.getByRole('button', { name: '2024-02-29' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    const time = screen.getByLabelText('时分')
    expect(time).toHaveValue('08:45')
    await user.clear(time)
    await user.type(time, '25:15')
    expect(screen.getByRole('button', { name: '确定' })).toBeDisabled()
    await user.clear(time)
    await user.type(time, '17:30')
    expect(input).toHaveValue('2024-01-31T08:45')
    await user.click(screen.getByRole('button', { name: '确定' }))
    expect(input).toHaveValue('2024-02-29T17:30')
  })
})
