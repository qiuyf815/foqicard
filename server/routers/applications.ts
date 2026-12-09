import { randomUUID } from "node:crypto";
import { nanoid } from "nanoid";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getCardAvailability } from "../../shared/cardAvailability";
import { getPrayerCard, prayerCardIds } from "../../shared/prayerCards";
import { PRAYER_PRIVACY_VERSION } from "../../shared/privacy";
import { createPrayerCardApplication } from "../db";
import { getTaipeiPrayerDates } from "../prayerDates";
import { getPrayerRequestClock } from "../prayerTestClock";
import { publicProcedure, router } from "../_core/trpc";

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .transform(value => (value ? value : null));

export const availabilityInput = z.object({
  cardId: z.enum(prayerCardIds),
});

export const submitApplicationInput = z
  .object({
    cardId: z.enum(prayerCardIds),
    applicantName: z.string().trim().min(1).max(100),
    recipientType: z.enum(["self", "other"]),
    recipientName: z.string().trim().min(1).max(120),
    examName: optionalText(160),
    note: optionalText(2000),
    practiceOptionIds: z
      .array(z.string().trim().min(1).max(60))
      .max(7)
      .default([]),
    practiceCompleted: z.boolean().optional(),
    practiceDays: z.number().int().min(1).max(9999).optional().nullable(),
    dailyRecitations: z.number().int().min(1).max(9999).optional().nullable(),
    dedicationMode: z.enum(["self", "officiant"]).optional().nullable(),
    consent: z.literal(true),
  })
  .strict();

const REPENTANCE_PRACTICE_TEXT =
  "申請前已完成：每日都有做懺悔法門，持續 1 個月";
const REPENTANCE_PRACTICE_OPTION_ID = "repentance-month-completed";

export const applicationsRouter = router({
  availability: publicProcedure.input(availabilityInput).query(({ input }) => {
    const clock = getPrayerRequestClock(input.cardId);
    return {
      ...getCardAvailability(input.cardId, clock.now),
      isSimulation: clock.isSimulation,
    };
  }),

  submit: publicProcedure
    .input(submitApplicationInput)
    .mutation(async ({ input }) => {
      const card = getPrayerCard(input.cardId);
      if (!card) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "找不到所選祈福卡，請返回重新選擇。",
        });
      }

      const { now, isSimulation } = getPrayerRequestClock(card.id);
      if (card.type === "completed-month") {
        const availability = getCardAvailability(card.id, now);
        if (!availability.isOpen) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `懺悔法門祈福卡僅於${availability.periodText}開放申請；目前未開放，下一次開放日期為 ${availability.nextOpenDate}。`,
          });
        }
      }

      const recipientType =
        card.id === "deceased" ? "other" : input.recipientType;
      const selectedIds = input.practiceOptionIds;
      const selectedIdSet = new Set(selectedIds);
      if (selectedIdSet.size !== selectedIds.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "功課選項不可重複，請重新選擇。",
        });
      }

      let practiceText: string;
      let selectedPracticeTexts: string[] = [];
      let dailyRecitations: number | null = null;
      let practiceDays: number | null = null;
      let dedicationMode: "self" | "officiant" | null = null;
      let practiceOptionId: string | null = null;
      let practiceOptionIds: string[] | null = null;

      if (card.type === "completed-month") {
        if (input.practiceCompleted !== true) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "請確認申請前已每日做懺悔法門，持續 1 個月。",
          });
        }
        if (
          selectedIds.length > 0 ||
          (input.practiceDays !== undefined && input.practiceDays !== null) ||
          (input.dailyRecitations !== undefined &&
            input.dailyRecitations !== null) ||
          (input.dedicationMode !== undefined && input.dedicationMode !== null)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "懺悔法門祈福卡不接受功課天數、每日遍數、功課選項或迴向方式欄位。",
          });
        }
        practiceText = REPENTANCE_PRACTICE_TEXT;
        selectedPracticeTexts = [practiceText];
        practiceOptionId = REPENTANCE_PRACTICE_OPTION_ID;
        practiceOptionIds = [REPENTANCE_PRACTICE_OPTION_ID];
      } else if (card.type === "merit-choice") {
        if (selectedIds.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "請至少選擇一項功課。",
          });
        }
        const selectedOptions = selectedIds.map(id =>
          card.meritOptions.find(option => option.id === id)
        );
        if (selectedOptions.some(option => !option)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "所選功課不適用於此卡，請重新選擇。",
          });
        }
        const validOptions = selectedOptions.filter(
          (option): option is NonNullable<typeof option> => Boolean(option)
        );
        selectedPracticeTexts = validOptions.map(option => option.text);
        practiceText = selectedPracticeTexts.join("、");
        practiceOptionIds = validOptions.map(option => option.id);
        practiceOptionId = practiceOptionIds[0] ?? null;
      } else {
        if (selectedIds.length > 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "此卡請依每日功課欄位填寫，不接受其他功課選項。",
          });
        }
        if (!input.practiceDays || !input.dedicationMode) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "請填寫功課天數並選擇迴向方式。",
          });
        }
        practiceDays = input.practiceDays;
        dailyRecitations = recipientType === "self" ? 1000 : 108;
        dedicationMode = input.dedicationMode;
        practiceText = `滅定業真言 ${dailyRecitations} 遍／天，共 ${practiceDays} 天`;
        selectedPracticeTexts = [practiceText];
      }

      const { applicationDate, applicationLunarDate, applicationLunarMonth } =
        getTaipeiPrayerDates(now);
      const applicationNo = `${isSimulation ? "TEST-FC" : "FC"}-${applicationDate.replaceAll("-", "")}-${nanoid(8).toUpperCase()}`;
      const dedicationText =
        card.id === "karmic-relief"
          ? dedicationMode === "officiant"
            ? "交由當家師父迴向；祈求全球疫情、台灣地震、災難減輕化小化無。"
            : "自行迴向；祈求全球疫情、台灣地震、災難減輕化小化無。"
          : card.dedication;

      try {
        if (!isSimulation) {
          await createPrayerCardApplication({
            id: randomUUID(),
            applicationNo,
            cardId: card.id,
            cardTitle: card.title,
            prayerContent: card.description,
            applicantName: input.applicantName,
            applicantContact: null,
            recipientType,
            recipientName: input.recipientName,
            lunarBirthday: null,
            examName: card.id === "exam" ? input.examName : null,
            note: card.id === "deceased" ? input.note : null,
            practiceOptionId,
            practiceOptionIds,
            practiceText,
            practiceDays,
            dailyRecitations,
            dedicationMode,
            dedicationText,
            status: "pending",
            consentVersion: PRAYER_PRIVACY_VERSION,
            consentAcceptedAt: now,
            createdAt: now,
            applicationLunarDate,
          });
        }
      } catch (error) {
        console.error(
          "[Applications] Failed to save application:",
          error instanceof Error ? error.name : "unknown database error"
        );
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "目前無法保存申請資料，尚未受理。請保留表單內容後稍後再試。",
        });
      }

      return {
        isSimulation,
        applicationNo,
        applicationDate,
        applicationLunarDate,
        applicationLunarMonth,
        cardId: card.id,
        cardTitle: card.title,
        prayerContent: card.description,
        recipientName: input.recipientName,
        practiceTexts: selectedPracticeTexts,
        dedicationText,
        status: "pending" as const,
      };
    }),
});
