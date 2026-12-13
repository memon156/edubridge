-- EduBridge Pakistan 3.0 — Production PostgreSQL / Supabase Schema Migration
-- Covers all core educational entities with Row-Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users & Roles
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Student Profiles
CREATE TABLE IF NOT EXISTS public.student_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  class_level TEXT NOT NULL DEFAULT '10' CHECK (class_level IN ('9', '10')),
  board TEXT NOT NULL DEFAULT 'BISE Hyderabad',
  avatar_url TEXT,
  target_exam_date DATE,
  daily_goal_minutes INTEGER NOT NULL DEFAULT 60,
  study_streak_days INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ur')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Subjects
CREATE TABLE IF NOT EXISTS public.subjects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ur TEXT NOT NULL
);

-- 4. Chapters
CREATE TABLE IF NOT EXISTS public.chapters (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  class_level TEXT NOT NULL CHECK (class_level IN ('9', '10')),
  chapter_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  title_ur TEXT,
  summary TEXT
);

-- 5. Past Papers
CREATE TABLE IF NOT EXISTS public.past_papers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  class_level TEXT NOT NULL CHECK (class_level IN ('9', '10')),
  board TEXT NOT NULL,
  year INTEGER NOT NULL,
  exam_type TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'practice-paper',
  source_label TEXT NOT NULL,
  description TEXT,
  external_url TEXT,
  storage_path TEXT,
  uploaded_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Saved Papers
CREATE TABLE IF NOT EXISTS public.saved_papers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  paper_id UUID NOT NULL REFERENCES public.past_papers(id) ON DELETE CASCADE,
  collection_name TEXT DEFAULT 'Default',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, paper_id)
);

-- 7. MCQ Questions
CREATE TABLE IF NOT EXISTS public.mcq_questions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  chapter_id TEXT REFERENCES public.chapters(id),
  class_level TEXT NOT NULL CHECK (class_level IN ('9', '10')),
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation TEXT NOT NULL
);

-- 8. Solved Questions
CREATE TABLE IF NOT EXISTS public.solved_questions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  chapter_id TEXT REFERENCES public.chapters(id),
  class_level TEXT NOT NULL CHECK (class_level IN ('9', '10')),
  q_type TEXT NOT NULL CHECK (q_type IN ('short', 'long', 'mcq')),
  marks INTEGER NOT NULL DEFAULT 3,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  board_style_tip TEXT
);

-- 9 & 10. Quiz Attempts & History
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  class_level TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  percentage NUMERIC(5,2) NOT NULL,
  duration_seconds INTEGER NOT NULL,
  timed_mode BOOLEAN NOT NULL DEFAULT FALSE,
  missed_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  weak_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Notes
CREATE TABLE IF NOT EXISTS public.notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  class_level TEXT NOT NULL CHECK (class_level IN ('9', '10')),
  chapter TEXT,
  folder TEXT DEFAULT 'General',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Study Tasks
CREATE TABLE IF NOT EXISTS public.study_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  due_date DATE NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'medium',
  source TEXT NOT NULL DEFAULT 'manual',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Study Sessions
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  minutes INTEGER NOT NULL,
  activity TEXT,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE
);

-- 14. Formula Records
CREATE TABLE IF NOT EXISTS public.formula_records (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  class_level TEXT NOT NULL,
  equation TEXT NOT NULL,
  plain_description TEXT NOT NULL
);

-- 15. Diagrams
CREATE TABLE IF NOT EXISTS public.diagrams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id),
  class_level TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  summary TEXT NOT NULL
);

-- 16. AI Conversations
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL,
  class_level TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Learning Progress
CREATE TABLE IF NOT EXISTS public.learning_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES public.chapters(id),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, chapter_id)
);

-- Enable Row-Level Security (RLS)
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;

-- Example RLS Policies (Supabase auth.uid())
CREATE POLICY "Students manage own profile" ON public.student_profiles
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own saved papers" ON public.saved_papers
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own quiz attempts" ON public.quiz_attempts
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own notes" ON public.notes
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own study tasks" ON public.study_tasks
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own study sessions" ON public.study_sessions
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own AI conversations" ON public.ai_conversations
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own notifications" ON public.notifications
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Students manage own learning progress" ON public.learning_progress
  FOR ALL USING (auth.uid() = user_id);
