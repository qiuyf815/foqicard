import { describe, expect, it } from "vitest";
import { getTaipeiPrayerDates } from "./prayerDates";

describe("getTaipeiPrayerDates", () => {
  it("uses the Taipei calendar date and converts it to a Chinese lunar date and month", () => {
    const result = getTaipeiPrayerDates(new Date("2026-11-14T04:00:00.000Z"));
    expect(result).toEqual({
      applicationDate: "2026-11-14",
      applicationLunarDate: "農曆十月初六",
      applicationLunarMonth: "十",
    });
  });

  it("assigns submissions after Taipei midnight to the new calendar date", () => {
    const result = getTaipeiPrayerDates(new Date("2026-11-13T16:00:00.000Z"));
    expect(result.applicationDate).toBe("2026-11-14");
    expect(result.applicationLunarDate).toBe("農曆十月初六");
    expect(result.applicationLunarMonth).toBe("十");
  });
});
