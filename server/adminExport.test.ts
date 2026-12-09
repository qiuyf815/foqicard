import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { prayerCards } from "../shared/prayerCards";
import { adminApplicationFilterSchema } from "../shared/admin";
import { getAdminApplicationsForExport, getAdminStatistics } from "./db";
import { createWorkbook } from "./adminExport";

vi.mock("./db", () => ({
  getAdminApplicationsForExport: vi.fn(),
  getAdminStatistics: vi.fn(),
}));
vi.mock("./adminAuth", () => ({ verifyAdminExportRequest: vi.fn() }));

describe("seven-card Excel summary", () => {
  beforeEach(() => {
    vi.mocked(getAdminApplicationsForExport).mockResolvedValue([]);
    vi.mocked(getAdminStatistics).mockResolvedValue({
      total: 0,
      cards: prayerCards.map((card) => ({ cardId: card.id, title: card.shortTitle, total: 0 })),
      statuses: (["pending", "processing", "completed", "cancelled"] as const).map((status) => ({ status, total: 0 })),
      monthly: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map((month) => ({ month, total: 0 })),
    });
  });

  it("includes repentance in seven-card statistics and styles headers at their actual positions", async () => {
    const output = await createWorkbook(adminApplicationFilterSchema.parse({}));
    expect(output.subarray(0, 2).toString()).toBe("PK");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(output as unknown as ExcelJS.Buffer);
    const summary = workbook.getWorksheet("統計摘要")!;
    const positions = new Map<string, number>();
    summary.eachRow((row) => positions.set(String(row.getCell(1).value), row.number));
    expect(positions.has("懺悔法門祈福卡")).toBe(true);
    expect(positions.has("六卡申請分布")).toBe(false);
    for (const label of ["各類祈福卡申請分布", "處理狀態分布", "近六個月申請趨勢"]) {
      const rowNumber = positions.get(label)!;
      expect(rowNumber).toBeGreaterThan(1);
      const cell = summary.getRow(rowNumber).getCell(1);
      expect(cell.font.bold).toBe(true);
      expect(cell.font.color?.argb).toBe("FFFFFFFF");
      expect(cell.fill).toMatchObject({ type: "pattern", pattern: "solid", fgColor: { argb: "FF842C24" } });
    }
    expect(positions.get("處理狀態分布")).toBe(positions.get("各類祈福卡申請分布")! + prayerCards.length + 2);
    expect(positions.get("近六個月申請趨勢")).toBe(positions.get("處理狀態分布")! + 4 + 2);
  });
});
