import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CaseRow, isOverdue } from '../../src/components/CaseRow'
import type { Case } from '../../src/lib/types'

function makeCase(overrides: Partial<Case> = {}): Case {
  const now = new Date()
  return {
    id: 'test-id',
    company_id: 'company-1',
    worker_id: 'worker-1',
    category: 'dorm',
    description_original: 'Original text',
    original_lang: 'vi',
    description_ja: '翻訳テキスト',
    status: 'open',
    owner: 'Tanaka',
    reply_due_at: new Date(now.getTime() + 86400000).toISOString(),
    fix_due_at: new Date(now.getTime() + 7 * 86400000).toISOString(),
    serious: false,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    closed_at: null,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// isOverdue unit tests
// ---------------------------------------------------------------------------

describe('isOverdue', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('returns true when fix_due_at is in the past and status is open', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'open',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(true)
  })

  it('returns true when fix_due_at is past and status is replied', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'replied',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(true)
  })

  it('returns true when fix_due_at is past and status is fixed_pending_confirmation', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'fixed_pending_confirmation',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(true)
  })

  it('returns false when fix_due_at is in the future', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'open',
      fix_due_at: '2026-06-20T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(false)
  })

  it('returns false for closed even if past due', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'closed',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(false)
  })

  it('returns false for escalated even if past due', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'escalated',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    expect(isOverdue(c)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// CaseRow — translation-pending badge
// ---------------------------------------------------------------------------

describe('CaseRow — translation-pending badge', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function renderRow(c: Case) {
    return render(
      <MemoryRouter>
        <CaseRow c={c} workerName="Ting Vit" />
      </MemoryRouter>,
    )
  }

  it('shows badge when description_ja is null and case is older than 10s', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    vi.setSystemTime(now)
    const c = makeCase({
      description_ja: null,
      created_at: new Date(now.getTime() - 11_000).toISOString(),
    })
    renderRow(c)
    expect(screen.getByText(/translation pending/i)).toBeInTheDocument()
  })

  it('does NOT show badge when description_ja is null but case is fresh (<10s)', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    vi.setSystemTime(now)
    const c = makeCase({
      description_ja: null,
      created_at: new Date(now.getTime() - 5_000).toISOString(),
    })
    renderRow(c)
    expect(screen.queryByText(/translation pending/i)).not.toBeInTheDocument()
  })

  it('does NOT show badge when description_ja is present', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    vi.setSystemTime(now)
    const c = makeCase({
      description_ja: '翻訳済み',
      created_at: new Date(now.getTime() - 60_000).toISOString(),
    })
    renderRow(c)
    expect(screen.queryByText(/translation pending/i)).not.toBeInTheDocument()
  })

  it('does NOT show badge when description_ja is null but description_original is empty', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    vi.setSystemTime(now)
    const c = makeCase({
      description_original: '',
      description_ja: null,
      created_at: new Date(now.getTime() - 60_000).toISOString(),
    })
    renderRow(c)
    expect(screen.queryByText(/translation pending/i)).not.toBeInTheDocument()
  })

  it('does NOT show badge at exactly 10s (must be >10s)', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    vi.setSystemTime(now)
    const c = makeCase({
      description_ja: null,
      created_at: new Date(now.getTime() - 10_000).toISOString(),
    })
    renderRow(c)
    expect(screen.queryByText(/translation pending/i)).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// CaseRow — overdue styling
// ---------------------------------------------------------------------------

describe('CaseRow — overdue rendering', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('renders overdue class and label when overdue', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'open',
      fix_due_at: '2026-06-10T12:00:00Z',
    })
    const { container } = render(
      <MemoryRouter><CaseRow c={c} workerName="Ting" /></MemoryRouter>,
    )
    expect(container.querySelector('.overdue')).not.toBeNull()
    expect(screen.getByText(/overdue/i)).toBeInTheDocument()
  })

  it('does not render overdue when not overdue', () => {
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
    const c = makeCase({
      status: 'open',
      fix_due_at: '2026-06-20T12:00:00Z',
    })
    const { container } = render(
      <MemoryRouter><CaseRow c={c} workerName="Ting" /></MemoryRouter>,
    )
    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument()
    // the case-row div should not have overdue class
    expect(container.querySelector('.case-row.overdue')).toBeNull()
  })
})
