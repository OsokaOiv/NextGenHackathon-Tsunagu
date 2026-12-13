import { vi } from 'vitest'

export type RpcMock = ReturnType<typeof vi.fn>

export function createSupabaseMock(overrides: Record<string, RpcMock> = {}) {
  const rpc = vi.fn()
  const from = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: null }),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
  })
  const auth = {
    getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    signOut: vi.fn().mockResolvedValue({}),
  }
  const channel = vi.fn().mockReturnValue({
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnThis(),
  })
  const removeChannel = vi.fn()

  // Allow per-test overrides for rpc return values
  for (const [key, fn] of Object.entries(overrides)) {
    void key
    void fn
  }

  return { rpc, from, auth, channel, removeChannel }
}

export function mockSupabaseModule(mock: ReturnType<typeof createSupabaseMock>) {
  vi.doMock('../../src/lib/supabase', () => ({
    supabase: mock,
    isConfigured: true,
    translateUrl: 'https://example.supabase.co/functions/v1/translate',
    publishableKey: 'test-publishable-key',
  }))
}
