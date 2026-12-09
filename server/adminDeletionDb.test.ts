import { describe, expect, it, vi } from "vitest";
import {
  AdminDeletionConflictError,
  deleteAdminApplicationsWithDb,
  getAdminDeletionFingerprint,
  getAdminDeletionPreviewWithDb,
} from "./db";

type MockRow = Record<string, unknown> & {
  applicationNo: string;
  cardTitle: string;
  applicantName: string;
  recipientName: string;
  createdAt: Date;
};

const targets = ["APP-001", "APP-002"];
const lockedRows: MockRow[] = targets.map((applicationNo, index) => ({
  id: `row-id-${index + 1}`,
  applicationNo,
  cardId: "birthday",
  cardTitle: "測試卡",
  prayerContent: "測試祈福內容",
  applicantName: "測試申請人",
  applicantContact: null,
  recipientType: "self",
  recipientName: "測試對象",
  lunarBirthday: null,
  examName: null,
  note: null,
  practiceOptionId: "practice-1",
  practiceOptionIds: ["practice-1"],
  practiceText: "每日誦念",
  practiceDays: 7,
  dailyRecitations: 1080,
  dedicationMode: "self",
  dedicationText: "迴向測試",
  status: "pending",
  consentVersion: "prayer-card-privacy-v3",
  consentAcceptedAt: new Date("2026-11-15T02:00:00.000Z"),
  createdAt: new Date(`2026-11-15T0${3 + index}:00:00.000Z`),
  applicationLunarDate: "丙午年九月廿六",
}));
const fingerprints = lockedRows.map(row => getAdminDeletionFingerprint(row));

function mockDatabase(rows: MockRow[], affectedRows: number) {
  const lockQuery = {
    for: vi.fn().mockResolvedValue(rows),
  };
  const whereSelect = vi.fn().mockReturnValue(lockQuery);
  const fromSelect = vi.fn().mockReturnValue({ where: whereSelect });
  const select = vi.fn().mockReturnValue({ from: fromSelect });
  const whereDelete = vi.fn().mockResolvedValue([{ affectedRows }, []]);
  const deleteQuery = vi.fn().mockReturnValue({ where: whereDelete });
  const deleteOperation = vi.fn().mockReturnValue(deleteQuery());

  let committed = false;
  let rolledBack = false;
  const transaction = vi.fn(
    async (callback: (tx: unknown) => Promise<unknown>) => {
      try {
        const result = await callback({ select, delete: deleteOperation });
        committed = true;
        return result;
      } catch (error) {
        rolledBack = true;
        throw error;
      }
    }
  );

  return {
    db: { transaction } as never,
    select,
    lockQuery,
    deleteOperation,
    whereDelete,
    transaction,
    wasCommitted: () => committed,
    wasRolledBack: () => rolledBack,
  };
}

function mockPreviewDatabase(rows: MockRow[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return { db: { select } as never, select, where };
}

describe("admin deletion DB transaction", () => {
  it("previews complete rows and returns only public fields plus an internal fingerprint", async () => {
    const mock = mockPreviewDatabase(lockedRows);

    await expect(
      getAdminDeletionPreviewWithDb(mock.db, targets)
    ).resolves.toEqual(
      lockedRows.map(row => ({
        applicationNo: row.applicationNo,
        cardTitle: row.cardTitle,
        applicantName: row.applicantName,
        recipientName: row.recipientName,
        createdAt: row.createdAt,
        fingerprint: getAdminDeletionFingerprint(row),
      }))
    );
    expect(mock.select).toHaveBeenCalledWith();
    expect(mock.where).toHaveBeenCalledTimes(1);
  });

  it("locks exact targets and does not call DELETE when any target is missing", async () => {
    const mock = mockDatabase([lockedRows[0]], targets.length);

    await expect(
      deleteAdminApplicationsWithDb(mock.db, targets, fingerprints)
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    expect(mock.lockQuery.for).toHaveBeenCalledWith("update");
    expect(mock.deleteOperation).not.toHaveBeenCalled();
    expect(mock.wasCommitted()).toBe(false);
    expect(mock.wasRolledBack()).toBe(true);
  });

  it("rejects missing or malformed fingerprints before opening a transaction", async () => {
    const missing = mockDatabase(lockedRows, targets.length);
    await expect(
      deleteAdminApplicationsWithDb(missing.db, targets, [])
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    expect(missing.transaction).not.toHaveBeenCalled();

    const malformed = mockDatabase(lockedRows, targets.length);
    await expect(
      deleteAdminApplicationsWithDb(malformed.db, targets, [
        "0".repeat(63),
        "g".repeat(64),
      ])
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    expect(malformed.transaction).not.toHaveBeenCalled();
  });

  it.each([
    ["applicant name", { applicantName: "已被修改" }],
    ["status", { status: "completed" }],
    ["row id", { id: "replacement-row-id" }],
  ])(
    "rolls back without DELETE when the DB %s changed after preview",
    async (_field, change) => {
      const changedRows = lockedRows.map((row, index) =>
        index === 0 ? { ...row, ...change } : row
      );
      const mock = mockDatabase(changedRows, targets.length);

      await expect(
        deleteAdminApplicationsWithDb(mock.db, targets, fingerprints)
      ).rejects.toBeInstanceOf(AdminDeletionConflictError);
      expect(mock.deleteOperation).not.toHaveBeenCalled();
      expect(mock.wasCommitted()).toBe(false);
      expect(mock.wasRolledBack()).toBe(true);
    }
  );

  it("rolls back when DELETE affectedRows does not exactly match the locked targets", async () => {
    const mock = mockDatabase(lockedRows, 1);

    await expect(
      deleteAdminApplicationsWithDb(mock.db, targets, fingerprints)
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    expect(mock.lockQuery.for).toHaveBeenCalledWith("update");
    expect(mock.deleteOperation).toHaveBeenCalledTimes(1);
    expect(mock.whereDelete).toHaveBeenCalledTimes(1);
    expect(mock.wasCommitted()).toBe(false);
    expect(mock.wasRolledBack()).toBe(true);
  });

  it("commits only an exact full-snapshot match", async () => {
    const mock = mockDatabase(lockedRows, targets.length);

    await expect(
      deleteAdminApplicationsWithDb(mock.db, targets, fingerprints)
    ).resolves.toEqual({
      deletedCount: 2,
      applicationNos: targets,
    });
    expect(mock.wasCommitted()).toBe(true);
    expect(mock.wasRolledBack()).toBe(false);
  });

  it("rejects empty, duplicate, and over-limit DB helper inputs", async () => {
    const mock = mockDatabase(lockedRows, targets.length);

    await expect(
      deleteAdminApplicationsWithDb(mock.db, [], [])
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    await expect(
      deleteAdminApplicationsWithDb(
        mock.db,
        ["APP-001", "APP-001"],
        [fingerprints[0], fingerprints[0]]
      )
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    await expect(
      deleteAdminApplicationsWithDb(
        mock.db,
        Array.from({ length: 101 }, (_, index) => `APP-${index}`),
        Array.from({ length: 101 }, () => "0".repeat(64))
      )
    ).rejects.toBeInstanceOf(AdminDeletionConflictError);
    expect(mock.transaction).not.toHaveBeenCalled();
  });
});
