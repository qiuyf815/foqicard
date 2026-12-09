import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, lte } from "drizzle-orm";
import {
  temporaryUserCardShares,
  userCardShares,
  userCards,
  type TemporaryUserCardShare,
  type UserCard,
  type UserCardShare,
} from "../drizzle/schema";
import {
  CARD_LIST_PAGE_SIZE,
  CARD_COLLECTION_CONSENT_VERSION,
  CARD_SHARE_CONSENT_VERSION,
  collectionCardDataSchema,
  type CollectionCardData,
  type CollectedCardItem,
} from "../shared/userCards";
import { getPrayerCard } from "../shared/prayerCards";
import {
  birthdayCardTemplates,
  deceasedCardTemplates,
} from "../client/src/features/portal/cardDownload";
import { repentanceCardTemplates } from "../client/src/features/portal/repentanceTemplates";
import { getDb } from "./db";
import type { CardImageAsset } from "./userCardImages";

const COLLECTION_MONTHS = 3;
const SHARE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,64}$/;

export class CardInputError extends Error {
  constructor() {
    super("Invalid card data");
    this.name = "CardInputError";
  }
}

export class CardNotFoundError extends Error {
  constructor() {
    super("Card not found");
    this.name = "CardNotFoundError";
  }
}

export class CardContentConflictError extends Error {
  constructor() {
    super("Card content conflicts with an existing collection");
    this.name = "CardContentConflictError";
  }
}

export type CardImageKind = "original" | "preview";

/** A deliberately small structural DB type makes every operation injectable in unit tests. */
export type UserCardsDatabase = {
  select: (...args: any[]) => any;
  insert: (...args: any[]) => any;
  delete: (...args: any[]) => any;
  transaction?: <T>(
    callback: (tx: UserCardsDatabase) => Promise<T>
  ) => Promise<T>;
};

function requireDb(db: Awaited<ReturnType<typeof getDb>>): UserCardsDatabase {
  if (!db) throw new Error("Database is not available");
  return db as UserCardsDatabase;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function addCalendarMonthsClamped(date: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 0)
    throw new Error("Invalid month count");
  const taipeiOffset = 8 * 60 * 60 * 1000;
  const result = new Date(date.getTime() + taipeiOffset);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDay));
  return new Date(result.getTime() - taipeiOffset);
}

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

function hasOnlyTemplate(
  data: CollectionCardData,
  expected: "birthday" | "deceased" | "repentance" | null
): boolean {
  const entries = [
    ["birthday", data.birthdayTemplateId],
    ["deceased", data.deceasedTemplateId],
    ["repentance", data.repentanceTemplateId],
  ] as const;
  return entries.every(([kind, value]) =>
    kind === expected ? typeof value === "string" : value === undefined
  );
}

function isKnownTemplate(
  value: string | undefined,
  templates: readonly { id: string }[]
): boolean {
  return (
    typeof value === "string" &&
    templates.some(template => template.id === value)
  );
}

/**
 * Normalizes user-supplied metadata against server-owned card and template
 * registries. No application lookup is performed and cardTitle is never
 * trusted from the client.
 */
export function normalizeCollectionCardData(
  value: unknown
): CollectionCardData {
  const parsed = collectionCardDataSchema.safeParse(value);
  if (!parsed.success) throw new CardInputError();
  const data = parsed.data;
  const card = getPrayerCard(data.cardId);
  if (!card || !isCalendarDate(data.applicationDate))
    throw new CardInputError();

  if (data.cardId === "birthday") {
    if (
      !isKnownTemplate(data.birthdayTemplateId, birthdayCardTemplates) ||
      !hasOnlyTemplate(data, "birthday")
    ) {
      throw new CardInputError();
    }
  } else if (data.cardId === "deceased") {
    if (
      !isKnownTemplate(data.deceasedTemplateId, deceasedCardTemplates) ||
      !hasOnlyTemplate(data, "deceased")
    ) {
      throw new CardInputError();
    }
  } else if (data.cardId === "repentance") {
    if (
      !isKnownTemplate(data.repentanceTemplateId, repentanceCardTemplates) ||
      !hasOnlyTemplate(data, "repentance")
    ) {
      throw new CardInputError();
    }
  } else if (!hasOnlyTemplate(data, null)) {
    throw new CardInputError();
  }

  return {
    applicationNo: data.applicationNo,
    applicationDate: data.applicationDate,
    applicationLunarDate: data.applicationLunarDate,
    applicationLunarMonth: data.applicationLunarMonth,
    cardId: data.cardId,
    cardTitle: card.title,
    recipientName: data.recipientName,
    ...(data.birthdayTemplateId
      ? { birthdayTemplateId: data.birthdayTemplateId }
      : {}),
    ...(data.deceasedTemplateId
      ? { deceasedTemplateId: data.deceasedTemplateId }
      : {}),
    ...(data.repentanceTemplateId
      ? { repentanceTemplateId: data.repentanceTemplateId }
      : {}),
  };
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? new Date(value.getTime()) : new Date(value);
}

function sameCardData(
  row: UserCard | TemporaryUserCardShare,
  data: CollectionCardData
): boolean {
  return (
    row.applicationNo === data.applicationNo &&
    row.applicationDate === data.applicationDate &&
    row.applicationLunarDate === data.applicationLunarDate &&
    row.applicationLunarMonth === data.applicationLunarMonth &&
    row.cardId === data.cardId &&
    row.cardTitle === data.cardTitle &&
    row.recipientName === data.recipientName &&
    (row.birthdayTemplateId ?? undefined) === data.birthdayTemplateId &&
    (row.deceasedTemplateId ?? undefined) === data.deceasedTemplateId &&
    (row.repentanceTemplateId ?? undefined) === data.repentanceTemplateId
  );
}

function cardDataFromRow(
  row: Pick<
    UserCard,
    | "applicationNo"
    | "applicationDate"
    | "applicationLunarDate"
    | "applicationLunarMonth"
    | "cardId"
    | "cardTitle"
    | "recipientName"
    | "birthdayTemplateId"
    | "deceasedTemplateId"
    | "repentanceTemplateId"
  >
): CollectionCardData {
  return {
    applicationNo: row.applicationNo,
    applicationDate: row.applicationDate,
    applicationLunarDate: row.applicationLunarDate,
    applicationLunarMonth: row.applicationLunarMonth,
    cardId: row.cardId as CollectionCardData["cardId"],
    cardTitle: row.cardTitle,
    recipientName: row.recipientName,
    ...(row.birthdayTemplateId
      ? { birthdayTemplateId: row.birthdayTemplateId }
      : {}),
    ...(row.deceasedTemplateId
      ? { deceasedTemplateId: row.deceasedTemplateId }
      : {}),
    ...(row.repentanceTemplateId
      ? { repentanceTemplateId: row.repentanceTemplateId }
      : {}),
  };
}

function metadataValues(data: CollectionCardData) {
  return {
    applicationNo: data.applicationNo,
    applicationDate: data.applicationDate,
    applicationLunarDate: data.applicationLunarDate,
    applicationLunarMonth: data.applicationLunarMonth,
    cardId: data.cardId,
    cardTitle: data.cardTitle,
    recipientName: data.recipientName,
    birthdayTemplateId: data.birthdayTemplateId ?? null,
    deceasedTemplateId: data.deceasedTemplateId ?? null,
    repentanceTemplateId: data.repentanceTemplateId ?? null,
  };
}

async function pruneExpiredOwnerDataWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  now: Date
): Promise<void> {
  // Remove capabilities first so a temporary row can be removed only after no
  // live capability can point at it.
  await db
    .delete(userCardShares)
    .where(
      and(
        eq(userCardShares.ownerKey, ownerKey),
        lte(userCardShares.expiresAt, now)
      )
    );
  await db
    .delete(temporaryUserCardShares)
    .where(
      and(
        eq(temporaryUserCardShares.ownerKey, ownerKey),
        lte(temporaryUserCardShares.expiresAt, now)
      )
    );
  await db
    .delete(userCards)
    .where(
      and(eq(userCards.ownerKey, ownerKey), lte(userCards.expiresAt, now))
    );
}

export async function pruneExpiredOwnerData(
  ownerKey: string,
  now = new Date()
): Promise<void> {
  await pruneExpiredOwnerDataWithDb(requireDb(await getDb()), ownerKey, now);
}

function collectedItem(
  row: Pick<
    UserCard,
    | "id"
    | "createdAt"
    | "expiresAt"
    | "applicationNo"
    | "applicationDate"
    | "applicationLunarDate"
    | "applicationLunarMonth"
    | "cardId"
    | "cardTitle"
    | "recipientName"
    | "birthdayTemplateId"
    | "deceasedTemplateId"
    | "repentanceTemplateId"
  >
): CollectedCardItem {
  return {
    id: row.id,
    cardData: cardDataFromRow(row),
    createdAt: asDate(row.createdAt).toISOString(),
    expiresAt: asDate(row.expiresAt).toISOString(),
    previewUrl: `/api/my-cards/${encodeURIComponent(row.id)}/preview`,
  };
}

export async function listCollectedCardsWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  page: number,
  now = new Date()
) {
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const offset = (page - 1) * CARD_LIST_PAGE_SIZE;
  const [totalRows, rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(userCards)
      .where(
        and(eq(userCards.ownerKey, ownerKey), gt(userCards.expiresAt, now))
      ),
    db
      .select({
        id: userCards.id,
        applicationNo: userCards.applicationNo,
        applicationDate: userCards.applicationDate,
        applicationLunarDate: userCards.applicationLunarDate,
        applicationLunarMonth: userCards.applicationLunarMonth,
        cardId: userCards.cardId,
        cardTitle: userCards.cardTitle,
        recipientName: userCards.recipientName,
        birthdayTemplateId: userCards.birthdayTemplateId,
        deceasedTemplateId: userCards.deceasedTemplateId,
        repentanceTemplateId: userCards.repentanceTemplateId,
        createdAt: userCards.createdAt,
        expiresAt: userCards.expiresAt,
      })
      .from(userCards)
      .where(
        and(eq(userCards.ownerKey, ownerKey), gt(userCards.expiresAt, now))
      )
      .orderBy(desc(userCards.createdAt), desc(userCards.id))
      .limit(CARD_LIST_PAGE_SIZE)
      .offset(offset),
  ]);
  return {
    items: rows.map(collectedItem),
    total: Number(totalRows[0]?.total ?? 0),
    page,
    pageSize: CARD_LIST_PAGE_SIZE,
  };
}

export async function listCollectedCards(
  ownerKey: string,
  page: number,
  now = new Date()
) {
  return listCollectedCardsWithDb(
    requireDb(await getDb()),
    ownerKey,
    page,
    now
  );
}

function collectionValues(
  ownerKey: string,
  id: string,
  data: CollectionCardData,
  asset: CardImageAsset,
  now: Date
) {
  return {
    id,
    ownerKey,
    ...metadataValues(data),
    originalPng: asset.originalPng,
    previewJpeg: asset.previewJpeg,
    originalSha256: asset.originalSha256,
    consentVersion: CARD_COLLECTION_CONSENT_VERSION,
    consentAcceptedAt: now,
    createdAt: now,
    expiresAt: addCalendarMonthsClamped(now, COLLECTION_MONTHS),
  };
}

export async function collectUserCardWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  rawData: unknown,
  asset: CardImageAsset,
  now = new Date()
) {
  const data = normalizeCollectionCardData(rawData);
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const findExisting = async () => {
    const rows = await db
      .select()
      .from(userCards)
      .where(
        and(
          eq(userCards.ownerKey, ownerKey),
          eq(userCards.applicationNo, data.applicationNo)
        )
      )
      .limit(1);
    return rows[0] as UserCard | undefined;
  };

  const existing = await findExisting();
  if (existing) {
    if (
      existing.originalSha256 !== asset.originalSha256 ||
      !sameCardData(existing, data)
    ) {
      throw new CardContentConflictError();
    }
    return {
      id: existing.id,
      alreadyCollected: true,
      expiresAt: asDate(existing.expiresAt).toISOString(),
    };
  }

  const id = randomUUID();
  const values = collectionValues(ownerKey, id, data, asset, now);
  try {
    await db.insert(userCards).values(values);
  } catch (error) {
    // The unique owner/applicationNo index closes the race between concurrent
    // retries. Re-read only under the same owner scope and never overwrite.
    const raced = await findExisting();
    if (!raced) throw error;
    if (
      raced.originalSha256 !== asset.originalSha256 ||
      !sameCardData(raced, data)
    ) {
      throw new CardContentConflictError();
    }
    return {
      id: raced.id,
      alreadyCollected: true,
      expiresAt: asDate(raced.expiresAt).toISOString(),
    };
  }
  return {
    id,
    alreadyCollected: false,
    expiresAt: values.expiresAt.toISOString(),
  };
}

export async function collectUserCard(
  ownerKey: string,
  rawData: unknown,
  asset: CardImageAsset,
  now = new Date()
) {
  return collectUserCardWithDb(
    requireDb(await getDb()),
    ownerKey,
    rawData,
    asset,
    now
  );
}

async function runInTransaction<T>(
  db: UserCardsDatabase,
  operation: (tx: UserCardsDatabase) => Promise<T>
): Promise<T> {
  return db.transaction ? db.transaction(operation) : operation(db);
}

export async function removeCollectedCardWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  id: string,
  now = new Date()
): Promise<void> {
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const rows = await db
    .select()
    .from(userCards)
    .where(and(eq(userCards.ownerKey, ownerKey), eq(userCards.id, id)))
    .limit(1);
  if (!rows[0]) throw new CardNotFoundError();
  await runInTransaction(db, async tx => {
    await tx
      .delete(userCardShares)
      .where(
        and(
          eq(userCardShares.ownerKey, ownerKey),
          eq(userCardShares.collectionId, id)
        )
      );
    await tx
      .delete(userCards)
      .where(and(eq(userCards.ownerKey, ownerKey), eq(userCards.id, id)));
  });
}

export async function removeCollectedCard(
  ownerKey: string,
  id: string,
  now = new Date()
): Promise<void> {
  await removeCollectedCardWithDb(requireDb(await getDb()), ownerKey, id, now);
}

async function findLiveCollectionWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  id: string,
  now: Date
): Promise<UserCard> {
  const rows = await db
    .select()
    .from(userCards)
    .where(
      and(
        eq(userCards.ownerKey, ownerKey),
        eq(userCards.id, id),
        gt(userCards.expiresAt, now)
      )
    )
    .limit(1);
  const row = rows[0] as UserCard | undefined;
  if (!row) throw new CardNotFoundError();
  return row;
}

function newBearerToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

function shareTicketParts(shareId: string, token: string, expiresAt: Date) {
  return { shareId, token, expiresAt };
}

export async function createCollectionShareWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  id: string,
  now = new Date()
) {
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const source = await findLiveCollectionWithDb(db, ownerKey, id, now);
  const token = newBearerToken();
  const shareId = randomUUID();
  const expiresAt = new Date(
    Math.min(
      now.getTime() + SHARE_MAX_AGE_MS,
      asDate(source.expiresAt).getTime()
    )
  );
  await db.insert(userCardShares).values({
    shareId,
    ownerKey,
    sourceType: "collection",
    collectionId: source.id,
    temporaryId: null,
    tokenDigest: sha256(token),
    consentVersion: CARD_SHARE_CONSENT_VERSION,
    consentAcceptedAt: now,
    createdAt: now,
    expiresAt,
  });
  return shareTicketParts(shareId, token, expiresAt);
}

export async function createCollectionShare(
  ownerKey: string,
  id: string,
  now = new Date()
) {
  return createCollectionShareWithDb(
    requireDb(await getDb()),
    ownerKey,
    id,
    now
  );
}

export async function createTemporaryShareWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  rawData: unknown,
  asset: CardImageAsset,
  now = new Date()
) {
  const data = normalizeCollectionCardData(rawData);
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const temporaryId = randomUUID();
  const shareId = randomUUID();
  const token = newBearerToken();
  const expiresAt = new Date(now.getTime() + SHARE_MAX_AGE_MS);
  const row = {
    id: temporaryId,
    ownerKey,
    ...metadataValues(data),
    originalPng: asset.originalPng,
    previewJpeg: asset.previewJpeg,
    originalSha256: asset.originalSha256,
    consentVersion: CARD_SHARE_CONSENT_VERSION,
    consentAcceptedAt: now,
    createdAt: now,
    expiresAt,
  };
  await runInTransaction(db, async tx => {
    await tx.insert(temporaryUserCardShares).values(row);
    await tx.insert(userCardShares).values({
      shareId,
      ownerKey,
      sourceType: "temporary",
      collectionId: null,
      temporaryId,
      tokenDigest: sha256(token),
      consentVersion: CARD_SHARE_CONSENT_VERSION,
      consentAcceptedAt: now,
      createdAt: now,
      expiresAt,
    });
  });
  return shareTicketParts(shareId, token, expiresAt);
}

export async function createTemporaryShare(
  ownerKey: string,
  rawData: unknown,
  asset: CardImageAsset,
  now = new Date()
) {
  return createTemporaryShareWithDb(
    requireDb(await getDb()),
    ownerKey,
    rawData,
    asset,
    now
  );
}

export async function revokeShareWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  shareId: string,
  now = new Date()
): Promise<void> {
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const rows = await db
    .select()
    .from(userCardShares)
    .where(
      and(
        eq(userCardShares.ownerKey, ownerKey),
        eq(userCardShares.shareId, shareId),
        gt(userCardShares.expiresAt, now)
      )
    )
    .limit(1);
  const share = rows[0] as UserCardShare | undefined;
  if (!share) throw new CardNotFoundError();

  await runInTransaction(db, async tx => {
    await tx
      .delete(userCardShares)
      .where(
        and(
          eq(userCardShares.ownerKey, ownerKey),
          eq(userCardShares.shareId, shareId)
        )
      );
    if (share.sourceType === "temporary" && share.temporaryId) {
      const liveCapabilities = await tx
        .select({ shareId: userCardShares.shareId })
        .from(userCardShares)
        .where(
          and(
            eq(userCardShares.ownerKey, ownerKey),
            eq(userCardShares.temporaryId, share.temporaryId),
            gt(userCardShares.expiresAt, now)
          )
        )
        .limit(1);
      if (liveCapabilities.length === 0) {
        await tx
          .delete(temporaryUserCardShares)
          .where(
            and(
              eq(temporaryUserCardShares.ownerKey, ownerKey),
              eq(temporaryUserCardShares.id, share.temporaryId)
            )
          );
      }
    }
  });
}

export async function revokeShare(
  ownerKey: string,
  shareId: string,
  now = new Date()
): Promise<void> {
  await revokeShareWithDb(requireDb(await getDb()), ownerKey, shareId, now);
}

export async function getPrivateCardImageWithDb(
  db: UserCardsDatabase,
  ownerKey: string,
  id: string,
  kind: CardImageKind,
  now = new Date()
): Promise<Buffer | undefined> {
  await pruneExpiredOwnerDataWithDb(db, ownerKey, now);
  const rows = await db
    .select({
      originalPng: userCards.originalPng,
      previewJpeg: userCards.previewJpeg,
    })
    .from(userCards)
    .where(
      and(
        eq(userCards.ownerKey, ownerKey),
        eq(userCards.id, id),
        gt(userCards.expiresAt, now)
      )
    )
    .limit(1);
  const row = rows[0] as
    | Pick<UserCard, "originalPng" | "previewJpeg">
    | undefined;
  if (!row) return undefined;
  return Buffer.from(kind === "original" ? row.originalPng : row.previewJpeg);
}

export async function getPrivateCardImage(
  ownerKey: string,
  id: string,
  kind: CardImageKind,
  now = new Date()
) {
  return getPrivateCardImageWithDb(
    requireDb(await getDb()),
    ownerKey,
    id,
    kind,
    now
  );
}

export async function getPublicCardImageWithDb(
  db: UserCardsDatabase,
  token: string,
  kind: CardImageKind,
  now = new Date()
): Promise<Buffer | undefined> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return undefined;
  const shareRows = await db
    .select()
    .from(userCardShares)
    .where(
      and(
        eq(userCardShares.tokenDigest, sha256(token)),
        gt(userCardShares.expiresAt, now)
      )
    )
    .limit(1);
  const share = shareRows[0] as UserCardShare | undefined;
  if (!share) return undefined;

  if (share.sourceType === "collection" && share.collectionId) {
    const rows = await db
      .select({
        originalPng: userCards.originalPng,
        previewJpeg: userCards.previewJpeg,
        expiresAt: userCards.expiresAt,
      })
      .from(userCards)
      .where(
        and(
          eq(userCards.ownerKey, share.ownerKey),
          eq(userCards.id, share.collectionId),
          gt(userCards.expiresAt, now)
        )
      )
      .limit(1);
    const row = rows[0] as
      | Pick<UserCard, "originalPng" | "previewJpeg" | "expiresAt">
      | undefined;
    if (!row || asDate(row.expiresAt).getTime() <= now.getTime())
      return undefined;
    return Buffer.from(kind === "original" ? row.originalPng : row.previewJpeg);
  }

  if (share.sourceType === "temporary" && share.temporaryId) {
    const rows = await db
      .select({
        originalPng: temporaryUserCardShares.originalPng,
        previewJpeg: temporaryUserCardShares.previewJpeg,
        expiresAt: temporaryUserCardShares.expiresAt,
      })
      .from(temporaryUserCardShares)
      .where(
        and(
          eq(temporaryUserCardShares.ownerKey, share.ownerKey),
          eq(temporaryUserCardShares.id, share.temporaryId),
          gt(temporaryUserCardShares.expiresAt, now)
        )
      )
      .limit(1);
    const row = rows[0] as
      | Pick<
          TemporaryUserCardShare,
          "originalPng" | "previewJpeg" | "expiresAt"
        >
      | undefined;
    if (!row || asDate(row.expiresAt).getTime() <= now.getTime())
      return undefined;
    return Buffer.from(kind === "original" ? row.originalPng : row.previewJpeg);
  }
  return undefined;
}

export async function getPublicCardImage(
  token: string,
  kind: CardImageKind,
  now = new Date()
) {
  return getPublicCardImageWithDb(requireDb(await getDb()), token, kind, now);
}
