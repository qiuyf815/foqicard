import { z } from "zod";
import { prayerCardIds } from "./prayerCards";

export const adminApplicationStatuses = ["pending", "processing", "completed", "cancelled"] as const;

const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "日期格式不正確。");

const filterShape = {
  search: z.string().trim().max(120).optional(),
  cardId: z.enum(prayerCardIds).optional(),
  status: z.enum(adminApplicationStatuses).optional(),
  from: validDate.optional(),
  to: validDate.optional(),
};

function validateDateRange<T extends z.ZodType<{ from?: string; to?: string }>>(schema: T) {
  return schema.refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "起始日期不可晚於結束日期。",
    path: ["to"],
  });
}

export const adminApplicationFilterSchema = validateDateRange(z.object(filterShape));
export const adminApplicationListSchema = validateDateRange(
  z.object({
    ...filterShape,
    page: z.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.number().int().min(10).max(100).default(20),
  }),
);

const deletionApplicationNoSchema = z
  .string()
  .min(1, "申請編號不可為空白。")
  .max(40, "申請編號不可超過 40 個字元。")
  .refine((value) => value.trim().length > 0, "申請編號不可為空白。");

const deletionApplicationNosSchema = z
  .array(deletionApplicationNoSchema)
  .min(1, "至少需要一筆申請編號。")
  .max(100, "一次最多刪除 100 筆申請。")
  .superRefine((applicationNos, context) => {
    if (new Set(applicationNos).size !== applicationNos.length) {
      context.addIssue({ code: "custom", message: "申請編號不可重複。" });
    }
  });

export const adminDeletionPreviewInputSchema = z.object({
  applicationNos: deletionApplicationNosSchema,
});

export const adminDeleteApplicationsInputSchema = z.object({
  token: z.string().min(1).max(32768),
  confirmationText: z.string().max(64),
  acknowledged: z.literal(true),
});

export type AdminApplicationFilter = z.infer<typeof adminApplicationFilterSchema>;
export type AdminApplicationListInput = z.infer<typeof adminApplicationListSchema>;
export type AdminDeletionPreviewInput = z.infer<typeof adminDeletionPreviewInputSchema>;
export type AdminDeleteApplicationsInput = z.infer<typeof adminDeleteApplicationsInputSchema>;
