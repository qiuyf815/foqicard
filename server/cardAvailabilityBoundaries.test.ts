import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  createPrayerCardApplication: vi.fn(),
}));

vi.mock("./db", () => database);

import { getCardAvailability } from "../shared/cardAvailability";
import type { TrpcContext } from "./_core/context";
import { applicationsRouter } from "./routers/applications";

type Month = {
  year: number;
  month: number;
};

const MONTHS_UNDER_TEST: readonly Month[] = [
  ...Array.from({ length: 12 }, (_, index) => ({
    year: 2026,
    month: index + 1,
  })),
  { year: 2028, month: 2 },
];

const NORMAL_CARD_IDS = [
  "birthday",
  "exam",
  "career",
  "health",
  "deceased",
  "karmic-relief",
] as const;

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function formatDate({ year, month, day }: Month & { day: number }) {
  return `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;
}

function daysInMonth({ year, month }: Month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function previousMonth({ year, month }: Month): Month {
  return month === 1
    ? { year: year - 1, month: 12 }
    : { year, month: month - 1 };
}

function nextMonth({ year, month }: Month): Month {
  return month === 12
    ? { year: year + 1, month: 1 }
    : { year, month: month + 1 };
}

function taipeiDate(
  { year, month, day }: Month & { day: number },
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0
) {
  return new Date(
    `${formatDate({ year, month, day })}T${pad(hour)}:${pad(minute)}:${pad(second)}.${String(
      millisecond
    ).padStart(3, "0")}+08:00`
  );
}

function utcDate(
  { year, month, day }: Month & { day: number },
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0
) {
  return new Date(
    `${formatDate({ year, month, day })}T${pad(hour)}:${pad(minute)}:${pad(second)}.${String(
      millisecond
    ).padStart(3, "0")}Z`
  );
}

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

function setApiClock(
  nodeEnv: "production" | "development",
  now: Date
) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  // Keep this genuinely unset: development must not activate the hard-coded
  // 2026-12-01 simulation clock.
  delete process.env.PRAYER_CARD_TEST_DATE;
  vi.setSystemTime(now);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.unstubAllEnvs();
  database.createPrayerCardApplication.mockReset();
  database.createPrayerCardApplication.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("getCardAvailability monthly boundaries", () => {
  it("covers every 2026 month and leap-year February 2028 with one boundary loop", () => {
    for (const current of MONTHS_UNDER_TEST) {
      const previous = previousMonth(current);
      const following = nextMonth(current);
      const previousEndDay = daysInMonth(previous);
      const currentEndDay = daysInMonth(current);
      const currentDate = formatDate({ ...current, day: 1 });
      const nextOpenDate = formatDate({ ...following, day: 1 });

      const checks = [
        {
          label: "上月末 23:59:59.999",
          date: taipeiDate(
            { ...previous, day: previousEndDay },
            23,
            59,
            59,
            999
          ),
          expectedCurrentDate: formatDate({ ...previous, day: previousEndDay }),
          expectedOpen: false,
          expectedNextOpenDate: currentDate,
        },
        {
          label: "本月 1 日 00:00",
          date: taipeiDate({ ...current, day: 1 }),
          expectedCurrentDate: currentDate,
          expectedOpen: true,
          expectedNextOpenDate: null,
        },
        {
          label: "本月 10 日 23:59:59.999",
          date: taipeiDate({ ...current, day: 10 }, 23, 59, 59, 999),
          expectedCurrentDate: formatDate({ ...current, day: 10 }),
          expectedOpen: true,
          expectedNextOpenDate: null,
        },
        {
          label: "本月 11 日 00:00",
          date: taipeiDate({ ...current, day: 11 }),
          expectedCurrentDate: formatDate({ ...current, day: 11 }),
          expectedOpen: false,
          expectedNextOpenDate: nextOpenDate,
        },
        {
          label: "本月月底 23:59:59.999",
          date: taipeiDate(
            { ...current, day: currentEndDay },
            23,
            59,
            59,
            999
          ),
          expectedCurrentDate: formatDate({ ...current, day: currentEndDay }),
          expectedOpen: false,
          expectedNextOpenDate: nextOpenDate,
        },
      ] as const;

      for (const check of checks) {
        const availability = getCardAvailability("repentance", check.date);

        expect(
          availability,
          `${currentDate} ${check.label}`
        ).toMatchObject({
          isOpen: check.expectedOpen,
          currentDate: check.expectedCurrentDate,
          nextOpenDate: check.expectedNextOpenDate,
          periodText: "國曆每月 1～10 日（台灣時間）",
          timeZone: "Asia/Taipei",
        });
      }

      // These are the same boundaries expressed as UTC instants. They ensure
      // the Taipei calendar day, rather than the host/UTC calendar day, wins.
      expect(
        getCardAvailability(
          "repentance",
          utcDate({ ...previous, day: previousEndDay }, 16)
        ),
        `${currentDate} UTC+8 first-day boundary`
      ).toMatchObject({
        isOpen: true,
        currentDate,
        nextOpenDate: null,
      });
      expect(
        getCardAvailability(
          "repentance",
          utcDate({ ...current, day: 10 }, 15, 59, 59, 999)
        ),
        `${currentDate} UTC+8 tenth-day final millisecond`
      ).toMatchObject({
        isOpen: true,
        currentDate: formatDate({ ...current, day: 10 }),
        nextOpenDate: null,
      });
      expect(
        getCardAvailability(
          "repentance",
          utcDate({ ...current, day: 10 }, 16)
        ),
        `${currentDate} UTC+8 eleventh-day boundary`
      ).toMatchObject({
        isOpen: false,
        currentDate: formatDate({ ...current, day: 11 }),
        nextOpenDate,
      });
    }
  });

  it("uses Asia/Taipei regardless of the host TZ setting", () => {
    const taipeiEleventhMidnight = utcDate(
      { year: 2026, month: 11, day: 10 },
      16
    );

    for (const hostTimeZone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
      vi.stubEnv("TZ", hostTimeZone);
      expect(
        getCardAvailability("repentance", taipeiEleventhMidnight),
        `host TZ ${hostTimeZone}`
      ).toMatchObject({
        isOpen: false,
        currentDate: "2026-11-11",
        nextOpenDate: "2026-12-01",
        timeZone: "Asia/Taipei",
      });
    }
  });

  it("keeps all six normal cards open across every tested boundary", () => {
    for (const current of MONTHS_UNDER_TEST) {
      const previous = previousMonth(current);
      const previousEndDay = daysInMonth(previous);
      const currentEndDay = daysInMonth(current);
      const dates = [
        taipeiDate({ ...previous, day: previousEndDay }, 23, 59, 59, 999),
        taipeiDate({ ...current, day: 1 }),
        taipeiDate({ ...current, day: 10 }, 23, 59, 59, 999),
        taipeiDate({ ...current, day: 11 }),
        taipeiDate({ ...current, day: currentEndDay }, 23, 59, 59, 999),
      ];

      for (const cardId of NORMAL_CARD_IDS) {
        for (const date of dates) {
          expect(
            getCardAvailability(cardId, date),
            `${cardId} at ${date.toISOString()}`
          ).toMatchObject({
            isOpen: true,
            periodText: "全年開放申請",
            nextOpenDate: null,
            timeZone: "Asia/Taipei",
          });
        }
      }
    }
  });
});

describe("applications.submit for monthly cards without simulation", () => {
  it.each(["production", "development"] as const)(
    "rejects every tested out-of-window date before touching the database in %s",
    async nodeEnv => {
      const caller = createCaller();

      for (const current of MONTHS_UNDER_TEST) {
        const previous = previousMonth(current);
        const previousEndDay = daysInMonth(previous);
        const outsideWindowDates = [
          {
            date: taipeiDate(
              { ...previous, day: previousEndDay },
              23,
              59,
              59,
              999
            ),
            nextOpenDate: formatDate({ ...current, day: 1 }),
          },
          {
            date: taipeiDate({ ...current, day: 11 }),
            nextOpenDate: formatDate({ ...nextMonth(current), day: 1 }),
          },
        ];

        for (const outsideWindow of outsideWindowDates) {
          setApiClock(nodeEnv, outsideWindow.date);
          await expect(
            caller.submit(repentanceInput({ practiceCompleted: true }))
          ).rejects.toMatchObject({
            code: "BAD_REQUEST",
            message: expect.stringContaining(
              `下一次開放日期為 ${outsideWindow.nextOpenDate}`
            ),
          });
        }
      }

      expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
    }
  );

  it.each(["production", "development"] as const)(
    "accepts the tenth-day final millisecond and uses the real date in %s",
    async nodeEnv => {
      const now = taipeiDate({ year: 2028, month: 2, day: 10 }, 23, 59, 59, 999);
      setApiClock(nodeEnv, now);
      const caller = createCaller();

      await expect(caller.availability({ cardId: "repentance" })).resolves.toMatchObject({
        isOpen: true,
        currentDate: "2028-02-10",
        isSimulation: false,
      });

      const result = await caller.submit(
        repentanceInput({ practiceCompleted: true })
      );
      const saved = database.createPrayerCardApplication.mock.calls[0]?.[0];

      expect(result).toMatchObject({
        isSimulation: false,
        applicationDate: "2028-02-10",
      });
      expect(result.applicationDate).not.toBe("2026-12-01");
      expect(result.applicationNo).toMatch(/^FC-20280210-/);
      expect(saved).toMatchObject({
        cardId: "repentance",
        createdAt: now,
        consentAcceptedAt: now,
      });
      expect(database.createPrayerCardApplication).toHaveBeenCalledTimes(1);
    }
  );

  it.each(["production", "development"] as const)(
    "rejects an already-open form after midnight on day eleven in %s",
    async nodeEnv => {
      const caller = createCaller();
      setApiClock(
        nodeEnv,
        taipeiDate({ year: 2026, month: 11, day: 10 }, 23, 59, 59, 999)
      );
      await expect(caller.availability({ cardId: "repentance" })).resolves.toMatchObject({
        isOpen: true,
        currentDate: "2026-11-10",
      });

      vi.setSystemTime(taipeiDate({ year: 2026, month: 11, day: 11 }));
      await expect(
        caller.submit(repentanceInput({ practiceCompleted: true }))
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: expect.stringContaining("下一次開放日期為 2026-12-01"),
      });
      expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
    }
  );

  it.each(["production", "development"] as const)(
    "does not accept a client-supplied application date in %s",
    async nodeEnv => {
      setApiClock(
        nodeEnv,
        taipeiDate({ year: 2028, month: 2, day: 10 }, 12)
      );

      await expect(
        createCaller().submit(
          repentanceInput({
            practiceCompleted: true,
            applicationDate: "2026-12-01",
          })
        )
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(database.createPrayerCardApplication).not.toHaveBeenCalled();
    }
  );
});
