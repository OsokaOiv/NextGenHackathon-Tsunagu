import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockRpc = vi.fn()
const mockNavigate = vi.fn()
let mockTranslateText: ReturnType<typeof vi.fn>

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

vi.mock('../../src/lib/supabase', () => ({
  isConfigured: true,
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
  translateUrl: 'https://example.supabase.co/functions/v1/translate',
  publishableKey: 'test-key',
}))

// translateText is called fire-and-forget inside Report; mock it
vi.mock('../../src/lib/translate', () => ({
  translateText: (...args: unknown[]) => mockTranslateText(...args),
}))

// Import after mocks
import Report from '../../src/pages/Report'

function renderReport(companySlug = 'aichi-parts') {
  return render(
    <MemoryRouter initialEntries={[`/r/${companySlug}`]}>
      <Routes>
        <Route path="/r/:companySlug" element={<Report />} />
        <Route path="/c/:caseId" element={<div>case page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Report page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockTranslateText = vi.fn().mockResolvedValue('translated ja')
    // Default roster response
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi Parts Co., Ltd.' },
            workers: [
              { id: 'worker-1', display_name: 'Ting Vit' },
              { id: 'worker-2', display_name: 'Nguyen Van A' },
            ],
          },
        })
      }
      return Promise.resolve({ data: null })
    })
    // Ensure navigator.onLine is true by default
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the form elements', async () => {
    renderReport()
    await waitFor(() => expect(screen.getByText('Aichi Parts Co., Ltd.')).toBeInTheDocument())
    expect(screen.getAllByText(/What is the problem/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByPlaceholderText(/Describe the problem/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send report/i })).toBeInTheDocument()
  })

  it('submit button is disabled until text + worker/anonymous chosen', async () => {
    const user = userEvent.setup()
    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    const btn = screen.getByRole('button', { name: /Send report/i })
    const textarea = screen.getByPlaceholderText(/Describe the problem/i)

    // No text, no worker → disabled
    expect(btn).toBeDisabled()

    // Text but no worker → still disabled
    await user.type(textarea, 'The dorm kitchen is too small')
    expect(btn).toBeDisabled()

    // Select anonymous → enabled
    await user.click(screen.getByText(/Anonymous/i))
    expect(btn).not.toBeDisabled()

    // Switch to worker selection
    await user.click(screen.getByText('Ting Vit'))
    expect(btn).not.toBeDisabled()

    // Clear text → disabled again
    await user.clear(textarea)
    expect(btn).toBeDisabled()
  })

  it('submit calls rpc submit_report with correct args (worker selected)', async () => {
    const user = userEvent.setup()
    const fakeId = 'new-case-uuid-1234'
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi Parts' },
            workers: [{ id: 'worker-1', display_name: 'Ting Vit' }],
          },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: fakeId, error: null })
      if (fn === 'set_translation') return Promise.resolve({ data: true })
      return Promise.resolve({ data: null })
    })

    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText(/Describe the problem/i), 'The dorm kitchen is too small')
    await user.click(screen.getByText('Ting Vit'))
    await user.click(screen.getByRole('button', { name: /Send report/i }))

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('submit_report', expect.objectContaining({
        p_company_slug: 'aichi-parts',
        p_worker_id: 'worker-1',
        p_text: 'The dorm kitchen is too small',
      }))
    })
  })

  it('submit with anonymous sends p_worker_id null', async () => {
    const user = userEvent.setup()
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi Parts' },
            workers: [{ id: 'worker-1', display_name: 'Ting Vit' }],
          },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: 'new-id', error: null })
      return Promise.resolve({ data: null })
    })

    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText(/Describe the problem/i), 'Some issue')
    await user.click(screen.getByText(/Anonymous/i))
    await user.click(screen.getByRole('button', { name: /Send report/i }))

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('submit_report', expect.objectContaining({
        p_worker_id: null,
      }))
    })
  })

  it('calls set_translation after successful translate', async () => {
    const user = userEvent.setup()
    const fakeId = 'new-case-id-999'
    mockTranslateText.mockResolvedValue('Japanese translation')
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi Parts' },
            workers: [{ id: 'worker-1', display_name: 'Ting Vit' }],
          },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: fakeId, error: null })
      if (fn === 'set_translation') return Promise.resolve({ data: true })
      return Promise.resolve({ data: null })
    })

    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText(/Describe the problem/i), 'hello')
    await user.click(screen.getByText('Ting Vit'))
    await user.click(screen.getByRole('button', { name: /Send report/i }))

    await waitFor(() => {
      expect(mockTranslateText).toHaveBeenCalledWith('hello', 'ja', expect.any(String))
    })
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('set_translation', { p_case_id: fakeId, p_ja: 'Japanese translation' })
    })
  })

  it('navigates to /c/<id> after submit', async () => {
    const user = userEvent.setup()
    const fakeId = 'navigate-target-id'
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi' },
            workers: [{ id: 'w1', display_name: 'Ting Vit' }],
          },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: fakeId, error: null })
      return Promise.resolve({ data: null })
    })

    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText(/Describe the problem/i), 'test')
    await user.click(screen.getByText('Ting Vit'))
    await user.click(screen.getByRole('button', { name: /Send report/i }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(`/c/${fakeId}`)
    })
  })

  it('shows offline banner but keeps the form mounted with submit disabled', async () => {
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    renderReport()
    // P0-2 fix: banner appears, but the form stays mounted (a Wi-Fi blip must
    // not wipe the draft) and submit is disabled instead of hidden.
    expect(screen.getByText(/You're offline/i)).toBeInTheDocument()
    const submit = screen.getByRole('button', { name: /Send report/i })
    expect(submit).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })

  it('switches the form language to Vietnamese and submits lang=vi', async () => {
    const user = userEvent.setup()
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: { company: { id: 'c1', name: 'Aichi Parts' }, workers: [] },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: 'case-vi' })
      return Promise.resolve({ data: null })
    })
    renderReport()
    await waitFor(() =>
      expect(screen.getByText('What is the problem?')).toBeInTheDocument(),
    )

    await user.click(screen.getByText('Tiếng Việt'))

    // UI strings switch to Vietnamese
    expect(screen.getByText('Vấn đề của bạn là gì?')).toBeInTheDocument()
    expect(screen.getByText('Ẩn danh (không ghi tên)')).toBeInTheDocument()

    await user.type(
      screen.getByPlaceholderText(/Hãy mô tả vấn đề/i),
      'Kiểm tra ngôn ngữ',
    )
    await user.click(screen.getByText('Ẩn danh (không ghi tên)'))
    await user.click(screen.getByRole('button', { name: /Gửi báo cáo/i }))

    await waitFor(() => {
      const call = mockRpc.mock.calls.find(([fn]) => fn === 'submit_report')
      expect(call?.[1]).toMatchObject({ p_lang: 'vi', p_text: 'Kiểm tra ngôn ngữ' })
    })
  })

  it('shows error banner on submit failure', async () => {
    const user = userEvent.setup()
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_roster') {
        return Promise.resolve({
          data: {
            company: { id: 'company-1', name: 'Aichi' },
            workers: [{ id: 'w1', display_name: 'Ting Vit' }],
          },
        })
      }
      if (fn === 'submit_report') return Promise.resolve({ data: null, error: { message: 'fail' } })
      return Promise.resolve({ data: null })
    })

    renderReport()
    await waitFor(() => expect(screen.getByText('Ting Vit')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText(/Describe the problem/i), 'test')
    await user.click(screen.getByText('Ting Vit'))
    await user.click(screen.getByRole('button', { name: /Send report/i }))

    await waitFor(() => {
      expect(screen.getByText(/Could not send the report/i)).toBeInTheDocument()
    })
  })
})
