const SVG = 'http://www.w3.org/2000/svg'
const fill = (node, attributes, children) => {
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value))
  node.append(...children.flat().filter((child) => child !== null))
  return node
}

/** Makes an element. Text is always added as text, never as HTML. */
export const el = (tag, attributes = {}, ...children) => fill(document.createElement(tag), attributes, children)
export const svg = (tag, attributes = {}, ...children) => fill(document.createElementNS(SVG, tag), attributes, children)
