import type { ReactElement } from 'react'
import { Cpu, Eye, Terminal } from './icons'

// Bundled provider artwork from LLM Test Web (LobeHub MIT license in assets/model-providers).
// Never send a user's provider or model name to an external icon service.
const artwork = import.meta.glob<string>(
  ['../../assets/model-providers/*.svg', '!../../assets/model-providers/openai.svg'],
  { eager: true, query: '?url', import: 'default' }
)

const families: [RegExp, string][] = [
  [/^(?:kimi|moonshot|月之暗面)/, 'kimi'],
  [
    /^(?:gpt|chatgpt|o[134](?:$|-)|dall-e|text-embedding|sora|whisper|openai|azure-openai)/,
    'openai'
  ],
  [/^claude/, 'claude'],
  [/^anthropic/, 'anthropic'],
  [/^(?:gemini|gemma|imagen|veo|google)/, 'gemini'],
  [/^(?:deepseek|ds-|深度求索)/, 'deepseek'],
  [/^(?:qwen|qwq|qvq|通义千问)/, 'qwen'],
  [/^(?:glm|chatglm|cogview|cogvideo|zhipu|bigmodel|智谱)/, 'zhipu'],
  [/^(?:minimax|abab|hailuo)/, 'minimax'],
  [/^(?:doubao|豆包)/, 'doubao'],
  [/^(?:seedance|seedream|seed-|bytedance|volcengine)/, 'bytedance'],
  [/^(?:wan[-_.0-9]|alibabacloud|dashscope)/, 'alibabacloud'],
  [/^(?:llama|meta-llama|codellama|meta-)/, 'meta'],
  [/^(?:mistral|mixtral|codestral|pixtral|ministral|magistral)/, 'mistral'],
  [/^(?:grok|x-ai|xai)/, 'xai'],
  [/^(?:ernie|wenxin|qianfan|baidu)/, 'baidu'],
  [/^(?:hunyuan|tencent|混元)/, 'tencent'],
  [/^(?:step[-_.0-9]|stepfun|阶跃星辰)/, 'stepfun'],
  [/^(?:command|cohere|aya-|rerank)/, 'cohere'],
  [/^(?:nemotron|nvidia)/, 'nvidia'],
  [/^(?:yi[-_.0-9]|01-ai)/, 'yi'],
  [/^(?:spark|xinghuo|iflytek|星火)/, 'spark']
]

function familyFor(id: string): string | undefined {
  const parts = id.trim().toLowerCase().split('/')
  for (const part of parts.reverse()) {
    const match = families.find(([pattern]) => pattern.test(part))
    if (match) return match[1]
  }
  return undefined
}

const monochrome: Record<string, string> = {
  anthropic: 'var(--tm-icon-orange)',
  xai: 'var(--tm-icon-violet)',
  kimi: 'var(--tm-icon-blue)'
}

export function ModelIcon({
  model = '',
  provider = '',
  vision = false
}: {
  model?: string
  provider?: string
  vision?: boolean
}): ReactElement {
  const family = familyFor(model) ?? familyFor(provider)
  // The supplied OpenAI silhouette has no interior cutouts. Draw six open
  // strokes so the weave stays transparent against the selected row's color.
  if (family === 'openai') {
    return (
      <svg
        aria-hidden="true"
        data-provider={family}
        width={16}
        height={16}
        viewBox="-1 -1 26 26"
        fill="none"
        stroke="var(--tm-icon-teal)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle} 12 12)`}
            d="M14.3 2.75A5.175 5.175 0 0 0 5.1 6.02V12L12 16"
          />
        ))}
      </svg>
    )
  }

  const src = artwork[`../../assets/model-providers/${family}.svg`]
  if (!family || !src) {
    if (provider.toLowerCase() === 'ollama') return <Terminal size={16} />
    return vision ? <Eye size={16} /> : <Cpu size={16} />
  }

  // Monochrome SVG documents cannot inherit the surrounding color through <img>.
  if (monochrome[family]) {
    return (
      <span
        aria-hidden="true"
        data-provider={family}
        className="block h-4 w-4"
        style={{
          mask: `url("${src}") center / contain no-repeat`,
          backgroundColor: monochrome[family]
        }}
      />
    )
  }

  return <img data-provider={family} src={src} width={16} height={16} alt="" draggable={false} />
}
