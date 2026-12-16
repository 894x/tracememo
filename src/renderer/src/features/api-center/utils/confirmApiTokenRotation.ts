import type { ConfirmAction } from '../../../components/ui/useConfirmation'

export const API_TOKEN_ROTATION_CONFIRMATION =
  '重新生成后，旧 Token 将立即失效。\n已配置此 API 的 Agent / Reader Skill 需要更新 Token。\n是否继续？'

export function confirmApiTokenRotation(ask: ConfirmAction): Promise<boolean> {
  return ask({
    title: '重新生成 API Token？',
    description: API_TOKEN_ROTATION_CONFIRMATION,
    action: '重新生成',
    destructive: true
  })
}
