import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, it } from 'vitest'
import {
  RELATION_NAMES,
  RESEARCH_PACK_INTERPRETATION_CODES,
  ResearchPackSchema,
  TimeWindowSchema,
} from './researchPack.js'
import { renderResearchPackFiles } from '../scripts/generateResearchPack.js'

const fixturePath = resolve('research-contracts', 'research-pack', 'v1', 'invented.fixture.json')
const schemaPath = resolve('research-contracts', 'research-pack', 'v1', 'schema.json')

async function fixtureValue(): Promise<Record<string, any>> {
  return JSON.parse(await readFile(fixturePath, 'utf8')) as Record<string, any>
}

function presentRelation(digestCharacter: string, rowCount = 1): Record<string, any> {
  return {
    state: 'present',
    schema_id: 'developer-lens.repository-week.v1',
    row_count: rowCount,
    artifact: {
      sha256: `sha256:${digestCharacter.repeat(64)}`,
      size_bytes: 1,
      media_type: 'application/x-parquet',
    },
    reason_code: null,
  }
}

function c1AvailabilityWindow() {
  return {
    state: 'present',
    window: {
      start: '2024-08-05T00:00:00Z',
      end: '2026-08-03T00:00:00Z',
    },
    reason_code: null,
  }
}

function c1Fixture(fixture: Record<string, any>): Record<string, any> {
  const availability = c1AvailabilityWindow()
  return {
    ...fixture,
    classification: 'C1',
    generated_at: '2026-08-03T00:00:00Z',
    temporal_availability: {
      event: availability,
      collection: structuredClone(availability),
      feature: structuredClone(availability),
    },
  }
}

// strict:false only relaxes ajv's strictTypes authoring lint (the generated conditional
// subschemas carry no `type`); it does not weaken any validation keyword exercised here.
async function standaloneValidate() {
  const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
  return new Ajv2020({ allErrors: true, strict: false }).compile(schema)
}

describe('ResearchPack v1 producer contract', () => {
  it('round-trips the deterministic invented C0 fixture with exactly seven relation slots', async () => {
    const parsed = ResearchPackSchema.parse(await fixtureValue())
    expect(parsed.schema_version).toBe('DeveloperLensResearchPack.v1')
    expect(parsed.classification).toBe('C0')
    expect(Object.keys(parsed.relations)).toEqual([...RELATION_NAMES])
    expect(parsed.relations.repository_week.state).toBe('intentionally_omitted')
  })

  it('rejects unknown fields, non-Z/provider/person/path values, zero-as-missing, and wrong IDs', async () => {
    const fixture = await fixtureValue()

    expect(() => ResearchPackSchema.parse({ ...fixture, unexpected: true })).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        generated_at: '2026-08-06T12:00:00+01:00',
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        provenance: { ...fixture.provenance, producer_code: 'openai' },
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        feature_registry: [
          { ...fixture.feature_registry[0], feature_id: 'DL.PERSON.PRODUCTIVITY.v1' },
        ],
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        relations: {
          ...fixture.relations,
          repository_week: { ...fixture.relations.repository_week, row_count: 0 },
        },
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        relations: {
          ...fixture.relations,
          repository_week: {
            state: 'present',
            schema_id: 'developer-lens.wrong.v1',
            row_count: 1,
            artifact: { sha256: `sha256:${'a'.repeat(64)}`, size_bytes: 1, media_type: 'application/x-parquet' },
            reason_code: null,
          },
        },
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        relations: {
          ...fixture.relations,
          coverage: { ...fixture.relations.coverage, path: 'C:\\private.parquet' },
        },
      }),
    ).toThrow()
  })

  it('keeps generated schema and fixture bytes deterministic and drift-free', async () => {
    const rendered = renderResearchPackFiles()
    expect(rendered.schema).toBe(await readFile(schemaPath, 'utf8'))
    expect(rendered.fixture).toBe(await readFile(fixturePath, 'utf8'))
    expect(renderResearchPackFiles()).toEqual(rendered)
  })

  it('keeps person-scoring prohibition case-insensitive in the standalone JSON Schema', async () => {
    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const pattern = schema.properties.feature_registry.items.properties.feature_id.pattern as string
    const featureId = new RegExp(pattern)

    expect(featureId.test('DL.PERSON.PRODUCTIVITY.v1')).toBe(false)
    expect(featureId.test('DL.DEVELOPER.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.CONTRIBUTOR.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.AUTHOR.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.REVIEWER.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.INDIVIDUAL.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.DEVELOPERS.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.developerOutput.v1')).toBe(false)
    expect(featureId.test('DL.developerURL.v1')).toBe(false)
    expect(featureId.test('DL.DEVELOPERURL.v1')).toBe(false)
    expect(featureId.test('DL.AUTHORVELOCITY.v1')).toBe(false)
    expect(featureId.test('DL.ENGINEERSVELOCITY.v1')).toBe(false)
    expect(featureId.test('DL.AUTHORURL.v1')).toBe(false)
    expect(featureId.test('DL.AUTHORSURL.v1')).toBe(false)
    expect(featureId.test('DL.ENGINEERURL.v1')).toBe(false)
    expect(featureId.test('DL.ENGINEERSURL.v1')).toBe(false)
    expect(featureId.test('DL.SENIORITIESURL.v1')).toBe(false)
    expect(featureId.test('DL.TEAM_MEMBERURL.v1')).toBe(false)
    expect(featureId.test('DL.USER_LOGINURL.v1')).toBe(false)
    expect(featureId.test('DL.reviewersResponseHours.v1')).toBe(false)
    expect(featureId.test('DL.TEAM_MEMBERS.OUTPUT.v1')).toBe(false)
    expect(featureId.test('DL.userLoginCount.v1')).toBe(false)
    expect(featureId.test('DL.REPO.HEALTH.SCORE.v1')).toBe(false)
    expect(featureId.test('DL.healthURL.v1')).toBe(false)
    expect(featureId.test('DL.HEALTHURL.v1')).toBe(false)
    expect(featureId.test('DL.PORT.ENGAGEMENT.v1')).toBe(false)
    expect(featureId.test('DL.engagementURL.v1')).toBe(false)
    expect(featureId.test('DL.ENGAGEMENTURL.v1')).toBe(false)
    expect(featureId.test('DL.WEEK.HOURS.WORKED.v1')).toBe(false)
    expect(featureId.test('DL.WEEK.BUS.FACTOR.v1')).toBe(false)
    expect(featureId.test('DL.WEEK.CHANGE_COUNT.v1')).toBe(true)
    expect(featureId.test('DL.WEEK.AUTHORIZATION_STATE.v1')).toBe(true)
    expect(featureId.test('DL.ENGINEERING_STATE.v1')).toBe(true)
    expect(featureId.test('DL.AUTHORITATIVE_STATE.v1')).toBe(true)
    expect(featureId.test('DL.WEEK.INACTIVITY_SPAN.v1')).toBe(true)
    expect(featureId.test('DL.PULL_REQUEST.INTEGRATING_WINDOW.v1')).toBe(true)
  })

  it('rejects person-oriented feature tokens in every separator and requires a recognized no-person code', async () => {
    const fixture = await fixtureValue()
    const feature = fixture.feature_registry[0]

    for (const featureId of [
      'DL.DEVELOPER.OUTPUT.v1',
      'DL.CONTRIBUTOR.OUTPUT.v1',
      'DL.AUTHOR.OUTPUT.v1',
      'DL.REVIEWER.OUTPUT.v1',
      'DL.INDIVIDUAL.OUTPUT.v1',
      'DL.DEVELOPERS.OUTPUT.v1',
      'DL.developerOutput.v1',
      'DL.developerURL.v1',
      'DL.DEVELOPERURL.v1',
      'DL.AUTHORVELOCITY.v1',
      'DL.ENGINEERSVELOCITY.v1',
      'DL.AUTHORURL.v1',
      'DL.AUTHORSURL.v1',
      'DL.ENGINEERURL.v1',
      'DL.ENGINEERSURL.v1',
      'DL.SENIORITIESURL.v1',
      'DL.TEAM_MEMBERURL.v1',
      'DL.USER_LOGINURL.v1',
      'DL.reviewersResponseHours.v1',
      'DL.TEAM_MEMBERS.OUTPUT.v1',
      'DL.userLoginCount.v1',
      'DL.REPO.HEALTH.SCORE.v1',
      'DL.healthURL.v1',
      'DL.HEALTHURL.v1',
      'DL.PORT.ENGAGEMENT.v1',
      'DL.engagementURL.v1',
      'DL.ENGAGEMENTURL.v1',
      'DL.WEEK.HOURS.WORKED.v1',
      'DL.WEEK.BUS.FACTOR.v1',
    ]) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          feature_registry: [{ ...feature, feature_id: featureId }],
        }),
      ).toThrow()
    }

    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        feature_registry: [{ ...feature, feature_id: 'DL.WEEK.AUTHORIZATION_STATE.v1' }],
      }),
    ).not.toThrow()
    for (const featureId of [
      'DL.WEEK.INACTIVITY_SPAN.v1',
      'DL.PULL_REQUEST.INTEGRATING_WINDOW.v1',
    ]) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          feature_registry: [{ ...feature, feature_id: featureId }],
        }),
      ).not.toThrow()
    }
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        feature_registry: [{ ...feature, prohibited_interpretation_codes: ['ALLOW_PERSON_RANKING'] }],
      }),
    ).toThrow()
    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        feature_registry: [
          { ...feature, prohibited_interpretation_codes: ['NOT_PRODUCTIVITY', 'NOT_EFFORT'] },
        ],
      }),
    ).toThrow()
  })

  it('rejects inflected or concatenated person subjects and shared forbidden constructs while preserving safe system words', async () => {
    const fixture = await fixtureValue()
    const feature = fixture.feature_registry[0]
    const rejected = [
      'DL.DEVELOPERS.OUTPUT.v1',
      'DL.developerOutput.v1',
      'DL.DEVELOPEROUTPUT.v1',
      'DL.REVIEWER.RESPONSE_HOURS.v1',
      'DL.reviewerResponseHours.v1',
      'DL.INDIVIDUALOUTPUT.v1',
      'DL.PERSONAL.OUTPUT.v1',
      'DL.TEAMMEMBER.OUTPUT.v1',
      'DL.TEAM_MEMBERS.OUTPUT.v1',
      'DL.teamMembers.OUTPUT.v1',
      'DL.TEAMMEMBERS.OUTPUT.v1',
      'DL.USER_LOGINS.COUNT.v1',
      'DL.userLogins.COUNT.v1',
      'DL.user-logins.COUNT.v1',
      'DL.REPO.HEALTH.SCORE.v1',
      'DL.PORT.ENGAGEMENT.v1',
    ]
    for (const featureId of rejected) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          feature_registry: [{ ...feature, feature_id: featureId }],
        }),
      ).toThrow()
    }

    for (const featureId of [
      'DL.WEEK.AUTHORIZATION_STATE.v1',
      'DL.WEEK.INACTIVITY.v1',
      'DL.WEEK.INTEGRATING.v1',
      'DL.ENGINEERING_STATE.v1',
      'DL.AUTHORITATIVE_STATE.v1',
    ]) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          feature_registry: [{ ...feature, feature_id: featureId }],
        }),
      ).not.toThrow()
    }

    for (const unitCode of [
      'developer_hours',
      'person_hours',
      'reviewer_response_hours',
      'contributor_output',
      'team_members',
      'teamMembers',
      'teammembers',
      'user-logins',
      'userLogins',
    ]) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          feature_registry: [{ ...feature, unit_code: unitCode }],
        }),
      ).toThrow()
    }

    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const pattern = new RegExp(schema.properties.feature_registry.items.properties.feature_id.pattern as string)
    for (const featureId of rejected) expect(pattern.test(featureId)).toBe(false)
    for (const featureId of [
      'DL.WEEK.AUTHORIZATION_STATE.v1',
      'DL.WEEK.INACTIVITY.v1',
      'DL.WEEK.INTEGRATING.v1',
    ]) {
      expect(pattern.test(featureId)).toBe(true)
    }
    const unitPattern = new RegExp(schema.properties.feature_registry.items.properties.unit_code.pattern as string)
    for (const unitCode of [
      'developer_hours',
      'person_hours',
      'reviewer_response_hours',
      'contributor_output',
      'team_members',
      'teamMembers',
      'teammembers',
      'user-logins',
      'userLogins',
    ]) {
      expect(unitPattern.test(unitCode)).toBe(false)
    }
  })

  it('publishes the closed interpretation-code vocabulary and required no-person code in JSON Schema', async () => {
    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const codes = schema.properties.feature_registry.items.properties.prohibited_interpretation_codes

    expect(codes.items.enum).toEqual([...RESEARCH_PACK_INTERPRETATION_CODES])
    expect(codes.contains).toEqual({ const: 'NOT_PERSON_MEASURE' })
  })

  it('anchors C1 generated_at to the UTC Monday start of its ISO week', async () => {
    const fixture = await fixtureValue()

    expect(() =>
      ResearchPackSchema.parse({
        ...fixture,
        classification: 'C1',
        generated_at: '2026-08-03T00:00:00Z',
      }),
    ).not.toThrow()
    for (const generatedAt of ['2026-08-03T12:00:00Z', '2026-08-04T00:00:00Z']) {
      expect(() =>
        ResearchPackSchema.parse({
          ...fixture,
          classification: 'C1',
          generated_at: generatedAt,
        }),
      ).toThrow()
    }

    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    expect(schema.allOf[0].then.properties.generated_at.pattern).toBe(
      '^\\d{4}-\\d{2}-\\d{2}T00:00:00Z$',
    )
  })

  it('floors every present C1 availability boundary and applies the rolling 36-month cutoff', async () => {
    const fixture = c1Fixture(await fixtureValue())
    expect(() => ResearchPackSchema.parse(fixture)).not.toThrow()

    for (const boundary of ['start', 'end'] as const) {
      const invalid = c1Fixture(await fixtureValue())
      invalid.temporal_availability.event.window[boundary] = '2024-08-06T00:00:00Z'
      expect(() => ResearchPackSchema.parse(invalid)).toThrow()
    }

    const tooOld = c1Fixture(await fixtureValue())
    tooOld.temporal_availability.event.window.start = '2023-07-31T00:00:00Z'
    expect(() => ResearchPackSchema.parse(tooOld)).toThrow(/36 UTC calendar months/)

    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const floorRule = schema.allOf.find((rule: any) =>
      String(rule.then?.$comment ?? '').includes('operational availability'),
    )
    expect(floorRule.then.properties.temporal_availability.properties.event.properties.window.properties.start.pattern).toBe(
      '^\\d{4}-\\d{2}-\\d{2}T00:00:00Z$',
    )
    expect(String(floorRule.then.$comment)).toContain('36 UTC calendar months')
  })

  it('requires nonempty coverage whenever any analytical relation has rows', async () => {
    const fixture = c1Fixture(await fixtureValue())
    fixture.relations.repository_week = presentRelation('a')
    expect(() => ResearchPackSchema.parse(fixture)).toThrow(/nonempty present coverage/)

    const c0FixtureValue = await fixtureValue()
    c0FixtureValue.relations.repository_week = presentRelation('a')
    expect(() => ResearchPackSchema.parse(c0FixtureValue)).toThrow(/nonempty present coverage/)

    const covered = c1Fixture(await fixtureValue())
    covered.relations.repository_week = presentRelation('a')
    covered.relations.coverage = {
      ...presentRelation('b'),
      schema_id: 'developer-lens.coverage.v1',
    }
    expect(() => ResearchPackSchema.parse(covered)).not.toThrow()

    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const coverageRules = schema.allOf.filter((rule: any) =>
      String(rule.then?.$comment ?? '').includes('nonempty analytical relation'),
    )
    expect(coverageRules).toHaveLength(6)
  })

  // The lab runs the same cases in tests/test_contracts.py; change both together.
  it.each<[string, RegExp, (pack: Record<string, any>) => void]>([
    ['a window that ends after the pack was made', /may not end after generated_at/, (pack) => {
      pack.temporal_availability.feature.window.end = '2026-08-10T00:00:00Z'
    }],
    ['a window boundary off the ISO week', /must be the UTC Monday start/, (pack) => {
      pack.temporal_availability.event.window.start = '2024-08-06T00:00:00Z'
    }],
    ['a window older than 36 months', /more than 36 UTC calendar months/, (pack) => {
      pack.temporal_availability.collection.window.start = '2023-07-31T00:00:00Z'
    }],
    ['rows without a coverage relation', /require a nonempty present coverage relation/, (pack) => {
      pack.relations.repository_week = presentRelation('b')
    }],
    ['rows with an empty coverage relation', /require a nonempty present coverage relation/, (pack) => {
      pack.relations.repository_week = presentRelation('b')
      pack.relations.coverage = { ...presentRelation('c', 0), schema_id: 'developer-lens.coverage.v1' }
    }],
    ['a present relation with an empty file', /must not be empty/, (pack) => {
      pack.relations.coverage = { ...presentRelation('c'), schema_id: 'developer-lens.coverage.v1' }
      pack.relations.coverage.artifact.size_bytes = 0
    }],
  ])('rejects %s', async (_case, message, change) => {
    const pack = c1Fixture(await fixtureValue())
    expect(ResearchPackSchema.safeParse(pack).success).toBe(true)
    change(pack)
    expect(() => ResearchPackSchema.parse(pack)).toThrow(message)
  })

  it('refuses a window that outlives the pack, by a microsecond and in an invented C0 pack too', async () => {
    const pack = await fixtureValue()
    pack.temporal_availability.event.window.end = pack.generated_at
    expect(ResearchPackSchema.safeParse(pack).success).toBe(true)
    pack.temporal_availability.event.window.end = pack.generated_at.replace('Z', '.000001Z')
    expect(() => ResearchPackSchema.parse(pack)).toThrow(/may not end after generated_at/)
  })

  it('keeps availability and relation state invariants in runtime and standalone schema', async () => {
    const fixture = await fixtureValue()
    const invalidAvailability = structuredClone(fixture)
    invalidAvailability.temporal_availability.event = {
      state: 'absent',
      window: { start: '2025-01-06T00:00:00Z', end: '2025-12-29T00:00:00Z' },
      reason_code: 'NOT_AVAILABLE',
    }
    expect(() => ResearchPackSchema.parse(invalidAvailability)).toThrow()

    const invalidRelation = structuredClone(fixture)
    invalidRelation.relations.repository_week = {
      state: 'present',
      schema_id: null,
      row_count: null,
      artifact: null,
      reason_code: null,
    }
    expect(() => ResearchPackSchema.parse(invalidRelation)).toThrow()

    const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as Record<string, any>
    const availabilityRules = schema.allOf.filter((rule: any) =>
      String(rule.then?.$comment ?? '').includes('availability requires'),
    )
    expect(availabilityRules).toHaveLength(6)
    expect(availabilityRules.some((rule: any) => rule.then.properties.temporal_availability.properties.event)).toBe(true)
    const relationRules = schema.allOf.filter((rule: any) =>
      String(rule.then?.$comment ?? '').includes('relations require'),
    )
    expect(relationRules).toHaveLength(14)
    expect(relationRules.some((rule: any) => rule.then.properties.relations.properties.coverage)).toBe(true)
  })

  it('orders far-future microseconds exactly and rejects invalid calendar dates', () => {
    expect(() =>
      TimeWindowSchema.parse({
        start: '9999-12-31T23:59:59.000000Z',
        end: '9999-12-31T23:59:59.000001Z',
      }),
    ).not.toThrow()
    expect(() =>
      TimeWindowSchema.parse({
        start: '9999-02-29T00:00:00Z',
        end: '9999-03-01T00:00:00Z',
      }),
    ).toThrow()
  })
})

describe('ResearchPack v1 standalone Draft 2020-12 cross-field parity (issue #181)', () => {
  it('accepts the committed invented fixture in the standalone Draft 2020-12 validator', async () => {
    const validate = await standaloneValidate()
    const fixture = await fixtureValue()
    expect(validate(fixture), JSON.stringify(validate.errors)).toBe(true)
  })

  it('rejects an omitted relation that carries a present-relation field (row_count: 0)', async () => {
    const validate = await standaloneValidate()
    const fixture = await fixtureValue()
    const invalid = structuredClone(fixture)
    invalid.relations.repository_week = { ...invalid.relations.repository_week, row_count: 0 }
    expect(validate(invalid)).toBe(false)
    expect(() => ResearchPackSchema.parse(invalid)).toThrow()
  })

  it('rejects a present relation carrying the wrong relation-specific schema_id', async () => {
    const validate = await standaloneValidate()
    const fixture = await fixtureValue()
    const covered = structuredClone(fixture)
    covered.relations.repository_week = presentRelation('a')
    covered.relations.coverage = { ...presentRelation('b'), schema_id: 'developer-lens.coverage.v1' }
    // Baseline (both present with the correct schema_id) is valid in both validators.
    expect(validate(covered), JSON.stringify(validate.errors)).toBe(true)
    expect(() => ResearchPackSchema.parse(covered)).not.toThrow()

    // A nonexistent schema_id is rejected by both validators.
    const nonexistent = structuredClone(covered)
    nonexistent.relations.repository_week.schema_id = 'developer-lens.wrong.v1'
    expect(validate(nonexistent)).toBe(false)
    expect(() => ResearchPackSchema.parse(nonexistent)).toThrow()

    // A valid-but-mismatched OTHER relation's schema_id is also rejected by both validators.
    const swapped = structuredClone(covered)
    swapped.relations.repository_week.schema_id = 'developer-lens.coverage.v1'
    expect(validate(swapped)).toBe(false)
    expect(() => ResearchPackSchema.parse(swapped)).toThrow()
  })

  it('documents the reversed-window rule as runtime-validation-only (Draft 2020-12 cannot express it)', async () => {
    const validate = await standaloneValidate()
    const fixture = await fixtureValue()
    const reversed = structuredClone(fixture)
    reversed.temporal_availability.event = {
      state: 'present',
      window: { start: '2025-12-29T00:00:00Z', end: '2025-01-06T00:00:00Z' },
      reason_code: null,
    }
    // The authoritative runtime validator rejects an end-before-start window ...
    expect(() => ResearchPackSchema.parse(reversed)).toThrow()
    // ... but standard Draft 2020-12 has no cross-field comparison keyword, so the standalone
    // schema accepts it. This asserts the documented necessary-but-not-sufficient boundary; see
    // research-contracts/research-pack/v1/README.md.
    expect(validate(reversed)).toBe(true)
  })
})
