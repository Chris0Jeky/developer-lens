import { usageInstrumentationViolations } from './usageInstrumentationGuard.js'

/**
 * What the browser may do on the page that reads a visitor's own Git log: run and style itself from
 * its own files. No connection, frame, form or worker, and no HTML built from text.
 */
export const OWN_LOG_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'"

/** Checks the built page. `scripts/ownLogSmoke.mjs` proves the same promises in a real browser. */
export function ownLogPageViolations(html: string): string[] {
  const violations = usageInstrumentationViolations('your-log.html', html)
  // A policy inside a comment is no policy.
  const live = html.replace(/<!--[\s\S]*?-->/gu, '').replace(/\s+/gu, ' ')
  const policy = live.indexOf(`<meta http-equiv="Content-Security-Policy" content="${OWN_LOG_POLICY}"`)
  const loads = live.search(/<(?:script|link)\b/iu)
  if (policy < 0) violations.push('your-log.html does not carry its content security policy')
  // A policy in the page only covers what comes after it.
  else if (loads >= 0 && loads < policy) violations.push('your-log.html loads something before its policy')
  if (live.split(/content-security-policy/iu).length !== 2) violations.push('your-log.html must carry one policy')
  return violations
}
