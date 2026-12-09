import { createHash } from "node:crypto";
import { getTableName, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { describe, expect, it } from "vitest";
import {
  temporaryUserCardShares,
  userCardShares,
  userCards,
} from "../drizzle/schema";
import {
  addCalendarMonthsClamped,
  CardContentConflictError,
  CardNotFoundError,
  collectUserCardWithDb,
  createCollectionShareWithDb,
  createTemporaryShareWithDb,
  getPrivateCardImageWithDb,
  getPublicCardImageWithDb,
  listCollectedCardsWithDb,
  normalizeCollectionCardData,
  removeCollectedCardWithDb,
  revokeShareWithDb,
  type UserCardsDatabase,
} from "./userCardsDb";

const dialect = new MySqlDialect();
const now = new Date("2026-01-31T12:00:00.000Z");
const cardData = {
  applicationNo: "FC-20260131-TEST",
  applicationDate: "2026-01-31",
  applicationLunarDate: "農曆十二月十三",
  applicationLunarMonth: "十二",
  cardId: "birthday" as const,
  cardTitle: "client-controlled title must not persist",
  recipientName: "測試居士",
  birthdayTemplateId: "HB01-01",
};
const asset = {
  originalPng: Buffer.from("complete-png-bytes"),
  previewJpeg: Buffer.from("preview-jpeg-bytes"),
  originalSha256: createHash("sha256")
    .update("complete-png-bytes")
    .digest("hex"),
};

type Row = Record<string, any>;

function tableRows(table: unknown, db: MemoryDb): Row[] {
  const name = getTableName(table as any);
  if (name === getTableName(userCards)) return db.cards;
  if (name === getTableName(userCardShares)) return db.shares;
  if (name === getTableName(temporaryUserCardShares)) return db.temporary;
  throw new Error(`Unexpected table ${name}`);
}

function matches(condition: SQL | undefined, row: Row): boolean {
  if (!condition) return true;
  const query = dialect.sqlToQuery(condition);
  const clauses = [
    ...query.sql.matchAll(/`[^`]+`\.`([^`]+)`\s*(<=|>|=)\s*\?/g),
  ];
  return clauses.every((match, index) => {
    const column = match[1];
    const operator = match[2];
    const expected = query.params[index];
    const actual = row[column];
    const actualComparable = actual instanceof Date ? actual.getTime() : actual;
    const expectedComparable: any =
      actual instanceof Date ? new Date(String(expected)).getTime() : expected;
    if (operator === "=") return actualComparable === expectedComparable;
    if (operator === ">") return actualComparable > expectedComparable;
    return actualComparable <= expectedComparable;
  });
}

class SelectQuery {
  private table?: unknown;
  private condition?: SQL;
  private max?: number;
  private start = 0;
  private selection: any;
  constructor(
    private readonly db: MemoryDb,
    selection?: any
  ) {
    this.selection = selection;
  }
  from(table: unknown) {
    this.table = table;
    return this;
  }
  where(condition: SQL) {
    this.condition = condition;
    return this;
  }
  orderBy() {
    return this;
  }
  limit(max: number) {
    this.max = max;
    return this;
  }
  offset(start: number) {
    this.start = start;
    return this;
  }
  then(
    resolve: (value: any) => unknown,
    reject?: (reason: unknown) => unknown
  ) {
    try {
      const rows = tableRows(this.table, this.db).filter(row =>
        matches(this.condition, row)
      );
      const sliced = rows.slice(
        this.start,
        this.max === undefined ? undefined : this.start + this.max
      );
      if (
        this.selection &&
        Object.prototype.hasOwnProperty.call(this.selection, "total")
      ) {
        return Promise.resolve([{ total: rows.length }]).then(resolve, reject);
      }
      const projected = this.selection
        ? sliced.map(row =>
            Object.fromEntries(
              Object.entries(this.selection as Record<string, any>).map(
                ([key, column]) => [key, row[column.name]]
              )
            )
          )
        : sliced;
      return Promise.resolve(projected).then(resolve, reject);
    } catch (error) {
      return Promise.reject(error).then(resolve, reject);
    }
  }
}

class MemoryDb implements UserCardsDatabase {
  cards: Row[] = [];
  temporary: Row[] = [];
  shares: Row[] = [];
  select(selection?: any) {
    return new SelectQuery(this, selection);
  }
  insert(table: unknown) {
    return {
      values: async (values: Row | Row[]) => {
        const rows = Array.isArray(values) ? values : [values];
        tableRows(table, this).push(...rows.map(row => ({ ...row })));
      },
    };
  }
  delete(table: unknown) {
    return {
      where: async (condition: SQL) => {
        const rows = tableRows(table, this);
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          if (matches(condition, rows[index])) rows.splice(index, 1);
        }
      },
    };
  }
  async transaction<T>(
    callback: (tx: UserCardsDatabase) => Promise<T>
  ): Promise<T> {
    return callback(this);
  }
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

describe("private user-card database boundaries", () => {
  it("clamps month end using Taiwan local calendar even when UTC has a different day", () => {
    const localStart = new Date("2026-01-31T00:30:00+08:00");
    const localEnd = new Date("2026-04-30T00:30:00+08:00");
    expect(addCalendarMonthsClamped(localStart, 3).getTime()).toBe(
      localEnd.getTime()
    );
    const leapStart = new Date("2027-11-30T00:30:00+08:00");
    const leapEnd = new Date("2028-02-29T00:30:00+08:00");
    expect(addCalendarMonthsClamped(leapStart, 3).getTime()).toBe(
      leapEnd.getTime()
    );
  });

  it("clamps calendar expiry and replaces client card titles with registry titles", () => {
    expect(
      addCalendarMonthsClamped(
        new Date("2026-01-31T12:00:00.000Z"),
        3
      ).toISOString()
    ).toBe("2026-04-30T12:00:00.000Z");
    expect(normalizeCollectionCardData(cardData)).toMatchObject({
      cardTitle: "生日祈福卡（壽星卡）",
      cardId: "birthday",
      birthdayTemplateId: "HB01-01",
    });
  });

  it("scopes list, private image, remove, and collection sharing to the owner", async () => {
    const db = new MemoryDb();
    const collected = await collectUserCardWithDb(
      db,
      "owner-a",
      cardData,
      asset,
      now
    );

    await expect(
      listCollectedCardsWithDb(db, "owner-b", 1, now)
    ).resolves.toMatchObject({ total: 0, items: [] });
    await expect(
      getPrivateCardImageWithDb(db, "owner-b", collected.id, "original", now)
    ).resolves.toBeUndefined();
    await expect(
      removeCollectedCardWithDb(db, "owner-b", collected.id, now)
    ).rejects.toBeInstanceOf(CardNotFoundError);
    await expect(
      createCollectionShareWithDb(db, "owner-b", collected.id, now)
    ).rejects.toBeInstanceOf(CardNotFoundError);
    expect(db.cards).toHaveLength(1);
  });

  it("is idempotent for the same owner/application/content and refuses a different PNG", async () => {
    const db = new MemoryDb();
    const first = await collectUserCardWithDb(
      db,
      "owner-a",
      cardData,
      asset,
      now
    );
    const retry = await collectUserCardWithDb(
      db,
      "owner-a",
      cardData,
      asset,
      now
    );
    expect(retry).toMatchObject({ id: first.id, alreadyCollected: true });

    const differentAsset = {
      ...asset,
      originalPng: Buffer.from("different-png-bytes"),
      originalSha256: sha("different-png-bytes"),
    };
    await expect(
      collectUserCardWithDb(db, "owner-a", cardData, differentAsset, now)
    ).rejects.toBeInstanceOf(CardContentConflictError);
    expect(db.cards).toHaveLength(1);
  });

  it("creates a temporary upload share that is not listed and cleans it after owner revoke", async () => {
    const db = new MemoryDb();
    const ticket = await createTemporaryShareWithDb(
      db,
      "owner-a",
      cardData,
      asset,
      now
    );
    expect(db.temporary).toHaveLength(1);
    await expect(
      listCollectedCardsWithDb(db, "owner-a", 1, now)
    ).resolves.toMatchObject({ total: 0, items: [] });
    await expect(
      revokeShareWithDb(db, "owner-b", ticket.shareId, now)
    ).rejects.toBeInstanceOf(CardNotFoundError);
    expect(db.temporary).toHaveLength(1);
    await revokeShareWithDb(db, "owner-a", ticket.shareId, now);
    expect(db.temporary).toHaveLength(0);
    await expect(
      getPublicCardImageWithDb(db, ticket.token, "original", now)
    ).resolves.toBeUndefined();
  });

  it("serves a live collection capability, but not after expiry, revoke, or source removal", async () => {
    const db = new MemoryDb();
    const collected = await collectUserCardWithDb(
      db,
      "owner-a",
      cardData,
      asset,
      now
    );
    const ticket = await createCollectionShareWithDb(
      db,
      "owner-a",
      collected.id,
      now
    );
    await expect(
      getPublicCardImageWithDb(db, ticket.token, "original", now)
    ).resolves.toEqual(asset.originalPng);
    await expect(
      getPublicCardImageWithDb(
        db,
        ticket.token,
        "original",
        new Date(now.getTime() + 24 * 60 * 60 * 1000 + 1)
      )
    ).resolves.toBeUndefined();

    const secondTicket = await createCollectionShareWithDb(
      db,
      "owner-a",
      collected.id,
      now
    );
    await revokeShareWithDb(db, "owner-a", secondTicket.shareId, now);
    await expect(
      getPublicCardImageWithDb(db, secondTicket.token, "preview", now)
    ).resolves.toBeUndefined();

    await removeCollectedCardWithDb(db, "owner-a", collected.id, now);
    expect(db.cards).toHaveLength(0);
    expect(db.shares).toHaveLength(0);
    await expect(
      getPublicCardImageWithDb(db, ticket.token, "original", now)
    ).resolves.toBeUndefined();
  });
});
