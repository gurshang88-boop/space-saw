import { el } from './build.js'

/** Opens a panel over the page and removes it once closed. Escape and clicking outside both close it. */
export function openPanel(content, label) {
  const panel = el('dialog', { 'aria-label': label }, content)
  panel.addEventListener('close', () => panel.remove())
  panel.addEventListener('click', (event) => { if (event.target === panel) panel.close() })
  document.body.append(panel)
  panel.showModal()
  return panel
}

const factBlock = (fact) => (typeof fact === 'string'
  ? el('p', {}, fact)
  : el('section', {}, el('h4', {}, fact.title), el('div', {}, fact.lines.map((line) => el('p', {}, line)))))

/** `facts` is a plain list of lines, or groups that each have a title and lines. */
export function openFacts(title, facts) {
  const close = el('button', { type: 'button', class: 'pill strong' }, 'Close')
  const panel = openPanel(el('div', { class: 'facts' }, el('h3', {}, title), facts.map(factBlock), close), title)
  // The browser jumps to the only button, at the very end. Start at the top instead.
  panel.scrollTop = 0
  close.addEventListener('click', () => panel.close())
}
