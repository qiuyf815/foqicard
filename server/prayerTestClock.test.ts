import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  createPrayerCardApplication: vi.fn(),
}));

vi.mock("./db", () => database);

import type { TrpcContext } from "./_core/context";
import { getPrayerRequestClock } from "./prayerTestClock";
import { applicationsRouter } from "./routers/applications";

function createCaller() {
  const context: TrpcContext = {
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
    user: null,
  };
  return applicationsRouter.createCaller(context);
}

function repentanceInput(overrides: Record<string, unknown> = {}) {
  return {
    cardId: "repentance" as const,
    applicantName: "測試申請人",
    recipientType: "self" as const,
    recipientName: "測試對象",
    consent: true as const,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-15T00:00:00.000Z"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("PRAYER_CARD_TEST_DATE", "");
  database.createPrayerCardApplication.mockReset();
  database.createPrayerCardApplication.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("getPrayerRequestClock", () => {
  it("enables the 2026-12-01 clock only for development repentance requests", () => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");
    const realNow = new Date("2026-11-15T00:00:00.000Z");

    const clock = getPrayerRequestClock("repentance", realNow);

    expect(clock).toEqual({
      now: new Date("2026-12-01T12:00:00+08:00"),
      isSimulation: true,
    });
    expect(clock.now).not.toBe(realNow);
  });

  it("ignores the flag in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");
    const realNow = new Date("2026-11-15T00:00:00.000Z");

    const clock = getPrayerRequestClock("repentance", realNow);

    expect(clock).toEqual({ now: realNow, isSimulation: false });
  });

  it.each([
    "birthday",
    "exam",
    "career",
    "health",
    "deceased",
    "karmic-relief",
  ])("ignores the flag for the existing %s card", cardId => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");
    const realNow = new Date("2026-11-15T00:00:00.000Z");

    const clock = getPrayerRequestClock(cardId, realNow);

    expect(clock).toEqual({ now: realNow, isSimulation: false });
  });

  it("ignores a missing test date flag", () => {
    delete process.env.PRAYER_CARD_TEST_DATE;
    const realNow = new Date("2026-11-15T00:00:00.000Z");

    const clock = getPrayerRequestClock("repentance", realNow);

    expect(clock).toEqual({ now: realNow, isSimulation: false });
  });

  it.each(["2026-11-15", "2026-12-01T00:00:00+08:00", "2026-12-02"])(
    "ignores an incorrect test date flag: %s",
    testDate => {
      vi.stubEnv("PRAYER_CARD_TEST_DATE", testDate);
      const realNow = new Date("2026-11-15T00:00:00.000Z");

      const clock = getPrayerRequestClock("repentance", realNow);

      expect(clock).toEqual({ now: realNow, isSimulation: false });
    }
  );
});

describe("applications availability with the request clock", () => {
  it("reports the simulated opening date and simulation state together", async () => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    const result = await createCaller().availability({ cardId: "repentance" });

    expect(result).toMatchObject({
      isOpen: true,
      periodText: "國曆每月 1～10 日（台灣時間）",
      nextOpenDate: null,
      currentDate: "2026-12-01",
      timeZone: "Asia/Taipei",
      isSimulation: true,
    });
  });

  it("uses the real date and stays closed when production carries the flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    const result = await createCaller().availability({ cardId: "repentance" });

    expect(result).toMatchObject({
      isOpen: false,
      currentDate: "2026-11-15",
      nextOpenDate: "2026-12-01",
      isSimulation: false,
    });
  });

  it.each([
    "birthday",
    "exam",
    "career",
    "health",
    "deceased",
    "karmic-relief",
  ] as const)("does not simulate availability for %s", async cardId => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    const result = await createCaller().availability({ cardId });

    expect(result).toMatchObject({
      isOpen: true,
      currentDate: "2026-11-15",
      isSimulation: false,
    });
  });
});

describe("applications.submit with the request clock", () => {
  it("accepts a valid simulated repentance request without writing the database", async () => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    const result = await createCaller().submit(
      repentanceInput({ practiceCompleted: true })
    );

    expect(result).toMatchObject({
      applicationNo: expect.stringMatching(/^TEST-FC-20261201-.+$/),
      applicationDate: "2026-12-01",
      cardId: "repentance",
      isSimulation: true,
      status: "pending",
    });
    expect(result.applicationNo).not.toMatch(/^FC-/);
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it.each([
    ["missing completed-practice confirmation", { practiceCompleted: false }],
    ["missing consent", { practiceCompleted: true, consent: false }],
    ["empty applicant name", { practiceCompleted: true, applicantName: "   " }],
  ])("rejects %s without writing the database", async (_label, overrides) => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    await expect(
      createCaller().submit(repentanceInput(overrides))
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it("rejects a normal 2026-11-15 repentance request outside the opening period", async () => {
    await expect(
      createCaller().submit(repentanceInput({ practiceCompleted: true }))
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("下一次開放日期為 2026-12-01"),
    });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it("does not accept a client-provided application date", async () => {
    vi.stubEnv("PRAYER_CARD_TEST_DATE", "2026-12-01");

    await expect(
      createCaller().submit(
        repentanceInput({
          practiceCompleted: true,
          applicationDate: "2026-12-01",
        })
      )
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });
});
