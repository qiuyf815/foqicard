import { z } from "zod";

export const MAX_CARD_PNG_BYTES = 5 * 1024 * 1024;
export const CARD_LIST_PAGE_SIZE = 12;
export const CARD_COLLECTION_CONSENT_VERSION = "line-card-collection-v1";

export const collectionCardDataSchema = z.object({
  applicationNo: z.string().trim().min(1).max(40),
  applicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  applicationLunarDate: z.string().max(80),
  applicationLunarMonth: z.string().max(20),
  cardId: z.enum([
    "birthday",
    "exam",
    "career",
    "health",
    "deceased",
    "karmic-relief",
    "repentance",
  ]),
  cardTitle: z.string().min(1).max(180),
  recipientName: z.string().trim().min(1).max(120),
  birthdayTemplateId: z.string().max(50).optional(),
  deceasedTemplateId: z.string().max(50).optional(),
  repentanceTemplateId: z.string().max(50).optional(),
});
export type CollectionCardData = z.infer<typeof collectionCardDataSchema>;

export const cardUploadSchema = z.object({
  cardData: collectionCardDataSchema,
  pngBase64: z
    .string()
    .min(12)
    .max(Math.ceil(MAX_CARD_PNG_BYTES / 3) * 4),
  consent: z.literal(true),
});
export type CardUploadInput = z.infer<typeof cardUploadSchema>;
export const cardListSchema = z
  .object({ page: z.number().int().min(1).max(10000).default(1) })
  .default({ page: 1 });
export const cardRemoveSchema = z.object({
  id: z.string().uuid(),
  confirm: z.literal(true),
});
export const cardShareSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("collection"),
    id: z.string().uuid(),
    consent: z.literal(true),
  }),
  cardUploadSchema.extend({ source: z.literal("upload") }),
]);
export type CardShareInput = z.infer<typeof cardShareSchema>;

export type CollectedCardItem = {
  id: string;
  cardData: CollectionCardData;
  createdAt: string;
  expiresAt: string;
  previewUrl: string;
};
export type CollectedCardList = {
  items: CollectedCardItem[];
  total: number;
  page: number;
  pageSize: number;
};
export type CardCollectResult = {
  id: string;
  alreadyCollected: boolean;
  expiresAt: string;
};
export type CardShareTicket = {
  shareId: string;
  originalUrl: string;
  previewUrl: string;
  expiresAt: string;
};

export const CARD_SHARE_CONSENT_VERSION = "line-card-share-v1";
