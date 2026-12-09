import { createHash } from "node:crypto";
import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  like,
  lt,
  or,
  type SQL,
} from "drizzle-orm";
import { drizzle, type MySqlRawQueryResult } from "drizzle-orm/mysql2";
import {
  adminSessions,
  InsertAdminSession,
  InsertPrayerCardApplication,
  InsertUser,
  prayerCardApplications,
  users,
} from "../drizzle/schema";
import type {
  AdminApplicationFilter,
  AdminApplicationListInput,
} from "../shared/admin";
import { prayerCards } from "../shared/prayerCards";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn(
        "[Database] Failed to connect:",
        error instanceof Error ? error.name : "unknown error"
      );
      _db = null;
    }
  }
  return _db;
}

function requireDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db) throw new Error("Database is not available");
  return db;
}

export class AdminDeletionConflictError extends Error {
  constructor() {
    super("Admin deletion target conflict");
    this.name = "AdminDeletionConflictError";
  }
}

type AdminDeletionRow = {
  [key: string]: unknown;
  applicationNo: string;
  cardTitle: string;
  applicantName: string;
  recipientName: string;
  createdAt: Date;
};

export type AdminDeletionPreviewRow = {
  applicationNo: string;
  cardTitle: string;
  applicantName: string;
  recipientName: string;
  createdAt: Date;
  fingerprint: string;
};

type AdminDeletionDatabase = {
  select: (...args: any[]) => any;
  delete: (...args: any[]) => any;
  transaction: <T>(
    callback: (tx: AdminDeletionDatabase) => Promise<T>
  ) => Promise<T>;
};

function assertAdminDeletionApplicationNos(applicationNos: readonly string[]) {
  if (
    applicationNos.length < 1 ||
    applicationNos.length > 100 ||
    applicationNos.some(
      applicationNo =>
        typeof applicationNo !== "string" ||
        applicationNo.length < 1 ||
        applicationNo.length > 40
    ) ||
    new Set(applicationNos).size !== applicationNos.length
  ) {
    throw new AdminDeletionConflictError();
  }
}

const adminDeletionFingerprintPattern = /^[0-9a-f]{64}$/;

function assertAdminDeletionFingerprints(
  applicationNos: readonly string[],
  expectedFingerprints: readonly string[] | undefined
) {
  if (
    !expectedFingerprints ||
    expectedFingerprints.length !== applicationNos.length ||
    expectedFingerprints.some(
      fingerprint =>
        typeof fingerprint !== "string" ||
        !adminDeletionFingerprintPattern.test(fingerprint)
    )
  ) {
    throw new AdminDeletionConflictError();
  }
}

function normalizeForAdminDeletionFingerprint(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value))
    return value.map(normalizeForAdminDeletionFingerprint);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map(key => [key, normalizeForAdminDeletionFingerprint(record[key])])
    );
  }
  return value;
}

export function getAdminDeletionFingerprint(
  row: Record<string, unknown>
): string {
  const stableJson = JSON.stringify(normalizeForAdminDeletionFingerprint(row));
  return createHash("sha256").update(stableJson, "utf8").digest("hex");
}

export async function getAdminDeletionPreviewWithDb(
  db: AdminDeletionDatabase,
  applicationNos: readonly string[]
): Promise<AdminDeletionPreviewRow[]> {
  assertAdminDeletionApplicationNos(applicationNos);
  const rows = (await db
    .select()
    .from(prayerCardApplications)
    .where(
      inArray(prayerCardApplications.applicationNo, [...applicationNos])
    )) as AdminDeletionRow[];
  if (rows.length !== applicationNos.length)
    throw new AdminDeletionConflictError();

  const rowsByApplicationNo = new Map<string, AdminDeletionRow>();
  for (const row of rows) {
    if (rowsByApplicationNo.has(row.applicationNo))
      throw new AdminDeletionConflictError();
    rowsByApplicationNo.set(row.applicationNo, row);
  }
  return applicationNos.map(applicationNo => {
    const row = rowsByApplicationNo.get(applicationNo);
    if (!row) throw new AdminDeletionConflictError();
    return {
      applicationNo: row.applicationNo,
      cardTitle: row.cardTitle,
      applicantName: row.applicantName,
      recipientName: row.recipientName,
      createdAt: row.createdAt,
      fingerprint: getAdminDeletionFingerprint(row),
    };
  });
}

export async function getAdminDeletionPreview(
  applicationNos: readonly string[]
) {
  const db = requireDb(await getDb());
  return getAdminDeletionPreviewWithDb(db, applicationNos);
}

export async function deleteAdminApplicationsWithDb(
  db: AdminDeletionDatabase,
  applicationNos: readonly string[],
  expectedFingerprints: readonly string[]
) {
  assertAdminDeletionApplicationNos(applicationNos);
  assertAdminDeletionFingerprints(applicationNos, expectedFingerprints);
  const exactApplicationNos = [...applicationNos];

  return db.transaction(async transaction => {
    const lockedRows = (await transaction
      .select()
      .from(prayerCardApplications)
      .where(inArray(prayerCardApplications.applicationNo, exactApplicationNos))
      .for("update")) as AdminDeletionRow[];
    if (lockedRows.length !== exactApplicationNos.length)
      throw new AdminDeletionConflictError();

    const lockedRowsByApplicationNo = new Map<string, AdminDeletionRow>();
    for (const row of lockedRows) {
      if (lockedRowsByApplicationNo.has(row.applicationNo))
        throw new AdminDeletionConflictError();
      lockedRowsByApplicationNo.set(row.applicationNo, row);
    }
    for (let index = 0; index < exactApplicationNos.length; index += 1) {
      const row = lockedRowsByApplicationNo.get(exactApplicationNos[index]);
      if (
        !row ||
        getAdminDeletionFingerprint(row) !== expectedFingerprints[index]
      ) {
        throw new AdminDeletionConflictError();
      }
    }

    const deleteResult = await transaction
      .delete(prayerCardApplications)
      .where(
        inArray(prayerCardApplications.applicationNo, exactApplicationNos)
      );
    // mysql2 returns [ResultSetHeader, FieldPacket[]], not a bare result header.
    const [resultHeader] = deleteResult as MySqlRawQueryResult;
    const affectedRows = Number(resultHeader?.affectedRows);
    if (
      !Number.isInteger(affectedRows) ||
      affectedRows !== exactApplicationNos.length
    ) {
      throw new AdminDeletionConflictError();
    }

    return { deletedCount: affectedRows, applicationNos: exactApplicationNos };
  });
}

export async function deleteAdminApplications(
  applicationNos: readonly string[],
  expectedFingerprints: readonly string[]
) {
  const db = requireDb(await getDb());
  return deleteAdminApplicationsWithDb(
    db,
    applicationNos,
    expectedFingerprints
  );
}

export async function createPrayerCardApplication(
  application: InsertPrayerCardApplication
): Promise<void> {
  const db = requireDb(await getDb());
  await db.insert(prayerCardApplications).values(application);
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = requireDb(await getDb());
  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }
    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error(
      "[Database] Failed to upsert user:",
      error instanceof Error ? error.name : "unknown error"
    );
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = requireDb(await getDb());
  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createAdminSession(
  session: InsertAdminSession
): Promise<void> {
  const db = requireDb(await getDb());
  await db.insert(adminSessions).values(session);
}

export async function getAdminSessionByTokenHash(tokenHash: string) {
  const db = requireDb(await getDb());
  const result = await db
    .select()
    .from(adminSessions)
    .where(eq(adminSessions.tokenHash, tokenHash))
    .limit(1);
  return result[0];
}

export async function deleteAdminSession(tokenHash: string): Promise<void> {
  const db = requireDb(await getDb());
  await db.delete(adminSessions).where(eq(adminSessions.tokenHash, tokenHash));
}

export async function deleteExpiredAdminSessions(
  now = new Date()
): Promise<void> {
  const db = requireDb(await getDb());
  await db.delete(adminSessions).where(lt(adminSessions.expiresAt, now));
}

function taipeiStartOfDay(date: string) {
  return new Date(`${date}T00:00:00.000+08:00`);
}

function buildApplicationWhere(
  filters: AdminApplicationFilter
): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.search) {
    const escaped = filters.search.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    const searchCondition = or(
      like(prayerCardApplications.applicationNo, pattern),
      like(prayerCardApplications.applicantName, pattern),
      like(prayerCardApplications.recipientName, pattern)
    );
    if (searchCondition) conditions.push(searchCondition);
  }
  if (filters.cardId)
    conditions.push(eq(prayerCardApplications.cardId, filters.cardId));
  if (filters.status)
    conditions.push(eq(prayerCardApplications.status, filters.status));
  if (filters.from)
    conditions.push(
      gte(prayerCardApplications.createdAt, taipeiStartOfDay(filters.from))
    );
  if (filters.to) {
    const afterEndOfTaipeiDay = new Date(
      taipeiStartOfDay(filters.to).getTime() + 24 * 60 * 60 * 1000
    );
    conditions.push(lt(prayerCardApplications.createdAt, afterEndOfTaipeiDay));
  }
  return conditions.length ? and(...conditions) : undefined;
}

const applicationAdminSelection = {
  applicationNo: prayerCardApplications.applicationNo,
  cardId: prayerCardApplications.cardId,
  cardTitle: prayerCardApplications.cardTitle,
  applicantName: prayerCardApplications.applicantName,
  recipientType: prayerCardApplications.recipientType,
  recipientName: prayerCardApplications.recipientName,
  examName: prayerCardApplications.examName,
  note: prayerCardApplications.note,
  practiceText: prayerCardApplications.practiceText,
  practiceDays: prayerCardApplications.practiceDays,
  dailyRecitations: prayerCardApplications.dailyRecitations,
  dedicationMode: prayerCardApplications.dedicationMode,
  dedicationText: prayerCardApplications.dedicationText,
  status: prayerCardApplications.status,
  applicationLunarDate: prayerCardApplications.applicationLunarDate,
  createdAt: prayerCardApplications.createdAt,
};

export async function listAdminApplications(
  filters: AdminApplicationListInput
) {
  const db = requireDb(await getDb());
  const where = buildApplicationWhere(filters);
  const [countResult, rows] = await Promise.all([
    db.select({ total: count() }).from(prayerCardApplications).where(where),
    db
      .select(applicationAdminSelection)
      .from(prayerCardApplications)
      .where(where)
      .orderBy(
        desc(prayerCardApplications.createdAt),
        desc(prayerCardApplications.applicationNo)
      )
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
  ]);
  return { rows, total: Number(countResult[0]?.total ?? 0) };
}

export async function getAdminApplicationsForExport(
  filters: AdminApplicationFilter
) {
  const db = requireDb(await getDb());
  return db
    .select(applicationAdminSelection)
    .from(prayerCardApplications)
    .where(buildApplicationWhere(filters))
    .orderBy(
      desc(prayerCardApplications.createdAt),
      desc(prayerCardApplications.applicationNo)
    );
}

export function getTaipeiMonthKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find(part => part.type === "year")?.value ?? "1970";
  const month = parts.find(part => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export async function getAdminStatistics(
  filters: AdminApplicationFilter = {},
  now = new Date()
) {
  const db = requireDb(await getDb());
  const where = buildApplicationWhere(filters);
  const [{ total = 0 } = {}] = await db
    .select({ total: count() })
    .from(prayerCardApplications)
    .where(where);
  const [statusRows, cardRows] = await Promise.all([
    db
      .select({ status: prayerCardApplications.status, total: count() })
      .from(prayerCardApplications)
      .where(where)
      .groupBy(prayerCardApplications.status),
    db
      .select({ cardId: prayerCardApplications.cardId, total: count() })
      .from(prayerCardApplications)
      .where(where)
      .groupBy(prayerCardApplications.cardId),
  ]);

  const monthKeys = Array.from({ length: 6 }, (_, index) => {
    const currentParts = getTaipeiMonthKey(now).split("-");
    const year = Number(currentParts[0]);
    const month = Number(currentParts[1]);
    const date = new Date(Date.UTC(year, month - 1 + index - 5, 1));
    return getTaipeiMonthKey(date);
  });
  const firstMonthStart = taipeiStartOfDay(`${monthKeys[0]}-01`);
  const monthlyWhere = where
    ? and(where, gte(prayerCardApplications.createdAt, firstMonthStart))
    : gte(prayerCardApplications.createdAt, firstMonthStart);
  const monthlyRows = await db
    .select({ createdAt: prayerCardApplications.createdAt })
    .from(prayerCardApplications)
    .where(monthlyWhere);

  const statusCounts = new Map(
    statusRows.map(row => [row.status, Number(row.total)])
  );
  const cardCounts = new Map(
    cardRows.map(row => [row.cardId, Number(row.total)])
  );
  const monthlyCounts = new Map(monthKeys.map(month => [month, 0]));
  for (const row of monthlyRows) {
    const month = getTaipeiMonthKey(row.createdAt);
    if (monthlyCounts.has(month))
      monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }

  return {
    total: Number(total),
    statuses: (
      ["pending", "processing", "completed", "cancelled"] as const
    ).map(status => ({
      status,
      total: statusCounts.get(status) ?? 0,
    })),
    cards: prayerCards.map(card => ({
      cardId: card.id,
      title: card.shortTitle,
      total: cardCounts.get(card.id) ?? 0,
    })),
    monthly: monthKeys.map(month => ({
      month,
      total: monthlyCounts.get(month) ?? 0,
    })),
  };
}
