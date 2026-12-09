import type { Express } from "express";
import ExcelJS from "exceljs";
import { adminApplicationFilterSchema } from "../shared/admin";
import { getAdminApplicationsForExport, getAdminStatistics } from "./db";
import { verifyAdminExportRequest } from "./adminAuth";

const statusLabels: Record<string, string> = {
  pending: "待處理",
  processing: "處理中",
  completed: "已完成",
  cancelled: "已取消",
};

function formatTaipeiDateTime(value: Date | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("zh-TW-u-ca-gregory", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
}

export async function createWorkbook(filters: ReturnType<typeof adminApplicationFilterSchema.parse>) {
  const [applications, statistics] = await Promise.all([
    getAdminApplicationsForExport(filters),
    getAdminStatistics(filters),
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "佛光普照祈福卡系統";
  workbook.created = new Date();
  workbook.subject = "祈福卡申請清單與統計摘要";
  workbook.properties.date1904 = false;

  const sheet = workbook.addWorksheet("申請清單", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = [
    { header: "申請編號", key: "applicationNo", width: 27 },
    { header: "送件時間（台灣）", key: "createdAt", width: 21 },
    { header: "卡片類型", key: "cardTitle", width: 30 },
    { header: "申請人稱呼", key: "applicantName", width: 20 },
    { header: "申請關係", key: "recipientType", width: 13 },
    { header: "祈福對象稱呼", key: "recipientName", width: 22 },
    { header: "考試名稱", key: "examName", width: 20 },
    { header: "申請備註", key: "note", width: 34 },
    { header: "功課內容", key: "practiceText", width: 58 },
    { header: "功課天數", key: "practiceDays", width: 12 },
    { header: "每日遍數", key: "dailyRecitations", width: 12 },
    { header: "迴向方式", key: "dedicationMode", width: 18 },
    { header: "迴向內容", key: "dedicationText", width: 58 },
    { header: "申請日農曆", key: "applicationLunarDate", width: 20 },
    { header: "處理狀態", key: "status", width: 14 },
  ];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
  sheet.getRow(1).height = 27;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF842C24" } };
  sheet.getRow(1).alignment = { vertical: "middle", wrapText: true };

  for (const item of applications) {
    sheet.addRow({
      applicationNo: item.applicationNo,
      createdAt: formatTaipeiDateTime(item.createdAt),
      cardTitle: item.cardTitle,
      applicantName: item.applicantName,
      recipientType: item.recipientType === "self" ? "本人" : "代親友",
      recipientName: item.recipientName,
      examName: item.examName ?? "",
      note: item.note ?? "",
      practiceText: item.practiceText,
      practiceDays: item.practiceDays ?? "",
      dailyRecitations: item.dailyRecitations ?? "",
      dedicationMode: item.dedicationMode === "self" ? "自行迴向" : item.dedicationMode === "officiant" ? "交由當家師父迴向" : "",
      dedicationText: item.dedicationText,
      applicationLunarDate: item.applicationLunarDate ?? "",
      status: statusLabels[item.status] ?? item.status,
    });
  }
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.alignment = { vertical: "top", wrapText: true };
    if (rowNumber % 2 === 0) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBF3" } };
    }
  });

  const summary = workbook.addWorksheet("統計摘要");
  summary.columns = [
    { header: "統計項目", key: "label", width: 34 },
    { header: "件數／資料", key: "value", width: 28 },
  ];
  summary.addRows([
    ["報表產生時間（台灣）", formatTaipeiDateTime(new Date())],
    ["資料篩選／統計範圍", [filters.search ? `關鍵字：${filters.search}` : "", filters.cardId ? `卡別：${filters.cardId}` : "", filters.status ? `狀態：${statusLabels[filters.status]}` : "", filters.from ? `起始：${filters.from}` : "", filters.to ? `結束：${filters.to}` : ""].filter(Boolean).join("；") || "全部申請；統計與明細範圍相同"],
    ["本報表申請件數", applications.length],
    [],
    ["各類祈福卡申請分布", "件數"],
    ...statistics.cards.map((card) => [card.title, card.total]),
    [],
    ["處理狀態分布", "件數"],
    ...statistics.statuses.map((status) => [statusLabels[status.status], status.total]),
    [],
    ["近六個月申請趨勢", "件數"],
    ...statistics.monthly.map((month) => [month.month, month.total]),
  ]);
  const summaryHeadings = new Set(["各類祈福卡申請分布", "處理狀態分布", "近六個月申請趨勢"]);
  summary.eachRow((row, rowNumber) => {
    if (rowNumber !== 1 && !summaryHeadings.has(String(row.getCell(1).value))) return;
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF842C24" } };
    row.alignment = { vertical: "middle" };
  });
  summary.views = [{ state: "frozen", ySplit: 1 }];

  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}

export function registerAdminExportRoute(app: Express) {
  app.post("/api/admin/export.xlsx", async (req, res) => {
    try {
      const session = await verifyAdminExportRequest(req);
      if (!session) return res.status(401).json({ error: "請先登入管理後台。" });

      const parsed = adminApplicationFilterSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: "報表篩選條件格式不正確。" });

      const workbook = await createWorkbook(parsed.data);
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      res
        .status(200)
        .set({
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="prayer-card-report-${today}.xlsx"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        })
        .send(workbook);
    } catch (error) {
      console.error("[Admin] Excel export failed:", error instanceof Error ? error.name : "unknown error");
      if (!res.headersSent) res.status(500).json({ error: "目前無法產生報表，請稍後再試。" });
    }
  });
}
