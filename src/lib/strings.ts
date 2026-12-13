// UI strings for the worker-facing pages.
// v1 ships two real languages: English and Vietnamese. The other four
// claimed on slide 6 are roadmap. Both are written for the worker; the
// employer dashboard is Japanese/English-facing.
// Vietnamese strings were restored when the team needed a language they
// could navigate themselves.

export interface Strings {
  languageLabel: string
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
  sendMessage: string
  messageLabel: string
  sentToCoop: string
  replyFromEmployer: string
  loading: string
  submitError: string
  confirmError: string
  commentLabel: string
  commentPlaceholder: string
  commentOptional: string
  markFixedConfirm: string
  markedFixed: string
  replySent: string
  workerConfirmedFixed: string
  workerRejected: string
  newReportToast: string
  employerMarkedFixed: string
  newEmployerReply: string
}

const en: Strings = {
  languageLabel: 'Language',
  whoAreYou: 'Who are you?',
  anonymous: 'Anonymous (no name shown)',
  describeProblem: 'What is the problem?',
  describeLabel: 'Describe the problem',
  describePlaceholder: 'Describe the problem in your own words…',
  submit: 'Send report',
  offline: "You're offline. Please reconnect.",
  bookmarkHint: 'Bookmark this page to see the reply later.',
  myReport: 'My report',
  waitingEmployer: 'Waiting for the employer to reply…',
  translationPending: 'Translation pending…',
  caseNotFound: 'Case not found.',
  yesFixed: 'Yes, it is fixed',
  noNotFixed: 'No, not fixed',
  sendMessage: 'Send message',
  messageLabel: 'Write to your employer',
  sentToCoop: 'Sent to the cooperative.',
  replyFromEmployer: 'Reply from the employer',
  loading: 'Loading…',
  submitError: 'Could not send the report. Please try again.',
  confirmError: 'Could not confirm — please reload the page.',
  commentLabel: 'Add a comment (optional)',
  commentPlaceholder: 'Tell the employer what is still wrong…',
  commentOptional: 'Your comment will appear in the case thread.',
  markFixedConfirm: 'Mark this case as fixed? The worker will be asked to confirm.',
  markedFixed: 'Marked as fixed — waiting for the worker to confirm.',
  replySent: 'Reply sent to the worker.',
  workerConfirmedFixed: 'Worker confirmed the fix. Case closed.',
  workerRejected: 'Worker says it is not fixed — sent to the cooperative.',
  newReportToast: 'New report received',
  employerMarkedFixed: 'The employer marked your case as fixed. Please confirm.',
  newEmployerReply: 'New reply from the employer',
}

const vi: Strings = {
  languageLabel: 'Ngôn ngữ',
  whoAreYou: 'Bạn là ai?',
  anonymous: 'Ẩn danh (không ghi tên)',
  describeProblem: 'Vấn đề của bạn là gì?',
  describeLabel: 'Mô tả vấn đề',
  describePlaceholder: 'Hãy mô tả vấn đề bằng tiếng Việt…',
  submit: 'Gửi báo cáo',
  offline: 'Bạn đang ngoại tuyến. Vui lòng kết nối mạng.',
  bookmarkHint: 'Hãy lưu trang này lại (bookmark) để xem trả lời.',
  myReport: 'Báo cáo của tôi',
  waitingEmployer: 'Đang chờ công ty trả lời…',
  translationPending: 'Đang dịch…',
  caseNotFound: 'Không tìm thấy báo cáo.',
  yesFixed: 'Có, đã xong',
  noNotFixed: 'Không, chưa xong',
  sendMessage: 'Gửi tin nhắn',
  messageLabel: 'Nhắn cho công ty',
  sentToCoop: 'Đã chuyển đến nghiệp đoàn (cooperative).',
  replyFromEmployer: 'Trả lời từ công ty',
  loading: 'Đang tải…',
  submitError: 'Gửi không thành công. Vui lòng thử lại.',
  confirmError: 'Không thể xác nhận. Vui lòng tải lại trang.',
  commentLabel: 'Thêm bình luận (không bắt buộc)',
  commentPlaceholder: 'Hãy cho công ty biết vấn đề còn gì chưa ổn…',
  commentOptional: 'Bình luận sẽ xuất hiện trong cuộc trao đổi của vụ việc.',
  markFixedConfirm: 'Đánh dấu đã sửa? Công nhân sẽ được yêu cầu xác nhận.',
  markedFixed: 'Đã đánh dấu sửa xong — đang chờ công nhân xác nhận.',
  replySent: 'Đã gửi trả lời cho công nhân.',
  workerConfirmedFixed: 'Công nhân đã xác nhận. Vụ việc đã đóng.',
  workerRejected: 'Công nhân báo chưa sửa xong — đã chuyển nghiệp đoàn.',
  newReportToast: 'Có báo cáo mới',
  employerMarkedFixed: 'Công ty đã đánh dấu sửa xong. Vui lòng xác nhận.',
  newEmployerReply: 'Có trả lời mới từ công ty',
}

export const strings = { en, vi }

export type Lang = keyof typeof strings

// v1 language options on the report form. English and Vietnamese are real;
// the rest are disabled placeholders so the picker communicates the roadmap.
export const LANGUAGE_OPTIONS: Array<{ code: string; label: string; enabled: boolean }> = [
  { code: 'en', label: 'English', enabled: true },
  { code: 'vi', label: 'Tiếng Việt', enabled: true },
  { code: 'ne', label: 'नेपाली (soon)', enabled: false },
  { code: 'id', label: 'Bahasa Indonesia (soon)', enabled: false },
  { code: 'tl', label: 'Filipino (soon)', enabled: false },
]