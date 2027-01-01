import { endStory } from './story/end.js'
import { evidenceStory } from './story/evidence.js'
import { fixStory } from './story/fix.js'
import { healthStory } from './story/health.js'
import { originalStory } from './story/original.js'
import { problemStory } from './story/problem.js'

/** The demo, in order. The names in the middle are what judges score, so everyone can see where the proof is. */
export const PARTS = ['The problem', 'Health impact', 'Evidence', 'Originality', 'The fix', 'It works', "What's next"]
const [PROBLEM, HEALTH, EVIDENCE, ORIGINAL, FIX, WORKS, NEXT] = PARTS.keys()

/** Each moment moves the real app and changes the words over it as things happen. */
export function makeMoments(data) {
  const from = (part, moments) => moments.map((play) => ({ part, play }))
  const { works, next } = endStory(data)
  return [
    ...from(PROBLEM, problemStory(data)), ...from(HEALTH, healthStory(data)), ...from(EVIDENCE, evidenceStory(data)), ...from(ORIGINAL, originalStory(data)),
    ...from(FIX, fixStory(data)), ...from(WORKS, works), ...from(NEXT, next),
  ]
}
