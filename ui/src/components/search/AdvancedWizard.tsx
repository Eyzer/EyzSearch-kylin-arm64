/**
 * 高级搜索向导。
 *
 * 面向不熟悉 `& | ! ()` 语法的用户：每行填一个关键词、选一种关系，
 * 向导实时拼出等价的 DSL 串并回填搜索框（同时切到「高级」模式）。
 *
 * 语义模型与 stcore/src/dsl 一致：NOT > AND > OR。
 * 界面按「并且 / 或者 / 且不含」组织，生成时把 AND 与 NOT 收进同一分组，
 * OR 开新组，组内多于一个条件加括号 —— 保证所见即所得（从左到右读就是用户预期）。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import './search.css'

export interface AdvancedWizardProps {
  open: boolean
  /** 打开时的初始关键词（通常是当前搜索框内容） */
  initialQuery: string
  onClose: () => void
  /** 回填查询串：App 收到后切到高级模式并触发搜索 */
  onApply: (query: string) => void
}

type Op = 'and' | 'or' | 'not'

interface Cond {
  id: number
  op: Op
  text: string
  exact: boolean
}

const OP_LABEL: Record<Op, string> = {
  and: '并且（都要包含）',
  or: '或者（含其一即可）',
  not: '且不含（排除）',
}

/** 含空白或语法字符时必须加引号，否则会被拆成多个词 */
function needsQuote(s: string): boolean {
  return /[\s&|!()"]/.test(s)
}

/** 单条件 → 词面 */
function renderTerm(c: Cond): string {
  const text = c.text.trim()
  return c.exact || needsQuote(text) ? `"${text}"` : text
}

/** 条件列表 → DSL 串（空条件跳过） */
export function buildAdvancedQuery(conds: Cond[]): string {
  const valid = conds.filter((c) => c.text.trim() !== '')
  if (valid.length === 0) return ''
  const groups: string[][] = []
  let cur: string[] = []
  valid.forEach((c, i) => {
    const term = renderTerm(c)
    // 首条无条件关系，按 AND 处理
    const op: Op = i === 0 ? 'and' : c.op
    if (op === 'or' && cur.length > 0) {
      groups.push(cur)
      cur = []
    }
    cur.push(op === 'not' ? `!${term}` : term)
  })
  if (cur.length > 0) groups.push(cur)
  return groups
    .map((g) => (g.length > 1 ? `(${g.join(' & ')})` : g[0]))
    .join(' | ')
}

let seq = 1
function newCond(op: Op, text = ''): Cond {
  return { id: seq++, op, text, exact: false }
}

export default function AdvancedWizard({ open, initialQuery, onClose, onApply }: AdvancedWizardProps) {
  const [conds, setConds] = useState<Cond[]>([])
  const [err, setErr] = useState('')
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  // 每次打开重置：已有查询串直接塞进第一行，省得用户重打一遍
  useEffect(() => {
    if (!open) return
    setErr('')
    const seed = initialQuery.trim()
    setConds([newCond('and', seed)])
  }, [open, initialQuery])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const preview = useMemo(() => buildAdvancedQuery(conds), [conds])

  if (!open) return null

  const patch = (id: number, next: Partial<Cond>) =>
    setConds((list) => list.map((c) => (c.id === id ? { ...c, ...next } : c)))

  const remove = (id: number) => setConds((list) => list.filter((c) => c.id !== id))

  const add = () => {
    setConds((list) => [...list, newCond('and')])
    // 新行自动聚焦：等 DOM 落地
    window.setTimeout(() => inputRefs.current[conds.length]?.focus(), 0)
  }

  const apply = () => {
    if (conds.some((c) => c.text.includes('"') || c.text.includes('“') || c.text.includes('”'))) {
      setErr('关键词里不能带引号，请去掉后再试')
      return
    }
    if (!preview) {
      setErr('至少填一个关键词')
      return
    }
    setErr('')
    onApply(preview)
  }

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div
        className="wizard-dialog"
        role="dialog"
        aria-label="高级搜索向导"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="dialog-head">
          <span className="dialog-title">高级搜索向导</span>
          <button type="button" className="dialog-close" title="关闭" onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="wizard-body scroll-y">
          <p className="wizard-hint">
            一行填一个关键词，再选它和上一行的关系。向导会自动拼成高级语法，不用记符号。
          </p>

          <div className="wizard-step">
            <span className="wizard-step-no">1</span>填写关键词
          </div>

          <div className="wizard-rows">
            {conds.map((c, i) => (
              <div className="wizard-row" key={c.id}>
                {i === 0 ? (
                  <span className="wizard-op-static">条件</span>
                ) : (
                  <select
                    className="filter-select wizard-op"
                    value={c.op}
                    onChange={(e) => patch(c.id, { op: e.target.value as Op })}
                    title="与上一行的关系"
                  >
                    <option value="and">{OP_LABEL.and}</option>
                    <option value="or">{OP_LABEL.or}</option>
                    <option value="not">{OP_LABEL.not}</option>
                  </select>
                )}
                <input
                  ref={(el) => {
                    inputRefs.current[i] = el
                  }}
                  className="search-input wizard-input"
                  type="text"
                  value={c.text}
                  placeholder={i === 0 ? '例如：合同' : '例如：2024'}
                  onChange={(e) => patch(c.id, { text: e.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                />
                <label className="wizard-exact" title="整句精确匹配，不拆词">
                  <input
                    type="checkbox"
                    checked={c.exact}
                    onChange={(e) => patch(c.id, { exact: e.target.checked })}
                  />
                  整句
                </label>
                <button
                  type="button"
                  className="btn wizard-del"
                  title="删除这一行"
                  disabled={conds.length === 1}
                  onClick={() => remove(c.id)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="btn wizard-add" onClick={add}>
            ＋ 再加一个条件
          </button>

          <div className="wizard-step">
            <span className="wizard-step-no">2</span>确认生成的高级语句
          </div>
          <div className="wizard-preview" aria-live="polite">
            {preview || <span className="wizard-preview-empty">（还没有有效条件）</span>}
          </div>
          <p className="wizard-note">
            符号含义：&amp; 表示「并且」，| 表示「或者」，! 表示「不包含」，括号表示先算括号内。
          </p>

          {err && <div className="wizard-err">{err}</div>}
        </div>

        <footer className="dialog-foot">
          <span className="about-foot-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn primary" onClick={apply}>
            用这个条件搜索
          </button>
        </footer>
      </div>
    </div>
  )
}
