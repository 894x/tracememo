import { ShieldCheck } from '../../../components/ui/icons'
function ShieldIcon(): React.ReactElement {
  return <ShieldCheck />
}

export function LocalPrivacyNotice(): React.ReactElement {
  return (
    <section className="settings-privacy-notice">
      <ShieldIcon />
      <div>
        <strong>AI Search 的数据发送范围</strong>
        <p>
          使用 AI Search 且你确认后，当前显示的远程 AI Provider
          可能收到：当前用户问题、受控检索所需的受限上下文，以及最终用于总结的
          Evidence。不会发送完整微信数据库、全量聊天记录、未选中的聊天范围、密钥、内部索引结构或内部会话/消息引用
          ID。本地解析、索引和原始聊天记录仍保留在本机。
        </p>
      </div>
    </section>
  )
}
