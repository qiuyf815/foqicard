import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => {
  class MockAdminDeletionConflictError extends Error {
    constructor() {
      super("Admin deletion target conflict");
      this.name = "AdminDeletionConflictError";
    }
  }

  return {
    AdminDeletionConflictError: MockAdminDeletionConflictError,
    getAdminDeletionPreview: vi.fn(),
    deleteAdminApplications: vi.fn(),
    getAdminStatistics: vi.fn(),
    listAdminApplications: vi.fn(),
  };
});

const auth = vi.hoisted(() => ({
  authenticateAdminRequest: vi.fn(),
  createAdminLoginSession: vi.fn(),
  revokeAdminLoginSession: vi.fn(),
}));

vi.mock("./db", () => database);
vi.mock("./adminAuth", () => auth);

import { adminRouter } from "./routers/admin";

const sessionA = {
  tokenHash: "a".repeat(64),
  expiresAt: new Date("2026-11-15T12:00:00.000Z"),
};
const sessionB = {
  tokenHash: "b".repeat(64),
  expiresAt: new Date("2026-11-15T12:00:00.000Z"),
};
const rows = [
  {
    applicationNo: "APP-001",
    cardTitle: "生日祈福卡",
    applicantName: "王小明",
    recipientName: "王小明",
    createdAt: new Date("2026-11-15T03:00:00.000Z"),
    fingerprint: "a".repeat(64),
  },
  {
    applicationNo: "APP-002",
    cardTitle: "事業加持卡",
    applicantName: "李小華",
    recipientName: "李小華",
    createdAt: new Date("2026-11-15T04:00:00.000Z"),
    fingerprint: "b".repeat(64),
  },
];
const publicRows = rows.map(({ fingerprint: _fingerprint, ...row }) => row);

function caller() {
  return adminRouter.createCaller({
    req: { headers: {}, ip: "127.0.0.1" } as never,
    res: {} as never,
    user: null,
  });
}

async function issuePreview(
  applicationNos = rows.map(row => row.applicationNo)
) {
  database.getAdminDeletionPreview.mockResolvedValueOnce(
    rows.filter(row => applicationNos.includes(row.applicationNo))
  );
  return caller().previewDeletion({ applicationNos });
}

function replaceTokenFingerprints(token: string, fingerprints: string[]) {
  const [version, encodedPayload, mac] = token.split(".");
  const payload = JSON.parse(
    Buffer.from(encodedPayload, "base64url").toString("utf8")
  );
  payload.fingerprints = fingerprints;
  const replacedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  return `${version}.${replacedPayload}.${mac}`;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PRAYER_ADMIN_PASSWORD", "unit-test-password-2026");
  vi.stubEnv("NODE_ENV", "production");
  auth.authenticateAdminRequest.mockResolvedValue(sessionA);
  database.getAdminDeletionPreview.mockResolvedValue(rows);
  database.deleteAdminApplications.mockResolvedValue({
    deletedCount: rows.length,
    applicationNos: rows.map(row => row.applicationNo),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("admin deletion API contract", () => {
  it.each(["A", "測"])(
    "supports 100 full-length %s targets with signed snapshots",
    async prefix => {
      const applicationNos = Array.from(
        { length: 100 },
        (_, index) => `${prefix.repeat(36)}${String(index).padStart(4, "0")}`
      );
      const batchRows = applicationNos.map(applicationNo => ({
        ...rows[0],
        applicationNo,
      }));
      database.getAdminDeletionPreview.mockResolvedValueOnce(batchRows);
      database.deleteAdminApplications.mockResolvedValueOnce({
        deletedCount: 100,
        applicationNos,
      });
      const preview = await caller().previewDeletion({ applicationNos });
      expect(preview.token.length).toBeGreaterThan(4096);
      expect(preview.token.length).toBeLessThan(32768);
      const result = await caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 100 筆",
        acknowledged: true,
      });
      expect(result).toEqual({ deletedCount: 100, applicationNos });
      expect(database.deleteAdminApplications).toHaveBeenCalledWith(
        applicationNos,
        batchRows.map(row => row.fingerprint)
      );
    }
  );

  it("rejects an unauthenticated preview and never reaches the database", async () => {
    auth.authenticateAdminRequest.mockResolvedValue(null);

    await expect(
      caller().previewDeletion({ applicationNos: ["APP-001"] })
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(database.getAdminDeletionPreview).not.toHaveBeenCalled();
  });

  it("returns an exact five-field preview, signs fingerprints, and does not delete", async () => {
    const result = await issuePreview();

    expect(result.rows).toEqual(publicRows);
    expect(result.rows[0]).not.toHaveProperty("fingerprint");
    expect(result.count).toBe(2);
    expect(result.confirmationText).toBe("刪除 2 筆");
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(result.token).not.toContain("unit-test-password-2026");
    const [, encodedPayload] = result.token.split(".");
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
    expect(payload.fingerprints).toEqual(rows.map(row => row.fingerprint));
    expect(database.getAdminDeletionPreview).toHaveBeenCalledWith([
      "APP-001",
      "APP-002",
    ]);
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("deletes only the application numbers and fingerprints signed in the preview token", async () => {
    const preview = await issuePreview(["APP-001", "APP-002"]);

    const result = await caller().deleteApplications({
      token: preview.token,
      confirmationText: preview.confirmationText,
      acknowledged: true,
    });

    expect(result).toEqual({
      deletedCount: 2,
      applicationNos: ["APP-001", "APP-002"],
    });
    expect(database.deleteAdminApplications).toHaveBeenCalledTimes(1);
    expect(database.deleteAdminApplications).toHaveBeenCalledWith(
      ["APP-001", "APP-002"],
      ["a".repeat(64), "b".repeat(64)]
    );
  });

  it("allows the normal production path when the server secret is configured", async () => {
    const preview = await issuePreview(["APP-001"]);
    database.deleteAdminApplications.mockResolvedValueOnce({
      deletedCount: 1,
      applicationNos: ["APP-001"],
    });

    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).resolves.toEqual({ deletedCount: 1, applicationNos: ["APP-001"] });
  });

  it("rejects empty, duplicate, over-limit, and overlong targets before DB access", async () => {
    await expect(
      caller().previewDeletion({ applicationNos: [] })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().previewDeletion({ applicationNos: ["APP-001", "APP-001"] })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      caller().previewDeletion({
        applicationNos: Array.from(
          { length: 101 },
          (_, index) => `APP-${index}`
        ),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().previewDeletion({ applicationNos: ["A".repeat(41)] })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(database.getAdminDeletionPreview).not.toHaveBeenCalled();
  });

  it("maps a missing preview target to conflict without a partial delete", async () => {
    database.getAdminDeletionPreview.mockRejectedValueOnce(
      new database.AdminDeletionConflictError()
    );

    await expect(
      caller().previewDeletion({ applicationNos: ["APP-001", "APP-002"] })
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("rejects a modified token, a tampered fingerprint, wrong confirmation, and false acknowledgement before DB delete", async () => {
    const preview = await issuePreview(["APP-001"]);
    const last = preview.token.at(-1);
    const modifiedToken = `${preview.token.slice(0, -1)}${last === "A" ? "B" : "A"}`;
    const tamperedFingerprintToken = replaceTokenFingerprints(preview.token, [
      "f".repeat(64),
    ]);

    await expect(
      caller().deleteApplications({
        token: modifiedToken,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      caller().deleteApplications({
        token: tamperedFingerprintToken,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 2 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 1 筆",
        acknowledged: false as never,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("rejects noncanonical MAC text even when decoded bytes are identical", async () => {
    const preview = await issuePreview(["APP-001"]);
    const alphabet =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const pieces = preview.token.split(".");
    const mac = pieces[2];
    const index = alphabet.indexOf(mac.at(-1)!);
    expect(index % 4).toBe(0);
    const alteredMac = `${mac.slice(0, -1)}${alphabet[index + 1]}`;
    expect(
      Buffer.from(alteredMac, "base64url").equals(Buffer.from(mac, "base64url"))
    ).toBe(true);
    pieces[2] = alteredMac;
    await expect(
      caller().deleteApplications({
        token: pieces.join("."),
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("rejects an expired token", async () => {
    const issuedAt = new Date("2026-11-15T10:00:00.000Z");
    vi.useFakeTimers({ now: issuedAt });
    const preview = await issuePreview(["APP-001"]);
    vi.setSystemTime(new Date(issuedAt.getTime() + 2 * 60 * 1000 + 1));

    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("rejects a token when the manager session changes", async () => {
    const preview = await issuePreview(["APP-001"]);
    auth.authenticateAdminRequest.mockResolvedValueOnce(sessionB);

    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(database.deleteAdminApplications).not.toHaveBeenCalled();
  });

  it("does not report success when the DB operation fails", async () => {
    const preview = await issuePreview(["APP-001"]);
    database.deleteAdminApplications.mockRejectedValueOnce(
      new Error("mock database failure")
    );

    await expect(
      caller().deleteApplications({
        token: preview.token,
        confirmationText: "刪除 1 筆",
        acknowledged: true,
      })
    ).rejects.toThrow("mock database failure");
    expect(database.deleteAdminApplications).toHaveBeenCalledWith(
      ["APP-001"],
      ["a".repeat(64)]
    );
  });
});
