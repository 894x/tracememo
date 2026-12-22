import type { Worksheet } from 'exceljs'
import Papa from 'papaparse'
import { unitPrice, priceUnit, pricedCost, currencies, costUnits } from './unitPrice'
import { type Resource } from './catalog'
import {
  blankResource,
  discountNumber,
  identity,
  resourceKey,
  updateResources,
  validate
} from './comparison'

const columns = {
  model: '模型名称',
  channel: '资源类型',
  region: '地区',
  discount: '拿货折扣',
  supplier: '供应商',
  enabled: '启用',
  track: '参与采集',
  preferred: '指定基准'
} as const
const fields = Object.keys(columns) as (keyof typeof columns)[]
const labels = Object.values(columns)
const maxRows = 5000
const fullLabels = [
  ...labels.slice(0, 3),
  '拿货价',
  ...labels.slice(4),
  '计价方式',
  '币种',
  '分辨率'
]

export function exportRows(resources: Resource[]): string[][] {
  const extended = !resources.length || resources.some((r) => unitPrice(r.discount))
  return [
    extended ? fullLabels : labels,
    ...resources.map((r) => {
      const price = unitPrice(r.discount)
      const values = fields.map((k) =>
        k === 'discount'
          ? price
            ? price.replace(/^[¥$]/, '').split('/')[0]
            : discountNumber(r.discount)
          : typeof r[k] === 'boolean'
            ? r[k]
              ? '是'
              : '否'
            : r[k]
      )
      if (extended)
        values.push(
          price ? '按' + priceUnit(price).split('/')[1] : '折扣',
          price
            ? price.startsWith('¥')
              ? '人民币'
              : price.startsWith('$')
                ? '美元'
                : '未注明'
            : '',
          price ? r.tier : ''
        )
      return values
    })
  ]
}

const widths = [27, 17, 13, 16, 23, 11, 15, 15, 15, 14, 15]
function formatHeader(sheet: Worksheet): void {
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.getRow(1).height = 29
  sheet.getRow(1).eachCell((cell, i) => {
    sheet.getColumn(i).width = widths[i - 1]
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: [1, 2, 4].includes(i) ? 'FF116863' : 'FF294565' }
    }
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
  })
}

function addInstructions(sheet: Worksheet): void {
  sheet.addRows([
    fullLabels,
    ['MiniMax M4', '官转', '海外', 7.8, '供应商 A', '是', '是', '否'],
    ['MiniMax M4', '自部署', '国内', 5.5, '供应商 B', '是', '是', '否'],
    ['Seedance 2.5', '官转', '国内', 0.35, '供应商 A', '是', '是', '否', '按秒', '人民币', '720P'],
    ['Seedance 2.5', '官转', '国内', 2, '供应商 A', '是', '是', '否', '按次', '人民币', '720P']
  ])
  formatHeader(sheet)
  for (let n = 2; n <= 5; n++) {
    const row = sheet.getRow(n)
    row.height = 25
    row.alignment = { horizontal: 'center', vertical: 'middle' }
    row.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: n % 2 ? 'FFF1F5FA' : 'FFE9F6F4' }
    }
  }
  const notes = [
    '填写说明  ·  仅导入第一张表，此页示例不会写入资源库。',
    '绿色表头为必填项。模型名称请带版本，资源类型可自定义，拿货价填数字，计价方式留空按折扣处理，例如 7.8 表示 7.8 折。',
    '按次、按秒等单价默认人民币。按型号、类型、地区、单位、币种和分辨率比价，未注明仅匹配未注明。',
    '同条件下有多个供应商时，请填写不同的供应商名称。相同条件且同一供应商会更新原记录。',
    '新增时，启用和参与采集默认是，指定基准默认否。更新时这三列留空会沿用原设置。',
    '每组可指定一个基准。未指定时取最低有效成本。单次最多导入 5000 条、5 MB，请把公式转换为值。'
  ]
  notes.forEach((note, i) => {
    const n = 7 + i
    sheet.mergeCells('A' + n + ':K' + n)
    const cell = sheet.getCell(n, 1)
    cell.value = note
    cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 }
    cell.font = { color: { argb: i ? 'FF294565' : 'FF116863' }, bold: !i, size: i ? 11 : 13 }
    sheet.getRow(n).height = 34
  })
}

export async function exportSheet(resources: Resource[], format: 'csv' | 'xlsx'): Promise<Blob> {
  const rows = exportRows(resources)
  if (format === 'csv')
    return new Blob(['\ufeff', Papa.unparse(rows, { escapeFormulae: true })], {
      type: 'text/csv;charset=utf-8'
    })
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  const sheet = workbook.addWorksheet('我的资源库')
  sheet.addRows(
    rows.map((row, i) =>
      i === 0
        ? row
        : row.map((value, j) => (j === fields.indexOf('discount') ? Number(value) : value))
    )
  )
  formatHeader(sheet)
  if (!resources.length) {
    for (let i = 2; i <= maxRows + 1; i++) {
      for (const col of [3, 6, 7, 8, 9, 10]) {
        sheet.getCell(i, col).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [
            col === 9
              ? '"折扣,' + costUnits.map((u) => '按' + u).join(',') + '"'
              : col === 10
                ? '"' + currencies.join(',') + '"'
                : col === 3
                  ? '"国内,海外"'
                  : '"是,否"'
          ],
          showErrorMessage: true,
          error: '请选择下拉项或留空'
        }
      }
    }
    addInstructions(workbook.addWorksheet('示例与填写说明'))
  }
  return new Blob([await workbook.xlsx.writeBuffer()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
}

export async function readSheet(file: File): Promise<string[][]> {
  if (file.size > 5 * 1024 * 1024) throw new Error('请选择 5 MB 以内的文件')
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy' })
    if (parsed.errors.length) throw new Error('CSV 格式有误，请检查分隔符、引号及 UTF-8 编码')
    return parsed.data
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('请选择 XLSX 或 UTF-8 CSV 文件')
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const sheet = workbook.worksheets[0]
  if (!sheet || sheet.rowCount > maxRows + 1 || sheet.columnCount > 100)
    throw new Error('请检查首张表，最多 5000 条资源、100 列')
  const rows: string[][] = []
  // Validation dropdowns can create thousands of empty rows. Keep physical
  // line numbers for errors, but only materialize rows that contain data.
  sheet.eachRow((row, number) => {
    const cells: string[] = []
    row.eachCell({ includeEmpty: true }, (cell) => {
      if (cell.formula) throw new Error('请将公式转为值后再导入，单元格 ' + cell.address)
      cells.push(
        typeof cell.value === 'number' && cell.numFmt?.includes('%')
          ? Number((cell.value * 100).toFixed(8)) + '%'
          : cell.text
      )
    })
    rows[number - 1] = cells
  })
  return rows
}

export function planImport(
  rows: string[][],
  resources: Resource[]
): { added: number; updated: number; resources: Resource[] } {
  const header =
    rows[0]?.map((s) =>
      ['拿货价', '拿货单价'].includes(s.trim()) ? columns.discount : s.trim()
    ) || []
  if (![columns.model, columns.channel, columns.discount].every((label) => header.includes(label)))
    throw new Error('首行需要「模型名称」「资源类型」「拿货价」，请点击「下载模板」获取空表')
  if (rows.length > maxRows + 1) throw new Error('一次最多导入 5000 条资源')
  if (new Set(header.filter(Boolean)).size !== header.filter(Boolean).length)
    throw new Error('表头有重名列')
  const existing = new Map<string, Resource | null>()
  for (const r of resources) {
    const key = identity(r)
    existing.set(key, existing.has(key) ? null : r)
  }
  const incoming = new Map<string, Resource>()
  const selected = new Set<string>()
  let added = 0
  rows.slice(1).forEach((cells, i) => {
    if (!cells.some((c) => c.trim())) return
    const line = '第 ' + (i + 2) + ' 行，'
    const r = { ...blankResource }
    for (const field of fields) {
      const value = cells[header.indexOf(columns[field])]?.trim() || ''
      if (field === 'enabled' || field === 'track' || field === 'preferred') {
        if (!value) continue
        if (!/^(是|否|启用|停用|1|0|true|false)$/i.test(value))
          throw new Error(line + columns[field] + '请填写是或否')
        r[field] = /^(是|启用|1|true)$/i.test(value)
      } else r[field] = value
    }
    const mode = cells[header.indexOf('计价方式')]?.trim() || ''
    const currency = cells[header.indexOf('币种')]?.trim() || ''
    const resolution = cells[header.indexOf('分辨率')]?.trim().toUpperCase() || ''
    const direct = unitPrice(r.discount)
    if (direct) {
      const symbol = direct.startsWith('¥') ? '人民币' : direct.startsWith('$') ? '美元' : '未注明'
      if ((mode && mode !== '按' + direct.split('/')[1]) || (currency && currency !== symbol))
        throw new Error(line + '拿货价与计价方式或币种不符')
      r.discount = direct
      r.tier = resolution
    } else if (mode && mode !== '折扣') {
      const unit = mode.replace(/^按/, '')
      if (!costUnits.includes(unit) || (currency && !currencies.includes(currency)))
        throw new Error(line + '计价方式或币种不支持')
      r.discount = pricedCost(r.discount, unit, currency || '人民币')
      if (!r.discount) throw new Error(line + '单价必须为正数')
      r.tier = resolution
    } else if (currency || resolution) throw new Error(line + '请为单价选择计价方式')
    const error = validate(r)
    if (error) throw new Error(line + error)
    const key = identity(r)
    const old = existing.get(key)
    if (old === null || incoming.has(key))
      throw new Error(line + '同一型号、类型、地区和供应商重复，请区分供应商或核对原记录')
    if (old) {
      r.id = old.id
      // The reduced sheet cannot express legacy metadata. Keep it on existing rows.
      r.aliases = old.aliases
      r.tier = old.tier
      r.basis = old.basis
      for (const field of ['enabled', 'track', 'preferred'] as const) {
        if (!cells[header.indexOf(columns[field])]?.trim()) r[field] = old[field]
      }
    } else added++
    if (r.preferred && r.enabled) {
      if (selected.has(resourceKey(r))) throw new Error(line + '同一条件只能指定一个基准')
      selected.add(resourceKey(r))
    }
    incoming.set(key, r)
  })
  if (!incoming.size) throw new Error('表格没有资源数据')
  return {
    added,
    updated: incoming.size - added,
    resources: updateResources(resources, [...incoming.values()])
  }
}
