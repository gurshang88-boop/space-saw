import { el } from '../../build.js'

/** Big lines that slide in one after another: a name, and what stands behind it. */
export const LINE_MS = 620

export function createList({ title, rows, isChecked = false }) {
  const lines = rows.map(({ name, more }, at) => {
    const line = el('li', {}, isChecked ? el('i', { role: 'img', 'aria-label': 'Done' }) : el('em', {}, String(at + 1)), el('b', {}, name), el('p', {}, more))
    line.style.setProperty('--wait', `${(at + 1) * LINE_MS}ms`)
    return line
  })
  return { element: el('div', { class: isChecked ? 'list checked' : 'list' }, el('h3', {}, title), el(isChecked ? 'ul' : 'ol', {}, lines)), lasts: (rows.length + 1) * LINE_MS }
}
