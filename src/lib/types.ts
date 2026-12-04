export type SourceType = 'manual' | 'examination' | 'task'
export type Priority = 'low' | 'medium' | 'high'
export type ColumnType = 'text' | 'checkbox' | 'number' | 'date' | 'select'

export interface Profile {
  id: string
  email: string | null
  username: string | null
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  status_text: string | null
  last_seen: string | null
  created_at: string
  updated_at: string
}

export interface PublicProfile {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  status_text: string | null
  last_seen: string | null
  created_at: string
}

export interface Preferences {
  user_id: string
  theme: 'light' | 'dark' | 'system'
  accent: string
  week_starts_on: number
  default_view: 'month' | 'week' | 'day'
  animations: boolean
  notifications: boolean
  reminder_days: number
  compact: boolean
  sounds: boolean
  updated_at: string
}

export interface CalendarEntry {
  id: string
  user_id: string
  title: string
  entry_date: string
  notes: string | null
  color: string | null
  source_type: SourceType
  source_id: string | null
  created_at: string
  updated_at: string
}

export interface Examination {
  id: string
  user_id: string
  name: string
  exam_date: string
  description: string | null
  details: string | null
  created_at: string
  updated_at: string
}

export interface TaskCategory {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
}

export interface Task {
  id: string
  user_id: string
  title: string
  description: string | null
  due_date: string | null
  priority: Priority
  completed: boolean
  completed_at: string | null
  category_id: string | null
  position: number
  created_at: string
  updated_at: string
  subtasks?: Subtask[]
}

export interface Subtask {
  id: string
  task_id: string
  title: string
  completed: boolean
  position: number
  created_at: string
}

export interface Checklist {
  id: string
  user_id: string
  title: string
  description: string | null
  created_at: string
  updated_at: string
  items?: ChecklistItem[]
}

export interface ChecklistItem {
  id: string
  checklist_id: string
  content: string
  completed: boolean
  position: number
  created_at: string
}

export interface Note {
  id: string
  user_id: string
  title: string
  content: string
  pinned: boolean
  archived: boolean
  color: string
  created_at: string
  updated_at: string
}

export interface PersonalList {
  id: string
  user_id: string
  name: string
  description: string | null
  icon: string
  position: number
  last_viewed_at: string | null
  created_at: string
  updated_at: string
  columns?: ListColumn[]
  rows?: ListRow[]
}

export interface ListColumn {
  id: string
  list_id: string
  name: string
  type: ColumnType
  position: number
  created_at: string
}

export interface ListRow {
  id: string
  list_id: string
  position: number
  created_at: string
  cells?: ListCell[]
}

export interface ListCell {
  id: string
  row_id: string
  column_id: string
  value: string
  checked: boolean
}

export interface AppNotification {
  id: string
  user_id: string
  title: string
  body: string | null
  kind: string
  link: string | null
  dedupe_key: string | null
  read: boolean
  created_at: string
}

/* ---------------------------------------------------------------- social -- */

export interface Friendship {
  id: string
  requester: string
  addressee: string
  status: 'pending' | 'accepted'
  created_at: string
  updated_at: string
}

export interface Space {
  id: string
  name: string
  description: string | null
  emoji: string
  owner_id: string
  invite_code: string
  created_at: string
}

export interface SpaceMember {
  space_id: string
  user_id: string
  role: 'owner' | 'member'
  joined_at: string
}

export interface SpaceGoal {
  id: string
  space_id: string
  title: string
  note: string | null
  target_date: string | null
  created_by: string | null
  completed: boolean
  completed_by: string | null
  completed_at: string | null
  created_at: string
}

export interface Message {
  id: string
  space_id: string | null
  sender_id: string
  recipient_id: string | null
  body: string
  created_at: string
}

export interface LeaderboardRow {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  status_text: string | null
  xp: number
  weekly_xp: number
  tasks_done: number
}

export interface FriendActivity {
  id: string
  user_id: string
  title: string
  due_date: string | null
  completed_at: string | null
}
