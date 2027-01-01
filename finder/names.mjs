/** Landfill names the way people say them. EPA's landfill list has proper names, and these rules spell out what it shortens. */
const STATE_CODE = 'A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|P[AR]|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]'
const bigAfterMc = [/\bMc([a-z])/g, (_, letter) => `Mc${letter.toUpperCase()}`]
/** Applied in this order. Each one fixes a kind of shorthand that shows up many times. */
const RULES = [
  [/^PBCSWA RRF Site #?(\d+)$/, 'Palm Beach County Landfill'],
  [/\s*\([^)]*\)$/, ''],
  [/,?\s+(llc|inc|incorporated|lp|corp|co)\.?$/i, ''],
  [/\b(MSW\s+)?S?LF\b|\bLndfll\b|\bLndfl\b|\bLandfil\b|\bLdfl\b|\bLf\b|\bSlf\b|\bMSWLF\b/g, 'Landfill'],
  [/\b(MSW|SW|Municipal Solid Waste|Sanitary|Subtitle D) Landfill\b/g, 'Landfill'],
  [/\b((Solid Waste )?(Recycling (and|&) )?Disposal (Facility|Complex)|Solid Waste Management Facility|RDF|SWMF)\b/g, 'Landfill'],
  [/\s+Phases? [IVX,\s\dand&-]+$/, ''], [/(Landfill)(\s+Landfill)+/g, '$1'],
  [/\bCnty\b|\bCo\.?(?=\s+(Regional|Landfill|Sanitary|Solid))/g, 'County'],
  [/\bFac$/, 'Facility'], [/\bMgmt\b/g, 'Management'], [/\bRd\b\.?/g, 'Road'], [/\bHts\b/g, 'Heights'], [/\s&\s/g, ' and '],
  bigAfterMc,
  [/^(Advanced Disposal|IESI|Waste Management)\s+(?!of\b)(?=.*Landfill)/, ''],
  [new RegExp(`\\s+(${STATE_CODE})$`), (whole, code, at, text) => (/landfill$/i.test(text.slice(0, at)) ? '' : whole)],
]
const TOWN_RULES = [[/\s*\(.*\)$/, ''], [/\s+Twp\.?$/, ''], [/^Ft\.?\s/, 'Fort '], bigAfterMc]
const apply = (rules, text) => rules.reduce((now, [from, to]) => now.replace(from, to), text).replace(/\s+/g, ' ').trim()

/** names is EPA's own list, by landfill number. A landfill missing from it keeps the name it reports under. */
export const sayName = ({ id, name }, names = {}) => apply(RULES, Object.hasOwn(names, id) ? names[id] : name)
export const sayTown = (city) => apply(TOWN_RULES, city)
