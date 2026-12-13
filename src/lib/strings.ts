// UI strings for the worker-facing pages.
// v1 ships exactly one language pair: vi <-> ja. The other five languages
// claimed on slide 6 are roadmap. Strings marked * are from the mojibake in
// the original PDFs, reconstructed — a Vietnamese speaker must verify them
// before the demo (specs/06-build-plan.md Phase 0, Q5).

export interface Strings {
  languageLabel: string
  vietnamese: string
  whoAreYou: string
  anonymous: string
  describeProblem: string
  describeLabel: string
  describePlaceholder: string
  submit: string
  offline: string
  bookmarkHint: string
  myReport: string
  waitingEmployer: string
  translationPending: string
  caseNotFound: string
  yesFixed: string
  noNotFixed: string
  sentToCoop: string
  replyFromEmployer: string
  loading: string
}

const vi: Strings = {
  languageLabel: 'Ngôn ngữ', // *
  vietnamese: 'Tiếng Việt', // *
  whoAreYou: 'Bạn là ai?',
  anonymous: 'Ẩn danh (không ghi tên)',
  describeProblem: 'Vấn đề của bạn là gì?',
  describeLabel: 'Mô tả vấn đề',
  describePlaceholder: 'Hãy mô tả vấn đề bằng tiếng Việt…',
  submit: 'Gửi báo cáo', // *
  offline: 'Bạn đang ngoại tuyến. Vui lòng kết nối mạng.',
  bookmarkHint: 'Hãy lưu trang này lại (bookmark) để xem trả lời.',
  myReport: 'Báo cáo của tôi',
  waitingEmployer: 'Đang chờ công ty trả lời…',
  translationPending: 'Đang dịch…',
  caseNotFound: 'Không tìm thấy báo cáo.',
  yesFixed: 'Có, đã xong', // *
  noNotFixed: 'Không, chưa xong', // *
  sentToCoop: 'Đã chuyển đến nghiệp đoàn (cooperative).',
  replyFromEmployer: 'Trả lời từ công ty',
  loading: 'Đang tải…',
}

// The employer dashboard and cooperative page are Japanese/English-facing
// (bocchi reads Japanese). Worker pages use `vi`.
const en: Strings = {
  languageLabel: 'Language',
  vietnamese: 'Vietnamese',
  whoAreYou: 'Who are you?',
  anonymous: 'Anonymous (no name shown)',
  describeProblem: 'What is the problem?',
  describeLabel: 'Describe the problem',
  describePlaceholder: 'Describe the problem in your own language…',
  submit: 'Send report',
  offline: "You're offline. Please reconnect.",
  bookmarkHint: 'Bookmark this page to see the reply later.',
  myReport: 'My report',
  waitingEmployer: 'Waiting for the employer to reply…',
  translationPending: 'Translation pending…',
  caseNotFound: 'Case not found.',
  yesFixed: 'Yes, it is fixed',
  noNotFixed: 'No, not fixed',
  sentToCoop: 'Sent to the cooperative.',
  replyFromEmployer: 'Reply from the employer',
  loading: 'Loading…',
}

export const strings = { vi, en }

export type Lang = keyof typeof strings

// v1 language options on the report form. One real option; the rest are
// disabled placeholders so the picker communicates the roadmap honestly.
export const LANGUAGE_OPTIONS: Array<{ code: string; label: string; enabled: boolean }> = [
  { code: 'vi', label: 'Tiếng Việt', enabled: true },
  { code: 'en', label: 'English (soon)', enabled: false },
  { code: 'ne', label: 'नेपाली (soon)', enabled: false },
  { code: 'id', label: 'Bahasa Indonesia (soon)', enabled: false },
  { code: 'tl', label: 'Filipino (soon)', enabled: false },
]