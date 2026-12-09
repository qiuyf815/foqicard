import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  cardListSchema,
  cardRemoveSchema,
  cardShareSchema,
  cardUploadSchema,
} from "../../shared/userCards";
import { PRAYER_SITE_ORIGIN } from "../../shared/line";
import { requireLineOwner } from "../lineIdentity";
import {
  CardContentConflictError,
  CardInputError,
  CardNotFoundError,
  collectUserCard,
  createCollectionShare,
  createTemporaryShare,
  listCollectedCards,
  normalizeCollectionCardData,
  removeCollectedCard,
  revokeShare,
} from "../userCardsDb";
import {
  decodePngBase64,
  InvalidCardImageError,
  validateAndBuildCardImage,
} from "../userCardImages";
import { publicProcedure, router } from "../_core/trpc";

const lineOwnerProcedure = publicProcedure.use(async ({ ctx, next }) => {
  ctx.res.setHeader("Cache-Control", "private, no-store");
  ctx.res.setHeader("Referrer-Policy", "no-referrer");
  ctx.res.setHeader("Vary", "x-prayer-line-token");
  try {
    const lineOwnerKey = await requireLineOwner(ctx.req);
    return next({ ctx: { ...ctx, lineOwnerKey } });
  } catch {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });
  }
});

function invalidCardInput(): never {
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "Invalid card data or image.",
  });
}

function mapCardError(error: unknown): never {
  if (error instanceof CardNotFoundError) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Card or share not found.",
    });
  }
  if (error instanceof CardContentConflictError) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "This application has already been collected with different content.",
    });
  }
  if (error instanceof CardInputError || error instanceof InvalidCardImageError)
    invalidCardInput();
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Unable to complete the card operation.",
  });
}

function shareTicket(ticket: {
  shareId: string;
  token: string;
  expiresAt: Date;
}) {
  const token = encodeURIComponent(ticket.token);
  return {
    shareId: ticket.shareId,
    originalUrl: `${PRAYER_SITE_ORIGIN}/api/card-shares/${token}/original.png`,
    previewUrl: `${PRAYER_SITE_ORIGIN}/api/card-shares/${token}/preview.jpg`,
    expiresAt: ticket.expiresAt.toISOString(),
  } as const;
}

export const myCardsRouter = router({
  list: lineOwnerProcedure
    .input(cardListSchema)
    .query(async ({ ctx, input }) => {
      try {
        return await listCollectedCards(ctx.lineOwnerKey, input.page);
      } catch (error) {
        mapCardError(error);
      }
    }),

  collect: lineOwnerProcedure
    .input(cardUploadSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        // Normalize metadata before decoding a potentially large request body;
        // collectUserCard repeats this check at the persistence boundary.
        normalizeCollectionCardData(input.cardData);
        const image = await validateAndBuildCardImage(
          decodePngBase64(input.pngBase64)
        );
        return await collectUserCard(ctx.lineOwnerKey, input.cardData, image);
      } catch (error) {
        mapCardError(error);
      }
    }),

  remove: lineOwnerProcedure
    .input(cardRemoveSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await removeCollectedCard(ctx.lineOwnerKey, input.id);
        return { removed: true as const };
      } catch (error) {
        mapCardError(error);
      }
    }),

  createShare: lineOwnerProcedure
    .input(cardShareSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        if (input.source === "collection") {
          return shareTicket(
            await createCollectionShare(ctx.lineOwnerKey, input.id)
          );
        }
        const image = await validateAndBuildCardImage(
          decodePngBase64(input.pngBase64)
        );
        return shareTicket(
          await createTemporaryShare(ctx.lineOwnerKey, input.cardData, image)
        );
      } catch (error) {
        mapCardError(error);
      }
    }),

  revokeShare: lineOwnerProcedure
    .input(z.object({ shareId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        await revokeShare(ctx.lineOwnerKey, input.shareId);
        return { revoked: true as const };
      } catch (error) {
        mapCardError(error);
      }
    }),
});
