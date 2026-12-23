import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OWN_LOG_POLICY, ownLogPageViolations } from './ownLogPageGuard.js'

const page = readFileSync('your-log.html', 'utf8')

describe('the own-log page guard', () => {
  it('accepts the page as it is', () => {
    expect(ownLogPageViolations(page)).toEqual([])
  })

  it.each([
    ['usage collection', page.replace('<body>', '<body><script defer src="/developer-lens/pulseboard.js"></script>')],
    ['a policy that lets it connect', page.replace("default-src 'none'", "default-src 'none'; connect-src 'self'")],
    ['no policy', page.replace(OWN_LOG_POLICY, '')],
    ['a policy inside a comment', page.replace(/<meta\s+http-equiv[^>]*>/u, '<!-- $& -->')],
    ['a second policy', page.replace('</head>', '<meta http-equiv="Content-Security-Policy" content=""></head>')],
    ['a script before the policy', page.replace('<head>', '<head><script src="/x.js"></script>')],
  ])('refuses %s', (_, html) => {
    expect(html).not.toBe(page)
    expect(ownLogPageViolations(html)).not.toEqual([])
  })
})
