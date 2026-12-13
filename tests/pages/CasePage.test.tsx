import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mockRpc = vi.fn()

vi.mock('../../src/lib/supabase', () => ({
  isConfigured: true,
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
  translateUrl: null,
  publishableKey: null,
}))

import CasePage from '../../src/pages/CasePage'

const DEMO_CASE_ID = '11111111-1111-4111-8111-111111111111'

function makeView(overrides: Record<string, unknown> = {}) {
  return {
    case: {
      id: DEMO_CASE_ID,
      company_id: 'company-1',
      worker_id: 'worker-1',
      category: 'dorm',
      description_original: 'Vòi nước trong phòng tắm bị rò rỉ.',
      original_lang: 'vi',
      description_ja: '浴室の蛇口から水漏れしています。',
      status: 'fixed_pending_confirmation',
      owner: 'Tanaka',
      reply_due_at: new Date(Date.now() + 86400000).toISOString(),
      fix_due_at: new Date(Date.now() + 4 * 86400000).toISOString(),
      serious: false,
      created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
      closed_at: null,
      ...overrides,
    },
    messages: [
      {
        id: 'm1',
        case_id: DEMO_CASE_ID,
        author: 'worker',
        body_original: 'Vòi nước trong phòng tắm bị rò rỉ.',
        body_translated: '浴室の蛇口から水漏れしています。',
        lang: 'vi',
        created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'm2',
        case_id: DEMO_CASE_ID,
        author: 'employer',
        body_original: '修理が完了しました。確認してください。',
        body_translated: 'Đã sửa xong. Bạn kiểm tra giúp nhé.',
        lang: 'ja',
        created_at: new Date(Date.now() - 3600000).toISOString(),
      },
    ],
    company_name: 'Aichi Parts Co., Ltd.',
  }
}

function renderCasePage(caseId = DEMO_CASE_ID) {
  return render(
    <MemoryRouter initialEntries={[`/c/${caseId}`]}>
      <Routes>
        <Route path="/c/:caseId" element={<CasePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CasePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows "case not found" when RPC returns null', async () => {
    mockRpc.mockResolvedValue({ data: null })
    renderCasePage('nonexistent-id')

    // advance past the initial loading state
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => {
      expect(screen.getByText(/Không tìm thấy báo cáo/i)).toBeInTheDocument()
    })
  })

  it('renders case content on success', async () => {
    mockRpc.mockResolvedValue({ data: makeView() })
    renderCasePage()

    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => {
      expect(screen.getByText(/Báo cáo của tôi/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Aichi Parts/i)).toBeInTheDocument()
  })

  it('renders Yes/No buttons only when status is fixed_pending_confirmation', async () => {
    mockRpc.mockResolvedValue({ data: makeView({ status: 'fixed_pending_confirmation' }) })
    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByText(/Báo cáo của tôi/i)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Có, đã xong/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Không, chưa xong/i })).toBeInTheDocument()
  })

  it('does NOT render Yes/No buttons when status is open', async () => {
    mockRpc.mockResolvedValue({ data: makeView({ status: 'open' }) })
    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByText(/Báo cáo của tôi/i)).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /Có, đã xong/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Không, chưa xong/i })).not.toBeInTheDocument()
  })

  it('does NOT render Yes/No buttons when status is closed', async () => {
    mockRpc.mockResolvedValue({ data: makeView({ status: 'closed' }) })
    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByText(/Báo cáo của tôi/i)).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /Có, đã xong/i })).not.toBeInTheDocument()
  })

  it('does NOT render Yes/No buttons when status is escalated', async () => {
    mockRpc.mockResolvedValue({ data: makeView({ status: 'escalated' }) })
    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByText(/Báo cáo của tôi/i)).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /Có, đã xong/i })).not.toBeInTheDocument()
  })

  it('"No" calls confirm_case with p_fixed=false and shows orange escalation banner', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime as unknown as typeof setTimeout } as never)
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_case') return Promise.resolve({ data: makeView({ status: 'fixed_pending_confirmation' }) })
      if (fn === 'confirm_case') return Promise.resolve({ data: true })
      return Promise.resolve({ data: null })
    })

    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByRole('button', { name: /Không, chưa xong/i })).toBeInTheDocument())

    // Click "No"
    await act(async () => {
      await user.click(screen.getByRole('button', { name: /Không, chưa xong/i }))
    })

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('confirm_case', {
        p_case_id: DEMO_CASE_ID,
        p_fixed: false,
      })
    })

    // Optimistic orange banner should appear
    await waitFor(() => {
      expect(screen.getByText(/Đã chuyển đến nghiệp đoàn/i)).toBeInTheDocument()
    })
    // The banner should have orange class
    const banner = screen.getByText(/Đã chuyển đến nghiệp đoàn/i).closest('.banner')
    expect(banner?.classList.contains('orange')).toBe(true)
  })

  it('"Yes" calls confirm_case with p_fixed=true', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime as unknown as typeof setTimeout } as never)
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_case') return Promise.resolve({ data: makeView({ status: 'fixed_pending_confirmation' }) })
      if (fn === 'confirm_case') return Promise.resolve({ data: true })
      return Promise.resolve({ data: null })
    })

    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByRole('button', { name: /Có, đã xong/i })).toBeInTheDocument())

    await act(async () => {
      await user.click(screen.getByRole('button', { name: /Có, đã xong/i }))
    })

    await waitFor(
      () => {
        expect(mockRpc).toHaveBeenCalledWith('confirm_case', {
          p_case_id: DEMO_CASE_ID,
          p_fixed: true,
        })
      },
      { timeout: 3000 },
    )
  })

  it('"Yes" does NOT show the orange escalation banner optimistically', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime as unknown as typeof setTimeout } as never)
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_case') return Promise.resolve({ data: makeView({ status: 'fixed_pending_confirmation' }) })
      if (fn === 'confirm_case') return Promise.resolve({ data: true })
      return Promise.resolve({ data: null })
    })

    renderCasePage()
    await act(async () => { vi.advanceTimersByTime(100) })
    await waitFor(() => expect(screen.getByRole('button', { name: /Có, đã xong/i })).toBeInTheDocument())

    await act(async () => {
      await user.click(screen.getByRole('button', { name: /Có, đã xong/i }))
    })

    // After Yes, the orange banner should NOT appear (only No triggers optimistic)
    // Give a tick for state to settle
    await act(async () => { vi.advanceTimersByTime(100) })
    expect(screen.queryByText(/Đã chuyển đến nghiệp đoàn/i)).not.toBeInTheDocument()
  })
})
