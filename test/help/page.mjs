/** A very small stand-in for a web page, with only the parts our modules touch. It draws nothing. */
const FULL_BOX = { left: 0, top: 0, width: 100, height: 10 }

const styleOf = () => Object.defineProperty({}, 'setProperty', { value(name, value) { this[name] = String(value) } })

class Piece {
  constructor(tag) {
    Object.assign(this, { tag, inside: [], listeners: {}, attributes: new Map(), style: styleOf(), parent: null, disabled: false, box: FULL_BOX, typed: null, dataset: {}, isConnected: true })
  }

  get children() { return this.inside.filter((child) => child instanceof Piece) }
  get textContent() { return this.inside.map((child) => (child instanceof Piece ? child.textContent : child)).join('') }
  set textContent(text) { this.replaceChildren(String(text)) }
  get value() { return this.typed ?? this.getAttribute('value') ?? '' }
  set value(next) { this.typed = String(next) }
  get offsetHeight() { return this.box.height }
  get hidden() { return this.hasAttribute('hidden') }
  set hidden(isHidden) { this.toggleAttribute('hidden', isHidden) }
  get classes() { return (this.getAttribute('class') ?? '').split(' ').filter(Boolean) }
  get classList() {
    const keep = (names) => this.setAttribute('class', names.join(' '))
    const without = (name) => this.classes.filter((other) => other !== name)
    const toggle = (name, isOn = !this.classes.includes(name)) => keep(isOn ? [...without(name), name] : without(name))
    return { toggle, add: (name) => toggle(name, true), remove: (name) => toggle(name, false), contains: (name) => this.classes.includes(name) }
  }

  getAttribute(name) { return this.attributes.get(name) ?? null }
  setAttribute(name, value) { this.attributes.set(name, String(value)) }
  hasAttribute(name) { return this.attributes.has(name) }
  removeAttribute(name) { this.attributes.delete(name) }
  toggleAttribute(name, isOn = !this.hasAttribute(name)) { return isOn ? this.setAttribute(name, '') : this.removeAttribute(name) }

  append(...children) {
    children.forEach((child) => { if (child instanceof Piece) child.parent = this })
    this.inside = [...this.inside, ...children.map((child) => (child instanceof Piece ? child : String(child)))]
  }
  replaceChildren(...children) {
    this.inside = []
    this.append(...children)
  }
  remove() {
    if (this.parent) this.parent.inside = this.parent.inside.filter((child) => child !== this)
    this.parent = null
  }
  closest(tag) { return this.tag === tag ? this : this.parent?.closest(tag) ?? null }
  /** Everything inside, at any depth, that is this kind of element. */
  all(tag) { return this.children.flatMap((child) => [...(child.tag === tag ? [child] : []), ...child.all(tag)]) }
  /** The button with these exact words on it. */
  button(words) { return this.all('button').find((button) => button.textContent === words) ?? null }

  addEventListener(kind, listener) { this.listeners = { ...this.listeners, [kind]: [...(this.listeners[kind] ?? []), listener] } }
  /** Pretends something happened here, then to everything around it, the way a browser does. */
  fire(kind, about = {}) {
    const event = { type: kind, target: this, isStopped: false, isKept: false, preventDefault() { event.isStopped = true }, stopPropagation() { event.isKept = true }, ...about }
    for (let at = this; at && !event.isKept; at = at.parent) (at.listeners[kind] ?? []).forEach((listener) => listener(event))
    return event
  }

  getBoundingClientRect() { return this.box }
  setPointerCapture() {}
  focus() { globalThis.document.activeElement = this }
  blur() { this.fire('blur') }
  select() { this.isSelected = true }
  showModal() { this.isOpen = true }
  close() {
    this.isOpen = false
    this.fire('close')
  }
}

const lent = new Map()
/** Puts a value on globalThis for one test, and puts back what was there before. */
export function lend(t, name, value) {
  if (!lent.has(name)) {
    lent.set(name, Object.getOwnPropertyDescriptor(globalThis, name))
    t.after(() => {
      const before = lent.get(name)
      lent.delete(name)
      return before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]
    })
  }
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

/** Gives a test its own empty page. "heights" and "widths" say how big some parts of the page are, by selector. */
export function fakePage(t, { width = 1440, height = 900, heights = {}, widths = {}, edge = 0 } = {}) {
  const page = {
    body: new Piece('body'), activeElement: null,
    createElement: (tag) => new Piece(tag),
    createElementNS: (_, tag) => new Piece(tag),
    querySelector: (selector) => (selector in heights || selector in widths ? { offsetHeight: heights[selector] ?? 0, offsetWidth: widths[selector] ?? 0, offsetLeft: edge } : null),
  }
  lend(t, 'document', page)
  lend(t, 'window', { innerWidth: width, innerHeight: height, print() { page.printed = (page.printed ?? 0) + 1 } })
  return page
}
