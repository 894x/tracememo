import { Eye, EyeOff, ClipboardList, X } from '../../../components/ui/icons'
import { useState } from 'react'
import { Button, IconButton, Input } from '../../../components/ui'

function EyeIcon({ visible }: { visible: boolean }): React.ReactElement {
  return visible ? <Eye size={16} /> : <EyeOff size={16} />
}

export function DatabaseKeyEditor({
  value,
  disabled,
  canSave,
  onChange,
  onPaste,
  onValidate,
  onSave
}: {
  value: string
  disabled: boolean
  canSave: boolean
  onChange: (value: string) => void
  onPaste: () => void
  onValidate: () => void
  onSave: () => void
}): React.ReactElement {
  const [visible, setVisible] = useState(false)
  return (
    <section id="database-key-editor" className="settings-card database-key-editor">
      <label htmlFor="wechat-db-key">WeChat DB Key</label>
      <div className="database-key-input-row">
        <Input
          id="wechat-db-key"
          type={visible ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          placeholder="输入 64 位十六进制数据库密钥"
          autoComplete="off"
          spellCheck={false}
        />
        <IconButton
          variant="ghost"
          label={visible ? '隐藏密钥' : '显示密钥'}
          tooltip={visible ? '隐藏密钥' : '显示密钥'}
          type="button"
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
        >
          <EyeIcon visible={visible} />
        </IconButton>
        <IconButton
          type="button"
          variant="ghost"
          label="从剪贴板粘贴"
          onClick={onPaste}
          disabled={disabled}
        >
          <ClipboardList size={16} />
        </IconButton>
        <IconButton
          variant="ghost"
          label="清空当前输入"
          type="button"
          onClick={() => onChange('')}
          disabled={disabled || !value}
        >
          <X size={16} />
        </IconButton>
      </div>
      <p>保存前会验证密钥格式、数据库可读性和当前账号身份。</p>
      <div className="database-key-actions">
        <Button variant="outline" type="button" onClick={onValidate} disabled={disabled || !value}>
          验证密钥
        </Button>
        <Button variant="default" type="button" onClick={onSave} disabled={disabled || !canSave}>
          保存密钥
        </Button>
      </div>
    </section>
  )
}
