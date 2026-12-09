import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  createPrayerCardApplication: vi.fn(),
}));

vi.mock("./db", () => database);

import { getCardAvailability } from "../shared/cardAvailability";
import type { TrpcContext } from "./_core/context";
import { applicationsRouter } from "./routers/applications";

const REPENTANCE_PRACTICE_TEXT =
  "申請前已完成：每日都有做懺悔法門，持續 1 個月";
const REPENTANCE_PRACTICE_OPTION_ID = "repentance-month-completed";
const REPENTANCE_DEDICATION = "請依所修懺悔法門的迴向文辦理。";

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
  vi.setSystemTime(new Date("2026-11-01T00:00:00.000Z"));
  database.createPrayerCardApplication.mockReset();
  database.createPrayerCardApplication.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getCardAvailability", () => {
  it("opens at Taiwan midnight on the first day and reports the Taipei date", () => {
    expect(
      getCardAvailability("repentance", new Date("2026-10-31T16:00:00.000Z"))
    ).toEqual({
      isOpen: true,
      periodText: "國曆每月 1～10 日（台灣時間）",
      nextOpenDate: null,
      currentDate: "2026-11-01",
      timeZone: "Asia/Taipei",
    });
  });

  it("stays open through the final millisecond of the tenth day", () => {
    const availability = getCardAvailability(
      "repentance",
      new Date("2026-11-10T15:59:59.999Z")
    );
    expect(availability.isOpen).toBe(true);
    expect(availability.currentDate).toBe("2026-11-10");
    expect(availability.nextOpenDate).toBeNull();
  });

  it("uses the Taiwan calendar date rather than the UTC calendar date", () => {
    const availability = getCardAvailability(
      "repentance",
      new Date("2026-11-10T16:00:00.000Z")
    );
    expect(availability).toMatchObject({
      isOpen: false,
      currentDate: "2026-11-11",
      nextOpenDate: "2026-12-01",
      timeZone: "Asia/Taipei",
    });
  });

  it("rolls the next opening date into the next year from December", () => {
    expect(
      getCardAvailability("repentance", new Date("2026-12-11T00:00:00.000Z"))
    ).toMatchObject({
      isOpen: false,
      currentDate: "2026-12-11",
      nextOpenDate: "2027-01-01",
    });
  });

  it("keeps normal cards open year-round", () => {
    expect(
      getCardAvailability("birthday", new Date("2026-11-11T00:00:00.000Z"))
    ).toEqual({
      isOpen: true,
      periodText: "全年開放申請",
      nextOpenDate: null,
      currentDate: "2026-11-11",
      timeZone: "Asia/Taipei",
    });
  });
});

describe("applications.submit for repentance", () => {
  it("exposes the availability query for the frontend", async () => {
    const result = await createCaller().availability({ cardId: "repentance" });
    expect(result).toMatchObject({
      isOpen: true,
      periodText: "國曆每月 1～10 日（台灣時間）",
      nextOpenDate: null,
      currentDate: "2026-11-01",
      timeZone: "Asia/Taipei",
    });
  });

  it("rejects an eleventh-day submission before touching the database", async () => {
    vi.setSystemTime(new Date("2026-11-10T16:00:00.000Z"));

    await expect(
      createCaller().submit(repentanceInput({ practiceCompleted: true }))
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("下一次開放日期為 2026-12-01"),
    });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it("requires an explicit completed-practice confirmation", async () => {
    await expect(
      createCaller().submit(repentanceInput())
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("申請前已每日做懺悔法門"),
    });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it("rejects extra days, recitations, dedication, or merit fields", async () => {
    await expect(
      createCaller().submit(
        repentanceInput({
          practiceCompleted: true,
          practiceOptionIds: ["some-other-practice"],
          practiceDays: 30,
          dailyRecitations: 1000,
          dedicationMode: "self",
        })
      )
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
  });

  it("stores the completion evidence without converting one month to thirty days", async () => {
    const now = new Date("2026-11-01T00:00:00.000Z");
    vi.setSystemTime(now);

    const result = await createCaller().submit(
      repentanceInput({ practiceCompleted: true })
    );
    const saved = database.createPrayerCardApplication.mock.calls[0]?.[0];

    expect(saved).toMatchObject({
      cardId: "repentance",
      practiceText: REPENTANCE_PRACTICE_TEXT,
      practiceOptionId: REPENTANCE_PRACTICE_OPTION_ID,
      practiceOptionIds: [REPENTANCE_PRACTICE_OPTION_ID],
      practiceDays: null,
      dailyRecitations: null,
      dedicationMode: null,
      dedicationText: REPENTANCE_DEDICATION,
      createdAt: now,
      consentAcceptedAt: now,
    });
    expect(saved.practiceText).not.toContain("30 天");
    expect(result.practiceTexts).toEqual([REPENTANCE_PRACTICE_TEXT]);
    expect(database.createPrayerCardApplication).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["birthday", { practiceOptionIds: ["kshitigarbha-1080"] as string[] }],
    ["exam", { practiceOptionIds: ["kshitigarbha-1080"] as string[] }],
    ["career", { practiceOptionIds: ["kshitigarbha-1080"] as string[] }],
    ["health", { practiceOptionIds: ["kshitigarbha-1080"] as string[] }],
    ["deceased", { practiceOptionIds: ["kshitigarbha-1080"] as string[] }],
    ["karmic-relief", { practiceDays: 1, dedicationMode: "self" }],
  ] as const)(
    "keeps the existing %s card open outside the repentance period",
    async (cardId, fields) => {
      vi.setSystemTime(new Date("2026-11-11T00:00:00.000Z"));

      await createCaller().submit({
        ...repentanceInput(),
        cardId,
        ...fields,
      });

      expect(database.createPrayerCardApplication).toHaveBeenCalledTimes(1);
    }
  );
});
