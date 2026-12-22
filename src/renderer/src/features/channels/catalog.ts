export interface Resource {
  id: string
  model: string
  aliases: string
  channel: string
  region: string
  tier: string
  basis: string
  supplier: string
  discount: string
  enabled: boolean
  track: boolean
  preferred: boolean
  history: { at: number; discount: string }[]
}

// Legacy values are persisted in local books and v1 backups.
export const scopes = ['资源库 + 自定义模型', '仅资源库', '仅自定义模型', '全部可识别模型']
export const allModels = scopes[3]
export const onlyModels = '仅采集指定模型'
export const channels = ['官转', '自部署', '中转', '原厂', '官方资源', '号池']
export const unknownChannel = '未注明类型'
export const words = (value: string): string[] =>
  value
    .split(/[,，、\n;；]/)
    .map((v) => v.trim())
    .filter(Boolean)
export const norm = (value = ''): string =>
  value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
export const brandNames: Record<string, string> = {
  可灵kling: 'Kling',
  可灵: 'Kling',
  kling: 'Kling',
  minimax: 'MiniMax',
  minmax: 'MiniMax',
  deepseek: 'DeepSeek',
  深度求索: 'DeepSeek',
  ds: 'DeepSeek',
  glm: 'GLM',
  智谱: 'GLM',
  kimi: 'Kimi',
  月之暗面: 'Moonshot',
  moonshot: 'Moonshot',
  qwen: 'Qwen',
  通义千问: 'Qwen',
  通义: 'Qwen',
  wan: 'Wan',
  happywan: 'HappyWan',
  通义万相: 'Wan',
  万相: 'Wan',
  gpt: 'GPT',
  openai: 'OpenAI',
  claude: 'Claude',
  gemini: 'Gemini',
  grok: 'Grok',
  豆包: '豆包',
  doubao: '豆包',
  seedance: 'Seedance',
  sd: 'Seedance',
  即梦: '即梦',
  veo: 'Veo',
  sora: 'Sora',
  海螺: '海螺'
}
const aliasRoots = Object.keys(brandNames).sort((a, b) => b.length - a.length)
const modelRoot = new RegExp(
  '^(' +
    aliasRoots.join('|') +
    ')(?=$|[0-9]|[vrmkh][0-9]|chat|reasoner|coder|pro|flash|lite|mini|thinking|turbo|plus|max)'
)
export const modelKey = (value: string): string =>
  norm(value)
    .replace(/[-_](?=[a-z0-9])/g, '')
    .replace(modelRoot, (_, root: string) => brandNames[root].toLowerCase())

export function splitChannel(value: string): { channel: string; region: string } {
  const regions = new Set(
    (value.match(/海外版?|国外版?|国内版?/g) || []).map((r) =>
      r.startsWith('国内') ? '国内' : '海外'
    )
  )
  return {
    channel: value.replace(/海外版?|国外版?|国内版?/g, '').trim(),
    region: [...regions].join('/')
  }
}

export function catalogNames(resources: Resource[], extra: string): string {
  return [
    ...new Set([...words(extra), ...resources.flatMap((r) => [r.model, ...words(r.aliases)])])
  ].join('，')
}

export function aliasesFor(resources: Resource[]): Map<string, string> {
  const aliases = new Map<string, string>()
  for (const r of resources) {
    for (const name of [r.model, ...words(r.aliases)]) {
      const key = modelKey(name)
      const value = modelKey(r.model)
      aliases.set(key, aliases.has(key) && aliases.get(key) !== value ? '' : value)
    }
  }
  return aliases
}
