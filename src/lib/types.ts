export type Role = 'student' | 'admin' | 'owner'
export type QType = 'mcq' | 'enumerate' | 'compare' | 'justify' | 'classify'
export type Status = 'draft' | 'published' | 'archived'
export type Mode = 'study' | 'exam'
export const TYPES: Record<QType, string> = { mcq: 'Multiple choice', enumerate: 'Enumerate', compare: 'Compare', justify: 'Justify', classify: 'Classify' }

export type Profile = { id: string; email: string; full_name: string; role: Role; active: boolean; banned_until?: string | null; ban_reason?: string; class_of?: number | null; class_checked?: number | null; only_subjects?: string[] | null; show_name?: boolean; nickname?: string | null; board_asked?: boolean; tell_email?: boolean }
export type Blocked = { email: string; name: string; reason: string; created_at: string }
export type Topic = { id: string; name: string; subject_id: string; position: number }
export type Subject = { id: string; name: string; position: number; visible: boolean; year?: number | null; overview?: string; topics: Topic[] }

export type Reveal = { is_correct: boolean | null; correct_option_id: string | null; wrong_note: string | null; explanation: string; model_answer: string
  /** The key points ticked by the student; null until they mark it, undefined while the database is older than migration 0003. */
  marks?: number[] | null; score?: number | null }
export type Answer = { option_id: string | null; text: string; time_ms: number }
export type Question = {
  id: string; type: QType; stem: string; images: string[]; subject: string; topic: string | null
  options: { id: string; body: string }[]; flagged: boolean; answer: Answer | null; reveal: Reveal | null
}
export type Session = { id: string; mode: Mode; started_at: string; finished_at: string | null; seconds_left: number | null; subject: string | null; questions: Question[] }

export type Stats = {
  today: string; due?: number; goal: number; streak: number; best_streak: number
  solved: number; solved_today: number; solved_week: number; graded: number; correct: number; avg_ms: number | null; total_ms: number
  graded_week: number; correct_week: number; avg_ms_week: number | null
  days: { day: string; n: number; graded: number; correct: number; avg_ms: number | null }[]
  subjects: { id: string; name: string; total: number; done: number; solved: number; graded: number; correct: number; avg_ms: number | null }[]
  topics: { id: string; name: string; subject: string; subject_id: string; graded: number; correct: number }[]
  sessions: { id: string; mode: Mode; started_at: string; finished_at: string | null; subject: string | null; total: number; mcqs: number; answered: number; correct: number }[]
}
export type Party = { id: string; name: string; code: string; mine: boolean; members: { id: string; name: string; me: boolean; owner: boolean; streak: number; solved: number; graded: number; correct: number; total_ms: number }[] }

export type Person = { id: string; name: string; email: string; role: Role; joined: string; last_seen: string | null; online: boolean; solved: number; solved_week: number; graded: number; correct: number; total_ms: number; streak: number }
export type PersonDetail = Pick<Person, 'id' | 'name' | 'email' | 'role' | 'joined' | 'last_seen' | 'online'> & { providers: string[]; stats: Stats }
export type PartyRow = { id: string; name: string; created: string; owner: string; messages: number; last_message: string | null; members: { id: string; name: string; email: string; joined: string; last_seen: string | null; online: boolean }[] }
export type Activity = {
  solved: number; solved_today: number; active_today: number; graded: number; correct: number; avg_ms: number | null; total_ms: number; joined_week: number; online_count: number
  online: { id: string; name: string; email: string; last_seen: string; solving: { mode: Mode; subject: string | null } | null }[]
  days: { day: string; n: number; people: number }[]
  subjects: { id: string; name: string; solved: number; graded: number; correct: number; avg_ms: number | null }[]
}

export type OptionDraft = { id?: string; body: string; is_correct: boolean; wrong_note: string }
export type QuestionDraft = { type: QType; stem: string; topic?: string; options: OptionDraft[]; model_answer: string; explanation: string; images?: string[] }

export type Event = { id: string; subject_id: string | null; kind: 'lecture' | 'exam' | 'other'; title: string; day: string }
export type TopicProgress = Topic & { total: number; done: number; graded: number; correct: number; added: string }
export type Message = { id: number; kind?: 'say' | 'join'; body: string; at: string; name: string; me: boolean }
/** One import, and what has become of its questions. */
export type ImportBatch = { id: string; created_at: string; total: number; topics: string[]; subject_id: string; subject: string; by: string | null; published: number; draft: number; archived: number; solved: number }

export type Board = {
  /** Set while the first week has not begun. */
  starts: string | null; today: string
  /** How this person is shown to the others; missing before migration 0012. */
  as?: string; ends?: string; role: Role; people: number
  top: { place: number; name: string | null; correct: number; answered: number; me: boolean }[]
  me?: { place: number; correct: number; answered: number } | null; above?: number | null
  last: { place: number; name: string | null; correct: number; me: boolean }[]
}
