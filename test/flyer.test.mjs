import test from 'node:test'
import assert from 'node:assert/strict'
import { flyerPage, openFlyer } from '../web/js/flyer.js'
import { fakePage } from './help/page.mjs'
import { oneDay, sampleLandfill, sampleNear, underReport } from './help/sample.mjs'

const OFFICE = { office: 'Oregon Department of Environmental Quality', page: 'https://www.oregon.gov/deq/complaint', phone: '1-888-997-7888', what: 'File a complaint' }
const made = (t, parts = {}, language = 'en') => {
  fakePage(t)
  return flyerPage({ landfill: sampleLandfill(), near: sampleNear(), office: OFFICE, ...parts }, language).textContent
}

test('says the gap, who lives there and who to call', (t) => {
  const text = made(t)
  ;['Sample Hill Landfill', '10 times', '1,200 people and 2 schools', OFFICE.office, OFFICE.phone, 'oregon.gov/deq/complaint', 'not proof'].forEach((part) => assert.ok(text.includes(part), part))
})
test('says the same things in Spanish', (t) => {
  const text = made(t, {}, 'es')
  ;['¿Vive cerca del vertedero Sample Hill?', '10 veces', '1,200 personas y 2 escuelas', OFFICE.phone, '4 de julio de 2025', 'No prueba'].forEach((part) => assert.ok(text.includes(part), part))
  assert.doesNotMatch(text, /Reported|people|Who to/)
})
test('never says more was measured when it was not', (t) => {
  ['en', 'es'].forEach((language) => assert.doesNotMatch(made(t, { landfill: underReport() }, language), /0\.5|times what|veces/))
  assert.match(made(t, { landfill: oneDay() }), /on 1 day,/)
})
test('still works with no neighbors loaded and no office', (t) => {
  ['en', 'es'].forEach((language) => assert.doesNotMatch(made(t, { near: null, office: null }, language), /undefined|null|NaN/))
})
test('one button switches the language and back', (t) => {
  const page = fakePage(t)
  openFlyer({ landfill: sampleLandfill(), near: sampleNear(), office: OFFICE })
  const [panel] = page.body.children
  panel.button('Español').fire('click')
  assert.match(panel.textContent, /inspección/)
  panel.button('English').fire('click')
  assert.match(panel.textContent, /You can ask for an inspection/)
})
