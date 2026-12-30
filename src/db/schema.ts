import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const roles = pgTable("roles", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  permissions: text("permissions").array().notNull().default([]),
  isSystem: boolean("is_system").notNull().default(false),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    roleKey: text("role_key").notNull().default("student"),
    grade: text("grade").notNull().default("نهم"),
    active: boolean("active").notNull().default(true),
    leaderboardVisible: boolean("leaderboard_visible").notNull().default(true),
    avatarUrl: text("avatar_url"),
    coverUrl: text("cover_url"),
    bio: text("bio"),
    privacy: jsonb("privacy").$type<{ showBio?: boolean; showBadges?: boolean; showExams?: boolean; showGrade?: boolean; dailyGoalMin?: number }>().notNull().default({}),
    createdAt: now(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("sessions_token_idx").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  teacher: text("teacher"),
  icon: text("icon"),
  imageUrl: text("image_url"),
  description: text("description"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const files = pgTable("files", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  data: bytea("data"),
  telegramFileId: text("telegram_file_id"),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  isPublic: boolean("is_public").notNull().default(false),
  createdAt: now(),
});

export const resources = pgTable(
  "resources",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    chapter: text("chapter"),
    kind: text("kind").notNull().default("pdf"),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
    externalUrl: text("external_url"),
    status: text("status").notNull().default("draft"),
    publisherId: uuid("publisher_id").references(() => users.id, { onDelete: "set null" }),
    grade: text("grade"),
    academicYear: text("academic_year"),
    publisher: text("publisher"),
    coverImageUrl: text("cover_image_url"),
    pageCount: integer("page_count"),
    licenseNote: text("license_note"),
    allowDownload: boolean("allow_download").notNull().default(true),
    allowPrint: boolean("allow_print").notNull().default(true),
    downloads: integer("downloads").notNull().default(0),
    createdAt: now(),
  },
  (t) => [index("resources_subject_idx").on(t.subjectId)],
);

// Book lessons ("درس‌های کتاب") inside a subject, e.g. ریاضی ← درس ۱، درس ۲ …
export const tipChapters = pgTable(
  "tip_chapters",
  {
    id: serial("id").primaryKey(),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    number: integer("number").notNull().default(1),
    title: text("title").notNull(),
    icon: text("icon"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: now(),
  },
  (t) => [index("tip_chapters_subject_idx").on(t.subjectId)],
);

export const tips = pgTable("tips", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  chapterId: integer("chapter_id").references(() => tipChapters.id, { onDelete: "set null" }),
  chapter: text("chapter"),
  topic: text("topic"),
  icon: text("icon"),
  sortOrder: integer("sort_order").notNull().default(0),
  status: text("status").notNull().default("published"),
  sourceFileId: uuid("source_file_id").references(() => files.id, { onDelete: "set null" }),
  sourcePage: integer("source_page"),
  createdAt: now(),
});

// Per-student "مطالعه شد" marks; one row per studied tip.
export const tipProgress = pgTable(
  "tip_progress",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tipId: integer("tip_id").notNull().references(() => tips.id, { onDelete: "cascade" }),
    studiedAt: timestamp("studied_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tipId] }), index("tip_progress_user_idx").on(t.userId)],
);

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  noteDate: text("note_date").notNull(),
  color: text("color").notNull().default("yellow"),
  createdAt: now(),
});

export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  assignDate: timestamp("assign_date", { withTimezone: true }),
  dueDate: timestamp("due_date", { withTimezone: true }),
  fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
  status: text("status").notNull().default("active"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
});

export const assignmentDone = pgTable(
  "assignment_done",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    assignmentId: integer("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
    doneAt: timestamp("done_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.assignmentId] })],
);

export const notebooks = pgTable("notebooks", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  coverImageUrl: text("cover_image_url"),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  style: text("style").notNull().default("full"),
  sources: jsonb("sources").$type<NotebookSource[]>().notNull().default([]),
  content: text("content").notNull().default(""),
  status: text("status").notNull().default("draft"),
  statusNote: text("status_note"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  baleSentAt: timestamp("bale_sent_at", { withTimezone: true }),
  docxFileId: uuid("docx_file_id").references(() => files.id, { onDelete: "set null" }),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type NotebookSource = { id: string; type: "text" | "image" | "audio"; name: string; text: string; uncertain?: boolean };

export type ExamQuestion = {
  id: string;
  type: "mcq" | "tf" | "blank" | "short" | "essay" | "multi";
  text: string;
  options?: string[];
  correct?: number | number[] | boolean | string;
  marks: number;
  explanation?: string;
};

export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  chapter: text("chapter"),
  durationMin: integer("duration_min").notNull().default(30),
  maxAttempts: integer("max_attempts").notNull().default(1),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  showResult: boolean("show_result").notNull().default(true),
  awardPoints: integer("award_points").notNull().default(0),
  status: text("status").notNull().default("draft"),
  questions: jsonb("questions").$type<ExamQuestion[]>().notNull().default([]),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
});

export const examAttempts = pgTable(
  "exam_attempts",
  {
    id: serial("id").primaryKey(),
    examId: integer("exam_id").notNull().references(() => exams.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
    manualScores: jsonb("manual_scores").$type<Record<string, number>>().notNull().default({}),
    score: real("score"),
    maxScore: real("max_score").notNull().default(0),
    status: text("status").notNull().default("in_progress"),
  },
  (t) => [index("attempts_exam_idx").on(t.examId), index("attempts_user_idx").on(t.userId)],
);

export const pointEvents = pgTable(
  "point_events",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
    points: integer("points").notNull(),
    reason: text("reason"),
    createdBy: text("created_by"),
    createdAt: now(),
  },
  (t) => [uniqueIndex("points_unique_idx").on(t.userId, t.kind, t.refId)],
);

export const userBadges = pgTable(
  "user_badges",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    badgeKey: text("badge_key").notNull(),
    awardedAt: timestamp("awarded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeKey] })],
);

export type SurveyQuestion = {
  id: string;
  type: "single" | "multi" | "text" | "scale";
  text: string;
  options?: string[];
  required?: boolean;
};

export const surveys = pgTable("surveys", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  anonymous: boolean("anonymous").notNull().default(false),
  status: text("status").notNull().default("draft"),
  questions: jsonb("questions").$type<SurveyQuestion[]>().notNull().default([]),
  createdAt: now(),
});

export const surveyResponses = pgTable(
  "survey_responses",
  {
    id: serial("id").primaryKey(),
    surveyId: integer("survey_id").notNull().references(() => surveys.id, { onDelete: "cascade" }),
    respondentKey: text("respondent_key").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: now(),
  },
  (t) => [uniqueIndex("survey_resp_unique").on(t.surveyId, t.respondentKey)],
);

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  color: text("color").default("#2f6bff"),
  category: text("category").default("general"),
  createdAt: now(),
});

export type AnnouncementBlock = {
  id: string;
  type: "text" | "heading" | "image" | "video" | "link" | "button" | "callout" | "divider";
  text?: string;
  level?: 1 | 2 | 3;
  color?: string;
  bgColor?: string;
  fontSize?: "sm" | "md" | "lg" | "xl";
  fontWeight?: "normal" | "bold" | "extrabold";
  align?: "start" | "center" | "end";
  url?: string;
  label?: string;
  size?: "sm" | "md" | "lg" | "full";
  tone?: "brand" | "info" | "ok" | "warn" | "danger";
  space?: "sm" | "md" | "lg";
};

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").default(""),
  body: text("body").default(""),
  link: text("link"),
  imageUrl: text("image_url"),
  coverImageUrl: text("cover_image_url"),
  blocks: jsonb("blocks").$type<AnnouncementBlock[]>().notNull().default([]),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  audience: text("audience").notNull().default("all"),
  pinned: boolean("pinned").notNull().default(false),
  showOnDashboard: boolean("show_on_dashboard").notNull().default(false),
  status: text("status").notNull().default("draft"),
  createdAt: now(),
});

export const ads = pgTable("ads", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  imageUrl: text("image_url"),
  linkUrl: text("link_url"),
  placement: text("placement").notNull().default("home"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  clicks: integer("clicks").notNull().default(0),
  createdAt: now(),
});

export const suggestions = pgTable("suggestions", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  category: text("category").notNull().default("suggestion"),
  body: text("body").notNull(),
  status: text("status").notNull().default("new"),
  reply: text("reply"),
  createdAt: now(),
});

export const contests = pgTable("contests", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  rules: text("rules"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  points: integer("points").notNull().default(0),
  status: text("status").notNull().default("draft"),
  createdAt: now(),
});

export const contestEntries = pgTable(
  "contest_entries",
  {
    contestId: integer("contest_id").notNull().references(() => contests.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    answer: text("answer"),
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.contestId, t.userId] })],
);

export const programs = pgTable("programs", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull().default("special"),
  title: text("title").notNull(),
  body: text("body"),
  imageUrl: text("image_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: now(),
});

export type PageBlock = {
  id: string;
  type: "hero" | "text" | "image" | "list" | "cta" | "gallery" | "video" | "link" | "divider" | "columns" | "card" | "stats" | "quote" | "file" | "faq";
  title?: string;
  text?: string;
  imageUrl?: string;
  items?: string[];
  buttonLabel?: string;
  buttonUrl?: string;
  color?: string;
  bgColor?: string;
  align?: "start" | "center" | "end";
  locked?: boolean;
};

export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    socialImage: text("social_image"),
    accessLevel: text("access_level").notNull().default("public"),
    template: text("template").notNull().default("standard"),
    blocks: jsonb("blocks").$type<PageBlock[]>().notNull().default([]),
    versions: jsonb("versions").$type<{ at: string; by: string; title: string; blocks: PageBlock[] }[]>().notNull().default([]),
    status: text("status").notNull().default("draft"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("pages_slug_idx").on(t.slug)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id"),
    userName: text("user_name"),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: text("entity_id"),
    result: text("result").notNull().default("ok"),
    reason: text("reason"),
    createdAt: now(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
});

export const features = pgTable("features", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
});

export const aiConversations = pgTable("ai_conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("گفت‌وگوی جدید"),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type PendingAction = { callId: string; tool: string; args: Record<string, unknown>; summary: string; state: "pending" | "done" | "rejected" | "failed"; result?: string };

export const aiMessages = pgTable(
  "ai_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    tools: jsonb("tools").$type<{ name: string; ok: boolean; summary: string }[]>(),
    pending: jsonb("pending").$type<PendingAction[]>(),
    createdAt: now(),
  },
  (t) => [index("ai_msg_conv_idx").on(t.conversationId)],
);

// ───────── Chunked / Resumable Large File Uploads ─────────
export const fileUploads = pgTable("file_uploads", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  totalSize: integer("total_size").notNull(),
  chunkSize: integer("chunk_size").notNull().default(1048576),
  totalChunks: integer("total_chunks").notNull(),
  uploadedChunks: integer("uploaded_chunks").array().notNull().default([]),
  isPublic: boolean("is_public").notNull().default(false),
  status: text("status").notNull().default("uploading"), // uploading | completed | canceled | error
  fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const fileChunks = pgTable(
  "file_chunks",
  {
    uploadId: uuid("upload_id").notNull().references(() => fileUploads.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    data: bytea("data").notNull(),
    size: integer("size").notNull(),
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.uploadId, t.chunkIndex] })],
);

// ───────── Lezzat-e Football ─────────
export const footballItems = pgTable("football_items", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull().default("news"), // news | report | video | player | analysis
  title: text("title").notNull(),
  summary: text("summary"),
  body: text("body").notNull().default(""),
  imageUrl: text("image_url"),
  videoUrl: text("video_url"),
  tags: text("tags").array().notNull().default([]),
  authorName: text("author_name"),
  licenseNote: text("license_note"),
  pinned: boolean("pinned").notNull().default(false),
  status: text("status").notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
});

export type LeagueStandingRow = {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
};

export const footballLeagues = pgTable("football_leagues", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  season: text("season").notNull().default("۱۴۰۵"),
  description: text("description"),
  logoUrl: text("logo_url"),
  standings: jsonb("standings").$type<LeagueStandingRow[]>().notNull().default([]),
  status: text("status").notNull().default("published"),
  createdAt: now(),
});

export const footballMatches = pgTable("football_matches", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").references(() => footballLeagues.id, { onDelete: "set null" }),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  homeScore: integer("home_score"),
  awayScore: integer("away_score"),
  matchAt: timestamp("match_at", { withTimezone: true }),
  timezone: text("timezone").notNull().default("Asia/Tehran"),
  venue: text("venue"),
  status: text("status").notNull().default("scheduled"), // scheduled | live | finished | postponed
  sourceNote: text("source_note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ───────── Darskhaneh (Lesson Hub) ─────────
export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  grade: text("grade").notNull().default("نهم"),
  chapter: text("chapter"),
  topic: text("topic"),
  title: text("title").notNull(),
  summary: text("summary"),
  body: text("body").notNull().default(""),
  imageUrl: text("image_url"),
  videoUrl: text("video_url"),
  fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
  tags: text("tags").array().notNull().default([]),
  readMinutes: integer("read_minutes").notNull().default(5),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  authorName: text("author_name"),
  status: text("status").notNull().default("draft"), // draft | review | scheduled | published | archived
  startsAt: timestamp("starts_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    scrollPct: integer("scroll_pct").notNull().default(0),
    bookmarked: boolean("bookmarked").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

// ───────── Help Center (راهنما) ─────────
export const helpGuides = pgTable("help_guides", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  summary: text("summary"),
  body: text("body").notNull().default(""),
  category: text("category").notNull().default("start"),
  tags: text("tags").array().notNull().default([]),
  videoFileId: uuid("video_file_id").references(() => files.id, { onDelete: "set null" }),
  videoUrl: text("video_url"),
  thumbnailUrl: text("thumbnail_url"),
  durationSec: integer("duration_sec"),
  visibility: text("visibility").notNull().default("public"), // public | auth | staff
  status: text("status").notNull().default("draft"), // uploading | processing | ready | published | error | archived
  views: integer("views").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ───────── Staff Messenger ─────────
export const staffThreads = pgTable("staff_threads", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: text("type").notNull().default("direct"), // direct | group | broadcast
  title: text("title").notNull().default("گفت‌وگو"),
  topic: text("topic"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const staffThreadMembers = pgTable(
  "staff_thread_members",
  {
    threadId: uuid("thread_id").notNull().references(() => staffThreads.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"), // owner | admin | member
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.threadId, t.userId] })],
);

export const staffMessages = pgTable(
  "staff_messages",
  {
    id: serial("id").primaryKey(),
    threadId: uuid("thread_id").notNull().references(() => staffThreads.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    senderName: text("sender_name").notNull(),
    body: text("body").notNull(),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
    fileType: text("file_type"),
    pinned: boolean("pinned").notNull().default(false),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("staff_msg_thread_idx").on(t.threadId)],
);

// ───────── Library PDF Progress & Moderation & Notifications ─────────
export const libraryProgress = pgTable(
  "library_progress",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    resourceId: integer("resource_id").notNull().references(() => resources.id, { onDelete: "cascade" }),
    lastPage: integer("last_page").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.resourceId] })],
);

export const contentReports = pgTable("content_reports", {
  id: serial("id").primaryKey(),
  reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("open"), // open | resolved | dismissed
  resolutionNote: text("resolution_note"),
  resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
});

export const notificationReads = pgTable(
  "notification_reads",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    notifKey: text("notif_key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.notifKey] })],
);

export const globalNotices = pgTable("global_notices", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  kind: text("kind").notNull().default("info"), // info | warn | ok | urgent
  imageUrl: text("image_url"),
  videoUrl: text("video_url"),
  link: text("link"),
  audience: text("audience").notNull().default("all"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
});

// ───────── Smart Study Planner ─────────
export const studyTasks = pgTable(
  "study_tasks",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    planDate: text("plan_date").notNull(), // Jalali YYYY/MM/DD
    plannedMinutes: integer("planned_minutes").notNull().default(30),
    priority: text("priority").notNull().default("normal"), // low | normal | high
    done: boolean("done").notNull().default(false),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("study_tasks_user_date_idx").on(t.userId, t.planDate)],
);

export const studyLogs = pgTable(
  "study_logs",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    logDate: text("log_date").notNull(), // Jalali YYYY/MM/DD
    minutes: integer("minutes").notNull(),
    note: text("note"),
    createdAt: now(),
  },
  (t) => [index("study_logs_user_date_idx").on(t.userId, t.logDate)],
);

// ───────── Assignment Submissions & Teacher Review ─────────
export const assignmentSubmissions = pgTable(
  "assignment_submissions",
  {
    id: serial("id").primaryKey(),
    assignmentId: integer("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("in_progress"), // in_progress | submitted | reviewed | needs_revision
    body: text("body").notNull().default(""),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
    feedback: text("feedback"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("assign_sub_unique_idx").on(t.assignmentId, t.userId), index("assign_sub_status_idx").on(t.status)],
);

// ───────── Library Bookmarks ─────────
export const resourceBookmarks = pgTable(
  "resource_bookmarks",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    resourceId: integer("resource_id").notNull().references(() => resources.id, { onDelete: "cascade" }),
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.resourceId] })],
);

// ───────── Student AI Tutor Conversations (isolated from admin ai_conversations) ─────────
export const tutorConversations = pgTable(
  "tutor_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    title: text("title").notNull().default("پرسش جدید"),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("tutor_conv_user_idx").on(t.userId)],
);

export const tutorMessages = pgTable(
  "tutor_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id").notNull().references(() => tutorConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    createdAt: now(),
  },
  (t) => [index("tutor_msg_conv_idx").on(t.conversationId)],
);
