import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  adminApplicationListSchema,
  adminDeleteApplicationsInputSchema,
  adminDeletionPreviewInputSchema,
} from "../../shared/admin";
import { getAdminStatistics, listAdminApplications } from "../db";
import { createAdminLoginSession, revokeAdminLoginSession } from "../adminAuth";
import { deleteAdminApplicationsForSession, previewAdminDeletion } from "../adminDeletion";
import { managerProcedure, publicProcedure, router } from "../_core/trpc";

const loginInput = z.object({
  loginId: z.string().trim().min(1).max(160),
  password: z.string().min(12, "管理員密碼至少需要 12 個字元。").max(160),
});

export const adminRouter = router({
  login: publicProcedure.input(loginInput).mutation(async ({ ctx, input }) => {
    try {
      return await createAdminLoginSession(ctx.req, ctx.res, input.loginId, input.password);
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      console.error("[Admin] Login failed:", error instanceof Error ? error.name : "unknown error");
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "目前無法登入，請稍後再試。" });
    }
  }),
  logout: publicProcedure.mutation(async ({ ctx }) => revokeAdminLoginSession(ctx.req, ctx.res)),
  me: managerProcedure.query(() => ({ authenticated: true as const })),
  applications: managerProcedure
    .input(adminApplicationListSchema)
    .query(({ input }) => listAdminApplications(input)),
  statistics: managerProcedure.query(() => getAdminStatistics()),
  previewDeletion: managerProcedure
    .input(adminDeletionPreviewInputSchema)
    .mutation(({ ctx, input }) => previewAdminDeletion(input.applicationNos, ctx.adminSession)),
  deleteApplications: managerProcedure
    .input(adminDeleteApplicationsInputSchema)
    .mutation(({ ctx, input }) => deleteAdminApplicationsForSession(input, ctx.adminSession)),
});
