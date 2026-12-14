/**
 * Shared contract between this frontend and the FastAPI backend (api/).
 * The backend answers in camelCase; docs/API.md lists every endpoint.
 */

export type ISODate = string
export type CountryCode = string
export type Localized = { bn: string; en: string }

/** Exactly three verdict states. There is no fourth. */
export type VerdictState = "verified" | "could_not_verify" | "high_risk"
export const VERDICT_STATES: readonly VerdictState[] = ["verified", "could_not_verify", "high_risk"]

/** Where a fact came from. Every rule-table row carries one (rule 7). */
export interface SourceRef {
  id: string
  name: Localized
  url: string | null
  sourceDate: ISODate
  verified: boolean
  demo: boolean
  note?: string | null
}

export type RuleTableId =
  | "licence_snapshot"
  | "cost_ceilings"
  | "exchange_rates"
  | "route_rules"
  | "text_signals"
  | "complaint_channels"

/** The deterministic rule (and row version) that produced a decision. */
export interface RuleRef {
  table: RuleTableId | string
  ruleId: string
  rowVersion?: number | null
  tableVersion?: number | null
}

export type OfferChannel = "social_post" | "offer_letter" | "chat_message" | "visa_document"

export interface SampleOffer {
  id: string
  channel: OfferChannel
  destination: CountryCode
  title: Localized
  imageUrl: string
  imageAlt: Localized
  width: number
  height: number
}

// ------------------------------------------------------------------ checks
export const CHECK_STEPS = [
  "read_image",
  "find_agency",
  "check_licence",
  "check_cost",
  "check_route",
  "check_wording",
] as const
export type CheckStepId = (typeof CHECK_STEPS)[number]
export type StepStatus = "pending" | "running" | "done" | "skipped"
export type StepOutcome = "ok" | "warning" | "missing"

export interface CheckStep {
  id: CheckStepId
  status: StepStatus
  outcome: StepOutcome | null
}

export interface Signal {
  code: string
  severity: "high" | "note"
  title: Localized
  reason: Localized
  rule?: RuleRef
  source?: SourceRef
  matched?: string[]
}
export interface MissingItem {
  code: string
  title: Localized
  action: Localized
}
export interface Note {
  code: string
  title: Localized
  reason: Localized
}

export interface ExtractedField {
  value: unknown
  confidence: number
  method: string
  snippet: string
  display: Localized | null
}

export interface ReadCard {
  engine: string
  engineVersion: string
  outcome: string
  meanConfidence: number
  blurScore: number | null
  redactions: { phones: number; ids: number; passports: number }
}
export interface LicenceCard {
  foundLicence: string | null
  foundName: string | null
  match: {
    agencyId: string
    name: Localized
    licenceNumber: string
    status: "active" | "suspended" | "cancelled" | "expired"
    statusLabel: Localized
    district: Localized
  } | null
  method: "licence_number" | "name_only" | null
  confidence: number | null
}
export interface CostCard {
  country: CountryCode | null
  countryName: Localized | null
  feeBdt: number | null
  ceilingBdt: number | null
  ceilingSource?: SourceRef
  overchargeBdt: number | null
  multiple: number | null
  salary: { amount: number; currency: string | null } | null
  salaryBdt: number | null
  exchangeRate: { currency: string; bdtPerUnit: number; source: SourceRef } | null
  monthsToRecoverFee: number | null
  monthsToRecoverCeiling: number | null
}
export interface RouteCard {
  hits: { ruleId: string; title: Localized; matched: string[] }[]
  rulesChecked: number
  tableVersion: number | null
}
export interface WordingCard {
  score: number
  band: "low" | "medium" | "high"
  thresholds: { medium: number; high: number }
  phrases: string[]
  groups: { ruleId: string; title: Localized; weight: number }[]
  method: string
}

export interface StepRecord<C = unknown> {
  step: CheckStepId
  outcome: StepOutcome
  signals: Signal[]
  missing: MissingItem[]
  notes: Note[]
  card: C
  sources: SourceRef[]
  rules: RuleRef[]
}

export interface EvidenceRecord {
  checkId: string
  createdAt: ISODate
  completedAt: ISODate
  engine: { version: string; decisionTable: string; extractor: string }
  demoMode: boolean
  input: {
    kind: "image" | "pdf" | "text" | "sample"
    sampleId: string | null
    locale: string
    text: string
    textChars: number
    imageKept: boolean
    redactions: { phones: number; ids: number; passports: number }
  }
  extracted: Record<string, ExtractedField>
  ruleVersions: Record<string, number>
  steps: StepRecord[]
  signals: Signal[]
  missing: MissingItem[]
  notes: Note[]
  sources: SourceRef[]
  verdict: { state: VerdictState; rule: string; decisionTable: string; signalCount: number; missingCount: number }
  modelCalls: { kind: string; model: string; version: string; latencyMs: number; outcome: string }[]
  // generated demo history only
  demoHistory?: boolean
}

export interface CheckStatus {
  requiresDeleteToken?: boolean
  id: string
  status: "queued" | "running" | "done" | "failed"
  steps: CheckStep[]
  createdAt: ISODate
  completedAt?: ISODate | null
  demo: boolean
  inputKind: string
  sampleId: string | null
  error: string | null
  appealStatus: "open" | "upheld" | "overturned" | null
  evidence?: EvidenceRecord | null
}

export interface StartCheckInput {
  file?: Blob
  fileName?: string
  text?: string
  sampleId?: string
  keepImage: boolean
  locale: "bn" | "en"
  consent: boolean
}

export interface ComplaintChannel {
  key: string
  kind: "phone" | "web" | "office"
  value: string | null
  name: Localized
  source: SourceRef
}
export interface ComplaintDraft {
  subject: string
  body: string
  channels: ComplaintChannel[]
}

export type AppealReason = "wrong_agency" | "wrong_amount" | "misread" | "other"
export interface AppealStatus {
  referenceCode: string
  status: "open" | "upheld" | "overturned"
  createdAt: ISODate
  decidedAt: ISODate | null
  decisionNote: string | null
  checkId: string | null
}

// ------------------------------------------------------------------ coach
export interface CoachQuestion {
  id: string
  prompt: Localized
  options: Localized[]
  answer: number
  explain: Localized
}
export interface CoachAnswer {
  questionId: string
  chosen: number | null
  answer: number
  correct: boolean | null
  transcript: string | null
  understood: boolean
  explain: Localized
}

export interface CoachTradeSummary {
  id: string
  name: Localized
  test: Localized
  disclaimer: Localized
  questionCount: number
  demo: boolean
}
export interface CoachTrade extends Omit<CoachTradeSummary, "questionCount"> {
  questions: CoachQuestion[]
  source_note?: string
}

// ------------------------------------------------------------------ passport
export interface Disclosure {
  name: string
  value: unknown
  disclosure: string
}
export interface Jwk {
  kty: string
  crv: string
  x: string
  y: string
  kid: string
  alg: string
}
export interface DemoCredential {
  sdJwt: string
  jwt: string
  disclosures: Disclosure[]
  issuer: { id: string; name: Localized; jwk: Jwk }
  jti: string
  demo: boolean
}

// ------------------------------------------------------------------ staff
export type StaffRole = "officer" | "reviewer" | "data_admin" | "super_admin"
export interface StaffMe {
  user: { id: number; email: string; displayName: string; role: StaffRole; demo: boolean }
  permissions: Record<string, string[]>
  demoMode: boolean
}
export type LoginResult = ({ otpRequired: false } & StaffMe) | { otpRequired: true; challengeId: string }

export interface PeriodStats {
  checks: number
  highRiskShare: number | null
  avgOverchargeBdt: number | null
  overchargeBasis: number
  medianTimeToVerdictMs: number | null
  verdictMix: Record<VerdictState, number>
}
export interface Kpis {
  periodDays: number
  current: PeriodStats
  previous: PeriodStats
  demo: boolean
  generatedAt: ISODate
}
export interface TrendWeek {
  weekStart: string
  verified: number
  couldNotVerify: number
  highRisk: number
  total: number
}
export interface DistrictRow {
  district: Localized
  division: Localized
  checks: number
  highRisk: number
  agencies: number
}
export interface Districts {
  districts: DistrictRow[]
  divisions: { division: Localized; checks: number; highRisk: number; districts: number }[]
  basis: "agency_office"
}
export type LicenceStatus = "active" | "suspended" | "cancelled" | "expired" | "unknown"
export interface AgencyRow {
  agencyId: string
  name: Localized
  licenceNumber: string | null
  licenceStatus: LicenceStatus
  district: Localized
  division: Localized
  checks: number
  highRisk: number
  highRiskShare: number
  avgOverchargeBdt: number | null
  lastSeen: ISODate | null
  topSignal: string | null
  demo: boolean
}
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
export interface AgencyQuery {
  q?: string
  status?: string
  division?: string
  minHighRisk?: number
  sort?: string
  dir?: "asc" | "desc"
  page?: number
  pageSize?: number
}
export interface AgencyDetail {
  agencyId: string
  name: Localized
  district: Localized
  division: Localized
  licence: { number: string; status: LicenceStatus; source: SourceRef; rowVersion: number } | null
  stats: { checks: number; highRisk: number; avgOverchargeBdt: number | null; maxOverchargeBdt: number | null }
  signals: { code: string; count: number }[]
  linkedAgencies: { agencyId: string; name: Localized | null; sharedAds: number }[]
  sharedIdentifiers: { phones: number; templates: number }
  recentChecks: {
    checkId: string
    createdAt: ISODate
    verdict: VerdictState
    topSignal: string | null
    country: string | null
    feeBdt: number | null
    overchargeBdt: number | null
    seeded: boolean
  }[]
  demo: boolean
}
export interface StaffEvidence {
  checkId: string
  verdict: VerdictState
  createdAt: ISODate
  seeded: boolean
  demo: boolean
  appealStatus: string | null
  record: EvidenceRecord & { note?: string; country?: string; feeBdt?: number }
}
export interface NetworkNode {
  id: string
  kind: "agency" | "ad" | "phone" | "template"
  label: Localized
  ads: number
  status?: LicenceStatus | null
  cluster?: number
}
export interface NetworkData {
  nodes: NetworkNode[]
  edges: { source: string; target: string }[]
  clusters: { cluster: number; agencies: Localized[]; unnamedAds: number; phones: number; templates: number; ads: number }[]
  periodDays: number
  demo: boolean
}
export interface StaffAppeal {
  id: number
  referenceCode: string
  checkId: string | null
  reason: AppealReason
  message: string
  status: "open" | "upheld" | "overturned"
  createdAt: ISODate
  decidedBy: string | null
  decidedAt: ISODate | null
  decisionNote: string | null
  demo: boolean
  check: { verdict: VerdictState; topSignal: string | null; country: string | null; agency: Localized | null; seeded: boolean } | null
}

// ------------------------------------------------------------------ admin
export interface RuleTableSummary {
  table: RuleTableId
  version: number
  rows: number
  active: number
  unverified: number
  demo: number
}
export interface RuleRowOut {
  table: RuleTableId
  rowKey: string
  version: number
  data: Record<string, unknown>
  source: SourceRef
  enteredBy: string
  active: boolean
  createdAt: ISODate
}
export interface RuleWrite {
  rowKey?: string
  data: Record<string, unknown>
  source: {
    sourceNameBn: string
    sourceNameEn: string
    sourceUrl?: string | null
    sourceDate: string
    verified: boolean
    demo: boolean
    note?: string | null
  }
  changeNote: string
  active?: boolean
}
export interface RuleVersionOut {
  table: RuleTableId
  version: number
  changedBy: string
  note: string
  createdAt: ISODate
}
export interface StaffUser {
  id: number
  email: string
  displayName: string
  role: StaffRole
  active: boolean
  otpEnabled: boolean
  demo: boolean
  createdAt: ISODate
  lastLoginAt: ISODate | null
}
export interface AuditEntry {
  id: number
  ts: ISODate
  actorEmail: string | null
  actorRole: string | null
  action: string
  entity: string
  entityId: string | null
  before: unknown
  after: unknown
  hash: string
}
export interface AuditQuery {
  actor?: string
  action?: string
  entity?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}
export interface PermissionMatrix {
  modules: string[]
  actions: string[]
  roles: Record<StaffRole, string>
  matrix: Record<StaffRole, Record<string, string[]>>
}
export interface Settings {
  retention_days: number
  otp_required: boolean
}
export interface Health {
  status: string
  db: boolean
  demoMode: boolean
  ocr: { available: boolean; version: string; bangla: boolean }
  llm: { enabled: boolean; model: string | null }
}

// ------------------------------------------------------------------ errors
export type ApiErrorCode =
  | "offline"
  | "network"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid_input"
  | "too_large" // 413
  | "rate_limited"
  | "server"
  | "bad_response" // the answer did not match the expected shape

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message?: string,
    public readonly detail?: unknown
  ) {
    super(message ?? code)
    this.name = "ApiError"
  }
}

export const isApiError = (e: unknown): e is ApiError =>
  e instanceof ApiError ||
  (typeof e === "object" && e !== null && (e as ApiError).name === "ApiError")
