import {
  aliasesFor,
  allModels,
  brandNames,
  modelKey,
  onlyModels,
  scopes,
  words,
  type Resource
} from './catalog'
import type { Rule } from './quotes'

const providers: Record<string, string[]> = {
  openai: ['gpt', 'openai', 'sora'],
  moonshot: ['kimi', 'moonshot'],
  anthropic: ['claude'],
  google: ['gemini', 'veo'],
  谷歌: ['gemini', 'veo'],
  阿里: ['qwen', 'wan'],
  阿里云: ['qwen', 'wan'],
  字节: ['豆包', 'seedance', '即梦'],
  字节跳动: ['豆包', 'seedance', '即梦']
}
const labels = new Map(Object.values(brandNames).map((v) => [v.toLowerCase(), v]))
// Only split an ordinary space between recognisable names, not inside "Kimi K2".
const separator = new RegExp(
  '\\s+(?=(?:' + Object.keys(brandNames).join('|') + ')(?![a-z])|(?:deepseek|kimi|ds)[vrk]\\d)',
  'i'
)
export function modelTerms(value = ''): string[] {
  const values = words(value.normalize('NFKC')).flatMap((part) => {
    const [short, full] = part.split('=')
    if (full && modelKey(short) === modelKey(full)) return [full.trim()]
    return part.split(separator)
  })
  return [...new Map(values.map((v) => [modelKey(v), v])).values()].filter((v) => modelKey(v))
}

export function normalizeScope(rule: Rule, resources: Resource[]): Rule {
  if (rule.scope === onlyModels || rule.scope === allModels) return rule
  const libraryOnly = rule.scope === scopes[1]
  const withResources = rule.scope !== scopes[2]
  const all = withResources && !libraryOnly && !resources.length && !modelTerms(rule.custom).length
  return {
    ...rule,
    scope: all ? allModels : onlyModels,
    withResources: !all && withResources,
    // In old library-only rules the saved custom field was dictionary-only.
    brands: libraryOnly ? [rule.brands, rule.custom].filter(Boolean).join('，') : rule.brands,
    custom: libraryOnly ? '' : rule.custom
  }
}
export function trackedModels(resources: Resource[]): Map<string, string> {
  return new Map(
    resources.filter((r) => r.enabled && r.track).map((r) => [modelKey(r.model), r.model])
  )
}
export function selection(rule: Rule, resources: Resource[]): string[] {
  const settings = normalizeScope(rule, resources)
  const terms = modelTerms(settings.custom)
  if (settings.scope === onlyModels && settings.withResources) {
    const excluded = new Set(settings.excludedModels?.map(modelKey))
    for (const [id, name] of trackedModels(resources)) if (!excluded.has(id)) terms.push(name)
  }
  return terms
}
function expand(key: string): string[] {
  const provider = Object.prototype.hasOwnProperty.call(providers, key) ? providers[key] : undefined
  if (provider) return provider
  if (/^[a-z]{3,}$/.test(key)) {
    const matching = [...labels.keys()].filter((brand) => brand.startsWith(key))
    if (matching.length === 1) return matching
  }
  return [key]
}
export function describeTerm(term: string): string {
  const key = modelKey(term)
  const keys = expand(key)
  if (keys.every((k) => labels.has(k)))
    return keys.map((k) => labels.get(k)).join(' / ') + ' 全系列'
  for (const [prefix, brand] of labels) {
    if (key.startsWith(prefix))
      return (
        brand + ' ' + key.slice(prefix.length).replace(/^[vrmkh](?=\d)/, (c) => c.toUpperCase())
      )
  }
  return term
}
export function modelMatcher(terms: string[], resources: Resource[]): (name: string) => boolean {
  const aliases = aliasesFor(resources)
  const canonical = (value: string): string => {
    const key = modelKey(value)
    return aliases.get(key) || key
  }
  const targets = new Set(terms.flatMap((term) => expand(canonical(term))))
  // The entire family or a version prefix may match. Never split a numeric
  // token (M4 vs M40, 2.5 vs 2.50). Cost comparison remains exact.
  return (name) => {
    if (!targets.size) return false
    const key = canonical(name)
    if (targets.has(key)) return true
    for (let i = 1; i < key.length; i++) {
      if (/\d/.test(key[i]) && /\d/.test(key[i - 1])) continue
      if (/[a-z]/.test(key[i - 1]) && /[a-z]/.test(key[i]) && !labels.has(key.slice(0, i))) continue
      if (targets.has(key.slice(0, i))) return true
    }
    return false
  }
}
export function dictionaryNames(rule: Rule): string {
  return [...words(rule.brands), ...modelTerms(rule.custom)]
    .filter(
      (name) =>
        !Object.prototype.hasOwnProperty.call(providers, modelKey(name)) ||
        labels.has(modelKey(name))
    )
    .join('，')
}
