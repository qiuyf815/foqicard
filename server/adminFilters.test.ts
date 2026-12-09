import { describe, expect, it } from "vitest";
import { adminApplicationFilterSchema, adminApplicationListSchema } from "../shared/admin";
import { prayerCards } from "../shared/prayerCards";
import { getTaipeiMonthKey } from "./db";

describe("admin application filters", () => {
  it("accepts valid card, status, keyword, and Taipei date-range filters", () => {
    const result = adminApplicationFilterSchema.safeParse({
      search: "  王小明  ",
      cardId: prayerCards[0].id,
      status: "pending",
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.search).toBe("王小明");
  });

  it("rejects impossible dates and a reversed date range", () => {
    expect(adminApplicationFilterSchema.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(adminApplicationFilterSchema.safeParse({ from: "2026-11-30", to: "2026-11-01" }).success).toBe(false);
  });

  it("rejects unknown card and status values", () => {
    expect(adminApplicationFilterSchema.safeParse({ cardId: "unknown-card" }).success).toBe(false);
    expect(adminApplicationFilterSchema.safeParse({ status: "approved" }).success).toBe(false);
  });

  it("defaults authenticated list pagination to 20 rows on page one", () => {
    const result = adminApplicationListSchema.parse({});
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(20);
  });

  it("buckets monthly statistics by Asia/Taipei instead of the UTC month", () => {
    expect(getTaipeiMonthKey(new Date("2026-10-31T16:30:00.000Z"))).toBe("2026-11");
    expect(getTaipeiMonthKey(new Date("2026-11-30T16:30:00.000Z"))).toBe("2026-12");
  });
});
