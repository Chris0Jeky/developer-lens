import type { ResearchPack } from './researchPack.js'

type ValueKind = ResearchPack['feature_registry'][number]['value_kind']

export type FeatureUnitDiagnostic = {
  code: 'unit_kind_mismatch' | 'unit_not_profiled'
  path: string
  expected_kind: ValueKind | null
}

// These are the only unit/kind pairs emitted by the two invented producers.
// Map (not an object) keeps unrecognised identifiers such as "constructor" unclassified.
const observedUnits = new Map<string, ValueKind>([
  ['count', 'count'],
  ['synthetic_index', 'ratio'],
])

/** Advisory profile of a parsed v1 pack; never changes v1 or the standalone schema. */
export function diagnoseResearchPackUnits(pack: ResearchPack): FeatureUnitDiagnostic[] {
  const diagnostics: FeatureUnitDiagnostic[] = []
  for (const [i, feature] of pack.feature_registry.entries()) {
    const expected = observedUnits.get(feature.unit_code)
    if (expected === feature.value_kind) continue
    diagnostics.push({
      code: expected === undefined ? 'unit_not_profiled' : 'unit_kind_mismatch',
      path: `/feature_registry/${i}/unit_code`,
      expected_kind: expected ?? null,
    })
  }
  return diagnostics
}
