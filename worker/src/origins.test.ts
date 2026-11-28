import { describe, expect, it } from 'vitest'
import { originPolicyFromEnv } from './origins.ts'

describe('originPolicyFromEnv', () => {
  it('narrows the default Vercel previews to VERCEL_SCOPE', () => {
    const allow = originPolicyFromEnv({ VERCEL_SCOPE: 'marcins-team' })
    expect(allow('https://strait-watch-git-main-marcins-team.vercel.app')).toBe(true)
    expect(allow('https://strait-watch-git-main-someone-else.vercel.app')).toBe(false)
    expect(allow('https://strait-watch.marcinsieradzki.com')).toBe(true)
    expect(allow('http://localhost:3000')).toBe(true)
  })

  it('replaces the defaults with ALLOWED_ORIGINS, exact origins and /regexes/', () => {
    const allow = originPolicyFromEnv({
      ALLOWED_ORIGINS: 'https://demo.example.com, /^https:\\/\\/[a-z]+\\.preview\\.example\\.com$/',
    })
    expect(allow('https://demo.example.com')).toBe(true)
    expect(allow('https://abc.preview.example.com')).toBe(true)
    expect(allow('https://demo.example.com.evil.com')).toBe(false)
    expect(allow('https://strait-watch.marcinsieradzki.com')).toBe(false)
    expect(allow('http://localhost:3000')).toBe(false)
  })
})
