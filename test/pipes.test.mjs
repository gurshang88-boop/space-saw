import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { pipesOf } from '../finder/pipes.mjs'

const landfills = [{ facility_id: 1, does_lndfil_have_gas_clct: 'Y' }, { facility_id: 2, does_lndfil_have_gas_clct: 'N' }]
const system = (over = {}) => ({ facility_id: 1, number_of_wells: 395, est_gas_collection_efficiency: 0.920473, ...over })

test('gives the wells and the share of gas a landfill told the EPA', () => {
  assert.deepEqual(pipesOf(1, { landfills, systems: [system()] }), { wells: 395, share: 0.92 })
})
test('a landfill that said it has no pipes gets none', () => {
  assert.deepEqual(pipesOf(2, { landfills, systems: [] }), { wells: 0, share: 0 })
})
test('says nothing when the file does not say, or says something that makes no sense', () => {
  assert.equal(pipesOf(1, { landfills, systems: [] }), null)
  assert.equal(pipesOf(3, { landfills, systems: [] }), null)
  assert.equal(pipesOf(1, { landfills, systems: [system({ est_gas_collection_efficiency: 40 })] }), null)
  assert.equal(pipesOf(1, { landfills, systems: [system({ number_of_wells: null })] }), null)
})
test('every landfill on the map has an answer', () => {
  const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))
  dumps.forEach(({ id, pipes }) => assert.ok(pipes && pipes.share >= 0 && pipes.share <= 1, `${id} has no pipes answer`))
})
