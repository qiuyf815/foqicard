import {
  customType,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const mediumblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "mediumblob",
});

/**
 * Core user table backing the optional Manus OAuth flow.
 * The public prayer-card submission flow does not require a login.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const prayerCardApplications = mysqlTable(
  "prayer_card_applications",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    applicationNo: varchar("applicationNo", { length: 40 }).notNull().unique(),
    cardId: varchar("cardId", { length: 40 }).notNull(),
    cardTitle: varchar("cardTitle", { length: 180 }).notNull(),
    prayerContent: text("prayerContent").notNull(),
    applicantName: varchar("applicantName", { length: 100 }).notNull(),
    applicantContact: varchar("applicantContact", { length: 160 }),
    recipientType: mysqlEnum("recipientType", ["self", "other"]).notNull(),
    recipientName: varchar("recipientName", { length: 120 }).notNull(),
    lunarBirthday: varchar("lunarBirthday", { length: 80 }),
    examName: varchar("examName", { length: 160 }),
    note: text("note"),
    practiceOptionId: varchar("practiceOptionId", { length: 60 }),
    practiceOptionIds: json("practiceOptionIds").$type<string[]>(),
    practiceText: text("practiceText").notNull(),
    practiceDays: int("practiceDays"),
    dailyRecitations: int("dailyRecitations"),
    dedicationMode: mysqlEnum("dedicationMode", ["self", "officiant"]),
    dedicationText: text("dedicationText").notNull(),
    status: mysqlEnum("status", [
      "pending",
      "processing",
      "completed",
      "cancelled",
    ])
      .default("pending")
      .notNull(),
    consentVersion: varchar("consentVersion", { length: 40 }).notNull(),
    consentAcceptedAt: timestamp("consentAcceptedAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    applicationLunarDate: varchar("applicationLunarDate", { length: 40 }),
  },
  table => ({
    createdAtIndex: index("prayer_apps_created_idx").on(table.createdAt),
    cardStatusIndex: index("prayer_apps_card_status_idx").on(
      table.cardId,
      table.status
    ),
  })
);

export type PrayerCardApplication = typeof prayerCardApplications.$inferSelect;
export type InsertPrayerCardApplication =
  typeof prayerCardApplications.$inferInsert;

export const adminSessions = mysqlTable(
  "prayer_admin_sessions",
  {
    tokenHash: varchar("tokenHash", { length: 64 }).primaryKey(),
    credentialFingerprint: varchar("credentialFingerprint", {
      length: 64,
    }).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => ({
    expiresAtIndex: index("prayer_admin_session_expires_idx").on(
      table.expiresAt
    ),
  })
);

export type AdminSession = typeof adminSessions.$inferSelect;
export type InsertAdminSession = typeof adminSessions.$inferInsert;

/**
 * A collected card is private to exactly one verified LINE owner.  Metadata is
 * deliberately columnar and limited to the fields in shared/userCards.ts;
 * this table never joins or reads prayer_card_applications.
 */
export const userCards = mysqlTable(
  "prayer_user_cards",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    ownerKey: varchar("ownerKey", { length: 64 }).notNull(),
    applicationNo: varchar("applicationNo", { length: 40 }).notNull(),
    applicationDate: varchar("applicationDate", { length: 10 }).notNull(),
    applicationLunarDate: varchar("applicationLunarDate", {
      length: 80,
    }).notNull(),
    applicationLunarMonth: varchar("applicationLunarMonth", {
      length: 20,
    }).notNull(),
    cardId: varchar("cardId", { length: 40 }).notNull(),
    cardTitle: varchar("cardTitle", { length: 180 }).notNull(),
    recipientName: varchar("recipientName", { length: 120 }).notNull(),
    birthdayTemplateId: varchar("birthdayTemplateId", { length: 50 }),
    deceasedTemplateId: varchar("deceasedTemplateId", { length: 50 }),
    repentanceTemplateId: varchar("repentanceTemplateId", { length: 50 }),
    originalPng: mediumblob("originalPng").notNull(),
    previewJpeg: mediumblob("previewJpeg").notNull(),
    originalSha256: varchar("originalSha256", { length: 64 }).notNull(),
    consentVersion: varchar("consentVersion", { length: 40 })
      .default("line-card-collection-v1")
      .notNull(),
    consentAcceptedAt: timestamp("consentAcceptedAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
  },
  table => ({
    ownerApplicationUnique: uniqueIndex(
      "prayer_user_cards_owner_application_uq"
    ).on(table.ownerKey, table.applicationNo),
    ownerExpiresIndex: index("prayer_user_cards_owner_expires_idx").on(
      table.ownerKey,
      table.expiresAt
    ),
    ownerCreatedIndex: index("prayer_user_cards_owner_created_idx").on(
      table.ownerKey,
      table.createdAt
    ),
  })
);

export type UserCard = typeof userCards.$inferSelect;
export type InsertUserCard = typeof userCards.$inferInsert;

/**
 * A temporary upload exists only to back an uncollected share. It is never
 * returned by the collection list and is deleted after its capabilities end.
 */
export const temporaryUserCardShares = mysqlTable(
  "prayer_user_card_share_temporary",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    ownerKey: varchar("ownerKey", { length: 64 }).notNull(),
    applicationNo: varchar("applicationNo", { length: 40 }).notNull(),
    applicationDate: varchar("applicationDate", { length: 10 }).notNull(),
    applicationLunarDate: varchar("applicationLunarDate", {
      length: 80,
    }).notNull(),
    applicationLunarMonth: varchar("applicationLunarMonth", {
      length: 20,
    }).notNull(),
    cardId: varchar("cardId", { length: 40 }).notNull(),
    cardTitle: varchar("cardTitle", { length: 180 }).notNull(),
    recipientName: varchar("recipientName", { length: 120 }).notNull(),
    birthdayTemplateId: varchar("birthdayTemplateId", { length: 50 }),
    deceasedTemplateId: varchar("deceasedTemplateId", { length: 50 }),
    repentanceTemplateId: varchar("repentanceTemplateId", { length: 50 }),
    originalPng: mediumblob("originalPng").notNull(),
    previewJpeg: mediumblob("previewJpeg").notNull(),
    originalSha256: varchar("originalSha256", { length: 64 }).notNull(),
    consentVersion: varchar("consentVersion", { length: 40 })
      .default("line-card-share-v1")
      .notNull(),
    consentAcceptedAt: timestamp("consentAcceptedAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
  },
  table => ({
    ownerExpiresIndex: index("prayer_user_card_temp_owner_expires_idx").on(
      table.ownerKey,
      table.expiresAt
    ),
  })
);

export type TemporaryUserCardShare =
  typeof temporaryUserCardShares.$inferSelect;
export type InsertTemporaryUserCardShare =
  typeof temporaryUserCardShares.$inferInsert;

export const userCardShares = mysqlTable(
  "prayer_user_card_shares",
  {
    shareId: varchar("shareId", { length: 36 }).primaryKey(),
    ownerKey: varchar("ownerKey", { length: 64 }).notNull(),
    sourceType: mysqlEnum("sourceType", ["collection", "temporary"]).notNull(),
    collectionId: varchar("collectionId", { length: 36 }),
    temporaryId: varchar("temporaryId", { length: 36 }),
    tokenDigest: varchar("tokenDigest", { length: 64 }).notNull(),
    consentVersion: varchar("consentVersion", { length: 40 })
      .default("line-card-share-v1")
      .notNull(),
    consentAcceptedAt: timestamp("consentAcceptedAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
  },
  table => ({
    tokenDigestUnique: uniqueIndex(
      "prayer_user_card_shares_token_digest_uq"
    ).on(table.tokenDigest),
    ownerShareIndex: index("prayer_user_card_shares_owner_idx").on(
      table.ownerKey,
      table.shareId
    ),
    ownerExpiryIndex: index("prayer_user_card_shares_owner_expiry_idx").on(
      table.ownerKey,
      table.expiresAt
    ),
    collectionIndex: index("prayer_user_card_shares_collection_idx").on(
      table.collectionId
    ),
    temporaryIndex: index("prayer_user_card_shares_temporary_idx").on(
      table.temporaryId
    ),
  })
);

export type UserCardShare = typeof userCardShares.$inferSelect;
export type InsertUserCardShare = typeof userCardShares.$inferInsert;
