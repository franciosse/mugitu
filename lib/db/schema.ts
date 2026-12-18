import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { RunPlan } from "@/lib/domain/run";
import type { DayTemplateParams, UnilateralMode } from "@/lib/domain/templates";
import type { BlockKind, Category, Equipment, Goal, SessionType } from "@/lib/domain/types";
import type { Rating } from "@/lib/domain/progression";
import type { Phase } from "@/lib/domain/periodization";
import type { ActivityLap, IntervalAnalysis } from "@/lib/domain/activities";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ───────────────────────── Better Auth core tables ─────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const authSession = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ───────────────────────── User preferences ─────────────────────────

export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  vmaKmh: real("vma_kmh").notNull().default(15),
  equipment: text("equipment").array().$type<Equipment[]>().notNull().default(["rings", "bar", "band", "none", "mat", "wall"]),
  hiitWorkSec: integer("hiit_work_sec").notNull().default(30),
  hiitRestSec: integer("hiit_rest_sec").notNull().default(30),
  vmaPyramid: boolean("vma_pyramid").notNull().default(false),
  vmaSplit: boolean("vma_split").notNull().default(true),
  longRunBaseMin: integer("long_run_base_min").notNull().default(60),
  soundOn: boolean("sound_on").notNull().default(true),
  voiceOn: boolean("voice_on").notNull().default(false),
  vibrationOn: boolean("vibration_on").notNull().default(true),
  /** Optional, used to judge whether HR stayed under control (VMA suggestion). */
  hrMax: integer("hr_max"),
  timezone: text("timezone").notNull().default("Europe/Paris"),
  updatedAt: updatedAt(),
});

export const userGoalLevels = pgTable(
  "user_goal_levels",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    category: text("category").$type<Category>().notNull(),
    level: integer("level").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category] })],
);

export const goalMilestones = pgTable(
  "goal_milestones",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    achievedAt: timestamp("achieved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// ───────────────────────── Exercise library (shared) ─────────────────────────

export const exercises = pgTable("exercises", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  goals: text("goals").array().$type<Goal[]>().notNull(),
  category: text("category").$type<Category>().notNull(),
  level: integer("level").notNull(),
  equipment: text("equipment").array().$type<Equipment[]>().notNull(),
  cues: text("cues").array().notNull(),
  breathing: text("breathing").notNull(),
  unilateral: boolean("unilateral").notNull().default(false),
  mediaUrl: text("media_url"),
  contraindications: text("contraindications"),
});

// ───────────────────────── Templates ─────────────────────────

export const weekTemplates = pgTable(
  "week_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("week_templates_user_idx").on(t.userId)],
);

export const dayTemplates = pgTable(
  "day_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    weekTemplateId: uuid("week_template_id")
      .notNull()
      .references(() => weekTemplates.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(),
    sessionType: text("session_type").$type<SessionType>().notNull(),
    params: jsonb("params").$type<DayTemplateParams>().notNull(),
  },
  (t) => [uniqueIndex("day_templates_weekday_idx").on(t.weekTemplateId, t.weekday)],
);

// ───────────────────────── Race goals ─────────────────────────

export const raceGoals = pgTable(
  "race_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    distanceKm: real("distance_km").notNull(),
    targetTimeSec: integer("target_time_sec"),
    createdAt: createdAt(),
  },
  (t) => [index("race_goals_user_date_idx").on(t.userId, t.date)],
);

// ───────────────────────── Generated weeks & sessions ─────────────────────────

export const weeks = pgTable(
  "weeks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    isoYear: integer("iso_year").notNull(),
    isoWeek: integer("iso_week").notNull(),
    cycleWeek: integer("cycle_week").notNull(),
    seed: bigint("seed", { mode: "number" }).notNull(),
    phase: text("phase").$type<Phase>().notNull().default("base"),
    raceGoalId: uuid("race_goal_id").references(() => raceGoals.id, { onDelete: "set null" }),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("weeks_user_week_idx").on(t.userId, t.isoYear, t.isoWeek)],
);

export type SessionStatus = "planned" | "done" | "skipped";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    weekId: uuid("week_id")
      .notNull()
      .references(() => weeks.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    sessionType: text("session_type").$type<SessionType>().notNull(),
    status: text("status").$type<SessionStatus>().notNull().default("planned"),
    optional: boolean("optional").notNull().default(false),
    estimatedMin: integer("estimated_min").notNull(),
    runPlan: jsonb("run_plan").$type<RunPlan>(),
  },
  (t) => [index("sessions_user_date_idx").on(t.userId, t.date), index("sessions_week_idx").on(t.weekId)],
);

export const sessionBlocks = pgTable(
  "session_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    order: integer("order").notNull(),
    kind: text("kind").$type<BlockKind>().notNull(),
    rounds: integer("rounds").notNull(),
    workSec: integer("work_sec").notNull(),
    restSec: integer("rest_sec").notNull(),
    restBetweenRoundsSec: integer("rest_between_rounds_sec").notNull().default(0),
    unilateralMode: text("unilateral_mode").$type<UnilateralMode>().notNull().default("auto"),
  },
  (t) => [index("session_blocks_session_idx").on(t.sessionId)],
);

export const sessionItems = pgTable(
  "session_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => sessionBlocks.id, { onDelete: "cascade" }),
    order: integer("order").notNull(),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id),
    side: text("side").$type<"left" | "right" | "alternate">(),
  },
  (t) => [index("session_items_block_idx").on(t.blockId)],
);

// ───────────────────────── Logs & feedback ─────────────────────────

export const sessionLogs = pgTable(
  "session_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    rpe: integer("rpe"),
    notes: text("notes"),
    durationSec: integer("duration_sec"),
    // Manual run actuals (V1) — Garmin imports go to `activities` (V2).
    distanceM: integer("distance_m"),
    avgHr: integer("avg_hr"),
  },
  (t) => [uniqueIndex("session_logs_session_idx").on(t.sessionId), index("session_logs_user_idx").on(t.userId, t.completedAt)],
);

export const itemFeedback = pgTable(
  "item_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionLogId: uuid("session_log_id")
      .notNull()
      .references(() => sessionLogs.id, { onDelete: "cascade" }),
    sessionItemId: uuid("session_item_id")
      .notNull()
      .references(() => sessionItems.id, { onDelete: "cascade" }),
    rating: text("rating").$type<Rating>().notNull(),
  },
  (t) => [uniqueIndex("item_feedback_unique_idx").on(t.sessionLogId, t.sessionItemId)],
);

// ───────────────────────── V2: activities (Garmin / .FIT) ─────────────────────────

export const activityConnections = pgTable(
  "activity_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    /** AES-256-GCM encrypted personal API key (lib/crypto.ts). */
    encryptedToken: text("encrypted_token"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    status: text("status").$type<"ok" | "error">().notNull().default("ok"),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("activity_connections_user_provider_idx").on(t.userId, t.provider)],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    externalId: text("external_id").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    type: text("type").notNull(),
    distanceM: integer("distance_m"),
    durationSec: integer("duration_sec"),
    avgHr: integer("avg_hr"),
    maxHr: integer("max_hr"),
    laps: jsonb("laps").$type<ActivityLap[]>(),
    matchedSessionId: uuid("matched_session_id").references(() => sessions.id, { onDelete: "set null" }),
    /** Interval comparison with the matched session, computed at import with the VMA of that time. */
    analysis: jsonb("analysis").$type<IntervalAnalysis>(),
    vmaAtImport: real("vma_at_import"),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("activities_provider_external_idx").on(t.userId, t.provider, t.externalId),
    index("activities_session_idx").on(t.matchedSessionId),
  ],
);

export const vmaSuggestions = pgTable("vma_suggestions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  currentVma: real("current_vma").notNull(),
  suggestedVma: real("suggested_vma").notNull(),
  reason: text("reason").notNull(),
  status: text("status").$type<"pending" | "accepted" | "rejected">().notNull().default("pending"),
  createdAt: createdAt(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

// ───────────────────────── Relations ─────────────────────────

export const weeksRelations = relations(weeks, ({ many }) => ({ sessions: many(sessions) }));
export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  week: one(weeks, { fields: [sessions.weekId], references: [weeks.id] }),
  blocks: many(sessionBlocks),
  log: one(sessionLogs, { fields: [sessions.id], references: [sessionLogs.sessionId] }),
}));
export const sessionBlocksRelations = relations(sessionBlocks, ({ one, many }) => ({
  session: one(sessions, { fields: [sessionBlocks.sessionId], references: [sessions.id] }),
  items: many(sessionItems),
}));
export const sessionItemsRelations = relations(sessionItems, ({ one }) => ({
  block: one(sessionBlocks, { fields: [sessionItems.blockId], references: [sessionBlocks.id] }),
  exercise: one(exercises, { fields: [sessionItems.exerciseId], references: [exercises.id] }),
}));
export const sessionLogsRelations = relations(sessionLogs, ({ one, many }) => ({
  session: one(sessions, { fields: [sessionLogs.sessionId], references: [sessions.id] }),
  feedback: many(itemFeedback),
}));
export const itemFeedbackRelations = relations(itemFeedback, ({ one }) => ({
  log: one(sessionLogs, { fields: [itemFeedback.sessionLogId], references: [sessionLogs.id] }),
  item: one(sessionItems, { fields: [itemFeedback.sessionItemId], references: [sessionItems.id] }),
}));
export const weekTemplatesRelations = relations(weekTemplates, ({ many }) => ({ days: many(dayTemplates) }));
export const dayTemplatesRelations = relations(dayTemplates, ({ one }) => ({
  weekTemplate: one(weekTemplates, { fields: [dayTemplates.weekTemplateId], references: [weekTemplates.id] }),
}));
