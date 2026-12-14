import { z } from "zod"

/**
 * Runtime checks for the worker-facing API responses (types.ts is the compile-time contract).
 * They check what the screens rely on: ids, statuses, the verdict, steps, evidence lists,
 * sources and complaint channels. Card details are checked loosely (`passthrough`) so a new
 * optional field on the server does not break the app; a missing or wrongly-typed field the
 * UI needs does, with a clear "unexpected data" message instead of a broken screen.
 */

const localized = z.object({ bn: z.string(), en: z.string() })
const isoDate = z.string().min(1)

export const sourceRefSchema = z
  .object({
    id: z.string(),
    name: localized,
    url: z.string().nullable(),
    sourceDate: isoDate,
    verified: z.boolean(),
    demo: z.boolean(),
    note: z.string().nullable().optional(),
  })
  .passthrough()

export const verdictStateSchema = z.enum(["verified", "could_not_verify", "high_risk"])
const stepId = z.enum(["read_image", "find_agency", "check_licence", "check_cost", "check_route", "check_wording"])
const outcome = z.enum(["ok", "warning", "missing"])

const signalSchema = z
  .object({ code: z.string(), severity: z.enum(["high", "note"]), title: localized, reason: localized, source: sourceRefSchema.optional() })
  .passthrough()
const missingSchema = z.object({ code: z.string(), title: localized, action: localized }).passthrough()
const noteSchema = z.object({ code: z.string(), title: localized, reason: localized }).passthrough()

const stepRecordSchema = z
  .object({
    step: stepId,
    outcome,
    signals: z.array(signalSchema),
    missing: z.array(missingSchema),
    notes: z.array(noteSchema),
    card: z.record(z.unknown()),
    sources: z.array(sourceRefSchema),
  })
  .passthrough()

const extractedFieldSchema = z
  .object({ value: z.unknown(), confidence: z.number(), method: z.string(), display: localized.nullable().optional() })
  .passthrough()

export const evidenceRecordSchema = z
  .object({
    checkId: z.string(),
    createdAt: isoDate,
    completedAt: isoDate,
    demoMode: z.boolean(),
    input: z
      .object({
        kind: z.enum(["image", "pdf", "text", "sample"]),
        text: z.string(),
        redactions: z.object({ phones: z.number(), ids: z.number(), passports: z.number() }),
      })
      .passthrough(),
    extracted: z.record(extractedFieldSchema),
    steps: z.array(stepRecordSchema),
    signals: z.array(signalSchema),
    missing: z.array(missingSchema),
    notes: z.array(noteSchema),
    sources: z.array(sourceRefSchema),
    verdict: z.object({ state: verdictStateSchema, rule: z.string() }).passthrough(),
  })
  .passthrough()

export const checkStatusSchema = z
  .object({
    id: z.string(),
    status: z.enum(["queued", "running", "done", "failed"]),
    steps: z.array(
      z.object({
        id: stepId,
        status: z.enum(["pending", "running", "done", "skipped"]),
        outcome: outcome.nullable(),
      })
    ),
    createdAt: isoDate,
    demo: z.boolean(),
    error: z.string().nullable(),
    evidence: evidenceRecordSchema.nullable().optional(),
  })
  .passthrough()
  // A finished check must carry its evidence: a verdict is never shown without its sources.
  .refine((s) => s.status !== "done" || !!s.evidence, { message: "finished check without evidence", path: ["evidence"] })

export const startCheckSchema = z.object({ checkId: z.string().min(1), deleteToken: z.string().min(1) })

export const complaintDraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
  channels: z.array(
    z
      .object({
        key: z.string(),
        kind: z.enum(["phone", "web", "office"]),
        value: z.string().nullable(),
        name: localized,
        source: sourceRefSchema,
      })
      .passthrough()
  ),
})

export const appealCreatedSchema = z.object({ referenceCode: z.string().min(1) })
export const appealStatusSchema = z
  .object({
    referenceCode: z.string(),
    status: z.enum(["open", "upheld", "overturned"]),
    createdAt: isoDate,
    decidedAt: isoDate.nullable(),
    decisionNote: z.string().nullable(),
  })
  .passthrough()

export const healthSchema = z
  .object({ status: z.enum(["ok", "degraded"]), db: z.boolean(), profile: z.string(), demoMode: z.boolean() })
  .passthrough()
