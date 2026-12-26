import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ResearchPackSchema } from './researchPack.js'
import { diagnoseResearchPackUnits } from './researchPackUnits.js'

const fixture = ResearchPackSchema.parse(JSON.parse(
  readFileSync('research-contracts/research-pack/v1/invented.fixture.json', 'utf8'),
))
const kinds = ['count', 'duration_hours', 'ratio', 'category', 'boolean'] as const
const units = ['count', 'synthetic_index', 'hours', 'COUNT', 'constructor'] as const

describe('invented ResearchPack unit profile, advisory only', () => {
  it('keeps the original fixture clean', () => {
    expect(diagnoseResearchPackUnits(fixture)).toEqual([])
  })
  it('does not invent restrictions for an empty registry', () => {
    expect(diagnoseResearchPackUnits(ResearchPackSchema.parse({ ...fixture, feature_registry: [] }))).toEqual([])
  })
  for (const value_kind of kinds) {
    it(`matches anchored pairs and preserves unprofiled units for ${value_kind}`, () => {
      const expectedKinds = ['count', 'ratio', null, null, null]
      const registry = units.map((unit_code, i) => ({
        ...fixture.feature_registry[0], feature_id: `DL.WEEK.UNIT_${i}.v1`, value_kind, unit_code,
      }))
      const pack = ResearchPackSchema.parse({ ...fixture, feature_registry: registry })
      const bytes = JSON.stringify(pack)
      expect(diagnoseResearchPackUnits(pack)).toEqual(expectedKinds.flatMap((expected, i) =>
        expected === value_kind ? [] : [{
          code: expected === null ? 'unit_not_profiled' : 'unit_kind_mismatch',
          path: `/feature_registry/${i}/unit_code`,
          expected_kind: expected,
        }],
      ))
      expect(JSON.stringify(pack)).toBe(bytes)
    })
  }
})
