import { readFileSync } from 'node:fs'
import { parse as parseToml } from 'smol-toml'
import { describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'

// The production settings ADR 0007 depends on. They live in config files nothing else checks,
// so these tests stop them drifting silently.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

type FlyConfig = {
  app: string
  primary_region: string
  env: Record<string, string>
  http_service: {
    internal_port: number
    force_https: boolean
    auto_stop_machines: string | boolean
    min_machines_running: number
    concurrency: { type: string; soft_limit: number; hard_limit: number }
    checks: { method: string; path: string }[]
  }
  vm: { size: string; memory: string }[]
}

type Workflow = {
  on: { push: { branches: string[]; paths: string[] } }
  concurrency: { group: string; 'cancel-in-progress': boolean }
  jobs: Record<string, { steps: { run?: string; uses?: string; env?: Record<string, string> }[] }>
}

describe('worker/fly.toml', () => {
  const fly = parseToml(read('../fly.toml')) as unknown as FlyConfig

  it('runs one 256 MB shared-cpu-1x Machine in Stockholm', () => {
    expect(fly.primary_region).toBe('arn')
    expect(fly.vm).toEqual([expect.objectContaining({ size: 'shared-cpu-1x', memory: '256mb' })])
  })

  it('never stops the Machine', () => {
    expect(fly.http_service.auto_stop_machines).toBe('off')
    expect(fly.http_service.min_machines_running).toBe(1)
  })

  it('health-checks GET /health on the port the worker listens on', () => {
    expect(fly.http_service.checks).toEqual([
      expect.objectContaining({ method: 'GET', path: '/health' }),
    ])
    expect(fly.http_service.internal_port).toBe(Number(fly.env.PORT))
    expect(fly.http_service.force_https).toBe(true)
  })

  it('counts connections, so the proxy lets 500 SSE clients reach the cap', () => {
    const { concurrency } = fly.http_service
    expect(concurrency.type).toBe('connections')
    expect(concurrency.soft_limit).toBeGreaterThanOrEqual(500)
    expect(concurrency.hard_limit).toBeGreaterThan(500)
  })

  it('runs in production, so a missing aisstream key stops the worker instead of replaying a Capture', () => {
    expect(fly.env.NODE_ENV).toBe('production')
  })

  it("allows only the Mylder team's Vercel previews", () => {
    expect(fly.env.VERCEL_SCOPE).toBe('mylder')
    expect(fly.env.ALLOWED_ORIGINS).toBeUndefined()
  })
})

describe('.github/workflows/deploy-worker.yml', () => {
  const workflow = parseYaml(read('../../.github/workflows/deploy-worker.yml')) as Workflow
  const steps = Object.values(workflow.jobs).flatMap((job) => job.steps)
  const runs = steps.flatMap((step) => (step.run ? [step.run] : []))

  it('runs on pushes to main that touch the worker, ais, the lockfile or itself', () => {
    expect(workflow.on.push.branches).toEqual(['main'])
    expect([...workflow.on.push.paths].sort()).toEqual([
      '.github/workflows/deploy-worker.yml',
      'ais/**',
      'package-lock.json',
      'worker/**',
    ])
  })

  it('never runs two deploys at once', () => {
    expect(workflow.concurrency.group).toBe('deploy-worker')
    expect(workflow.concurrency['cancel-in-progress']).toBe(false)
  })

  it("runs the worker's tests before deploying one Machine", () => {
    const test = runs.findIndex((run) => run.includes('npm test --workspace worker'))
    const deploy = runs.findIndex((run) => run.includes('flyctl deploy'))
    expect(test).toBeGreaterThan(-1)
    expect(deploy).toBeGreaterThan(test)
    expect(runs[deploy]).toContain('--ha=false')
    expect(runs[deploy]).toContain('--config worker/fly.toml')
  })
})
