// UI strings for the worker-facing pages.
// v1 ships exactly one language pair: English → Japanese. The other five
// languages claimed on slide 6 are roadmap.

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
  sentToCoop: string
  replyFromEmployer: string
  loading: string
  submitError: string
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
  sentToCoop: 'Sent to the cooperative.',
  replyFromEmployer: 'Reply from the employer',
  loading: 'Loading…',
  submitError: 'Could not send the report. Please try again.',
}

export const strings = { en }

export type Lang = keyof typeof strings

// v1 language options on the report form. One real option; the rest are
// disabled placeholders so the picker communicates the roadmap honestly.
export const LANGUAGE_OPTIONS: Array<{ code: string; label: string; enabled: boolean }> = [
  { code: 'en', label: 'English', enabled: true },
  { code: 'vi', label: 'Tiếng Việt (soon)', enabled: false },
  { code: 'ne', label: 'नेपाली (soon)', enabled: false },
  { code: 'id', label: 'Bahasa Indonesia (soon)', enabled: false },
  { code: 'tl', label: 'Filipino (soon)', enabled: false },
]