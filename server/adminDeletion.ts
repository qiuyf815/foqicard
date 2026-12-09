import { createHmac, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  adminDeleteApplicationsInputSchema,
  adminDeletionPreviewInputSchema,
  type AdminDeleteApplicationsInput,
} from "../shared/admin";
import {
  AdminDeletionConflictError,
  deleteAdminApplications,
  getAdminDeletionPreview,
} from "./db";

const DELETION_TOKEN_VERSION = 1 as const;
export const ADMIN_DELETION_TOKEN_TTL_MS = 2 * 60 * 1000;

export type AdminDeletionSession = {
  tokenHash: string;
  expiresAt: Date;
};

type DeletionTokenPayload = {
  version: typeof DELETION_TOKEN_VERSION;
  applicationNos: string[];
  fingerprints: string[];
  count: number;
  expiresAt: number;
};

const deletionFingerprintSchema = z.string().regex(/^[0-9a-f]{64}$/);
const deletionTokenPayloadSchema = z
  .object({
    version: z.literal(DELETION_TOKEN_VERSION),
    applicationNos: z.array(z.string().min(1).max(40)).min(1).max(100),
    fingerprints: z.array(deletionFingerprintSchema).min(1).max(100),
    count: z.number().int().min(1).max(100),
    expiresAt: z.number().int(),
  })
  .strict();

function conflict(): never {
  throw new TRPCError({
    code: "CONFLICT",
    message: "刪除確認已失效或目標已變更，請重新預覽。",
  });
}

function badDeletionInput(): never {
  throw new TRPCError({ code: "BAD_REQUEST", message: "刪除確認資料不正確。" });
}

function configuredDeletionSecret() {
  const secret = process.env.PRAYER_ADMIN_PASSWORD ?? "";
  if (secret.length < 12) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "刪除功能尚未完成安全設定。",
    });
  }
  return secret;
}

function encodePayload(payload: DeletionTokenPayload) {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function signPayload(encodedPayload: string, sessionTokenHash: string) {
  return createHmac("sha256", configuredDeletionSecret())
    .update(`${sessionTokenHash}\u0000${encodedPayload}`, "utf8")
    .digest("base64url");
}

function createDeletionToken(
  applicationNos: string[],
  fingerprints: string[],
  sessionTokenHash: string,
  expiresAt: Date
) {
  const payload: DeletionTokenPayload = {
    version: DELETION_TOKEN_VERSION,
    applicationNos: [...applicationNos],
    fingerprints: [...fingerprints],
    count: applicationNos.length,
    expiresAt: expiresAt.getTime(),
  };
  const encodedPayload = encodePayload(payload);
  return `v${DELETION_TOKEN_VERSION}.${encodedPayload}.${signPayload(encodedPayload, sessionTokenHash)}`;
}

function verifyDeletionToken(
  token: string,
  sessionTokenHash: string,
  now: Date
): DeletionTokenPayload | null {
  const pieces = token.split(".");
  if (pieces.length !== 3 || pieces[0] !== `v${DELETION_TOKEN_VERSION}`)
    return null;
  const encodedPayload = pieces[1];
  const suppliedMac = pieces[2];
  if (
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[A-Za-z0-9_-]+$/.test(suppliedMac)
  )
    return null;

  let decodedPayload: unknown;
  try {
    decodedPayload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
  } catch {
    return null;
  }

  const parsed = deletionTokenPayloadSchema.safeParse(decodedPayload);
  if (!parsed.success) return null;
  const payload = parsed.data as unknown as DeletionTokenPayload;
  if (
    payload.version !== DELETION_TOKEN_VERSION ||
    !Number.isInteger(payload.count) ||
    payload.count < 1 ||
    payload.count > 100 ||
    payload.applicationNos.length !== payload.count ||
    payload.fingerprints.length !== payload.count ||
    !Number.isInteger(payload.expiresAt) ||
    payload.expiresAt <= now.getTime()
  ) {
    return null;
  }

  const expectedMac = signPayload(encodedPayload, sessionTokenHash);
  const suppliedMacBuffer = Buffer.from(suppliedMac, "base64url");
  const expectedMacBuffer = Buffer.from(expectedMac, "base64url");
  if (
    suppliedMacBuffer.toString("base64url") !== suppliedMac ||
    suppliedMacBuffer.length !== expectedMacBuffer.length ||
    !timingSafeEqual(suppliedMacBuffer, expectedMacBuffer)
  ) {
    return null;
  }

  const targetValidation = adminDeletionPreviewInputSchema.safeParse({
    applicationNos: payload.applicationNos,
  });
  if (
    !targetValidation.success ||
    payload.count !== targetValidation.data.applicationNos.length
  )
    return null;
  return {
    ...payload,
    applicationNos: [...targetValidation.data.applicationNos],
    fingerprints: [...payload.fingerprints],
  };
}

function parsePreviewInput(applicationNos: readonly string[]) {
  const parsed = adminDeletionPreviewInputSchema.safeParse({
    applicationNos: [...applicationNos],
  });
  if (!parsed.success) badDeletionInput();
  return parsed.data.applicationNos;
}

export async function previewAdminDeletion(
  applicationNos: readonly string[],
  session: AdminDeletionSession
) {
  const exactApplicationNos = parsePreviewInput(applicationNos);
  let deletionRows;
  try {
    deletionRows = await getAdminDeletionPreview(exactApplicationNos);
  } catch (error) {
    if (error instanceof AdminDeletionConflictError) conflict();
    throw error;
  }

  const expiresAt = new Date(Date.now() + ADMIN_DELETION_TOKEN_TTL_MS);
  const rows = deletionRows.map(
    ({
      applicationNo,
      cardTitle,
      applicantName,
      recipientName,
      createdAt,
    }) => ({
      applicationNo,
      cardTitle,
      applicantName,
      recipientName,
      createdAt,
    })
  );
  return {
    rows,
    count: rows.length,
    token: createDeletionToken(
      exactApplicationNos,
      deletionRows.map(row => row.fingerprint),
      session.tokenHash,
      expiresAt
    ),
    expiresAt,
    confirmationText: `刪除 ${rows.length} 筆`,
  };
}

export async function deleteAdminApplicationsForSession(
  input: AdminDeleteApplicationsInput,
  session: AdminDeletionSession,
  now = new Date()
) {
  const parsed = adminDeleteApplicationsInputSchema.safeParse(input);
  if (!parsed.success) badDeletionInput();

  const payload = verifyDeletionToken(
    parsed.data.token,
    session.tokenHash,
    now
  );
  if (!payload) conflict();
  if (parsed.data.confirmationText !== `刪除 ${payload.count} 筆`)
    badDeletionInput();

  let result;
  try {
    result = await deleteAdminApplications(
      payload.applicationNos,
      payload.fingerprints
    );
  } catch (error) {
    if (error instanceof AdminDeletionConflictError) conflict();
    throw error;
  }
  if (
    result.deletedCount !== payload.count ||
    result.applicationNos.length !== payload.applicationNos.length ||
    result.applicationNos.some(
      (applicationNo, index) => applicationNo !== payload.applicationNos[index]
    )
  ) {
    conflict();
  }
  return {
    deletedCount: result.deletedCount,
    applicationNos: [...payload.applicationNos],
  };
}
