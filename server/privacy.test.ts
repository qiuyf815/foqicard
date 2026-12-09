import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({ createPrayerCardApplication: vi.fn() }));
vi.mock("./db", () => database);

import { prayerPrivacy, PRAYER_PRIVACY_VERSION } from "../shared/privacy";
import type { TrpcContext } from "./_core/context";
import { applicationsRouter } from "./routers/applications";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-01T12:00:00+08:00"));
  vi.stubEnv("NODE_ENV", "production");
  database.createPrayerCardApplication.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("confirmed prayer-card privacy notice", () => {
  it("uses the supplied controller, three calendar months, admin-only scope and LINE contact", () => {
    expect(prayerPrivacy.controller).toBe("佛光普照祈福加持區 客服專區");
    expect(prayerPrivacy.retention).toBe("自申請日起保存 3 個月，期滿由管理員刪除。");
    expect(prayerPrivacy.authorizedUsers).toBe("僅管理員可因辦理祈福卡申請使用資料。");
    expect(prayerPrivacy.contactUrl).toBe("https://lin.ee/XAO4BCh");
    expect(PRAYER_PRIVACY_VERSION).toBe("prayer-card-privacy-v3");
  });

  it("records the new consent version on new submissions without requesting unrelated personal data", async () => {
    const caller = applicationsRouter.createCaller({ req: {}, res: {}, user: null } as TrpcContext);
    const result = await caller.submit({ cardId: "repentance", applicantName: "測試申請人", recipientType: "self", recipientName: "測試祈福對象", practiceCompleted: true, consent: true });
    expect(result.isSimulation).toBe(false);
    expect(database.createPrayerCardApplication).toHaveBeenCalledTimes(1);
    expect(database.createPrayerCardApplication.mock.calls[0][0]).toMatchObject({ consentVersion: PRAYER_PRIVACY_VERSION, applicantContact: null, lunarBirthday: null });
  });
});
