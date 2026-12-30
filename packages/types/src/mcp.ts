/**
 * MCP binding types.
 *
 * The tool contract a Meridian runtime serves over the Model Context
 * Protocol so that assistants and externally hosted agents can work inside
 * a Meridian system: tool names, permission tiers, inputs, outputs, and
 * errors. See specs/patterns/MCP-SPEC.md.
 *
 * @experimental - all types in this module
 */

import type {
  ContentTrust,
  FileUpload,
  Message,
  MessageNumber,
  Question,
  QuestionId,
  QuestionOption,
  QuestionResponse,
  QuestionSubject,
  SharedFile,
  SharedFileContent,
  SharedFileId,
  Thread,
  ThreadId,
  ThreadSubject,
} from "./conversation.js";
import type { DeliveryTrace, DeliveryTraceQuery } from "./delivery.js";
import type { ErrorCategory } from "./errors.js";
import type {
  CompetingContextFeedback,
  CostFeedback,
  ErrorFeedback,
  HeartbeatFeedback,
  InsightFeedback,
  MetricFeedback,
} from "./feedback.js";
import type {
  Domain,
  DomainBudget,
  DomainMembership,
  GateConfig,
  Steward,
} from "./domain.js";
import type {
  Attribution,
  ChangeProposalId,
  ChangeProposalStatus,
  CriterionId,
  KnowledgeNodeId,
  NodeType,
  NodeTypeId,
  NodeTypeMigration,
  ProposalConflict,
  ProposalEvidence,
  ProposalGateConfig,
  ProposalKind,
  RelationType,
  SpawnAttribution,
  Spec,
  SpecChangeOperation,
  SpecChangeProposal,
  SpecChangeTrigger,
  SpecId,
  SpecImpact,
  SpecImpactEntry,
  SpecRevision,
  SpecRevisionId,
  SpecSection,
  SpecSectionId,
  TaxonomyChangeProposal,
  TaxonomyDefinition,
  TaxonomyId,
  TaxonomyOperation,
} from "./knowledge.js";
import type { PermissionScope } from "./permissions.js";
import type { AgentId, DomainId, Timestamp, WorkItemId } from "./primitives.js";
import type { CompetingContext, EnforcementTier } from "./quality.js";
import type {
  CostEstimate,
  DomainPriorityConfig,
  PrioritizedWorkItem,
  WeightProfile,
  WorkItem,
  WorkItemClaim,
  WorkItemLinkKind,
  WorkItemStatus,
  WorkItemType,
} from "./work-item.js";

// -----------------------------------------------------------------------
// Tiers, tools, identity
// -----------------------------------------------------------------------

/**
 * Permission tier of an MCP token. `propose` includes `read`. Nothing in
 * the binding approves, rejects, or reconfigures (MCP-SPEC.md §4, §6).
 *
 * @experimental
 */
export type McpPermissionTier = "read" | "propose";

/**
 * Tools that require the `read` tier.
 *
 * @experimental
 */
export type McpReadToolName =
  | "meridian_inbox"
  | "meridian_list_work_items"
  | "meridian_get_work_item"
  | "meridian_search"
  | "meridian_get_spec"
  | "meridian_get_taxonomy"
  | "meridian_get_domain"
  | "meridian_get_proposal"
  | "meridian_get_trace"
  | "meridian_get_question"
  | "meridian_list_threads"
  | "meridian_read_thread"
  | "meridian_get_file";

/**
 * Tools that require the `propose` tier.
 *
 * @experimental
 */
export type McpProposeToolName =
  | "meridian_create_work_item"
  | "meridian_transition_work_item"
  | "meridian_claim_work_item"
  | "meridian_renew_claim"
  | "meridian_release_work_item"
  | "meridian_link_artifact"
  | "meridian_declare_impacts"
  | "meridian_propose_spec_change"
  | "meridian_propose_taxonomy_change"
  | "meridian_withdraw_proposal"
  | "meridian_emit_feedback"
  | "meridian_ask_question"
  | "meridian_answer_question"
  | "meridian_withdraw_question"
  | "meridian_start_thread"
  | "meridian_post_message"
  | "meridian_share_file"
  | "meridian_remove_content";

/**
 * Every tool name in the binding. The `meridian_` prefix is reserved for
 * these tools (MCP-SPEC.md §5).
 *
 * @experimental
 */
export type McpToolName = McpReadToolName | McpProposeToolName;

/**
 * Where an external agent runs. `kind` is free-form (for example `cli`,
 * `cloud_session`, `chat`).
 *
 * @experimental
 */
export interface ExternalAgentHost {
  kind: string;
  /** Human-readable name of the host or client. */
  label?: string;
  /** Link to the session, when the host has one. */
  sessionUrl?: string;
}

/**
 * An agent the runtime did not spawn, participating only through the MCP
 * binding. Its `agentId` is minted by the runtime at token issue. Like any
 * agent, it can never record a `human_gate` review (MCP-SPEC.md §3).
 *
 * @experimental
 */
export interface ExternalAgent {
  /** Minted at token issue, e.g. `claude-session:<id>`. */
  agentId: AgentId;
  host: ExternalAgentHost;
  /** The human the agent acts for, if any. */
  onBehalfOf?: string;
  /**
   * Who started the agent, if someone did. Provenance only: the agent does
   * not act for its spawner (MCP-SPEC.md §3.1).
   */
  spawnedBy?: SpawnAttribution;
  /** Declared domain participation (DOMAIN-SPEC.md §4). */
  memberships: DomainMembership[];
  permissions: PermissionScope;
  tier: McpPermissionTier;
  issuedAt: Timestamp;
  expiresAt?: Timestamp;
}

/**
 * The caller as the server resolved it: the attribution its writes carry,
 * its tier, and its role in each visible domain.
 *
 * @experimental
 */
export interface McpPrincipal {
  /** `{ kind: "agent", id, onBehalfOf, spawnedBy }`, as recorded on every write. */
  agent: Attribution;
  host?: ExternalAgentHost;
  tier: McpPermissionTier;
  domains: McpPrincipalDomain[];
}

/**
 * The caller's effective role in one domain (MCP-SPEC.md §4.3).
 *
 * @experimental
 */
export interface McpPrincipalDomain {
  domain: DomainId;
  role: DomainMembership["role"];
  /** True when the human the agent acts for is a steward of the domain. */
  humanIsSteward: boolean;
}

// -----------------------------------------------------------------------
// Shared shapes
// -----------------------------------------------------------------------

/**
 * Cursor pagination input (MCP-SPEC.md §8).
 *
 * @experimental
 */
export interface McpPageInput {
  /** Opaque cursor from a previous `nextCursor`. */
  cursor?: string;
  /** Default 25, max 100. */
  limit?: number;
}

/**
 * Where and by whom a gated decision is made. Carries no authority: the
 * `url` leads to the implementation's review page, where the human
 * authenticates and decides (MCP-SPEC.md §6).
 *
 * @experimental
 */
export interface McpHumanGateHandoff {
  tier: "human_gate";
  /** What waits: a proposal or a work item transition. */
  subject:
    | { kind: "proposal"; id: ChangeProposalId }
    | { kind: "work_item"; id: WorkItemId; to?: WorkItemStatus };
  /** Domains whose stewards must decide. */
  domains: DomainId[];
  /** Steward ids allowed to approve, when the gate config names them. */
  approvers?: string[];
  url?: string;
}

/**
 * Why a work item cannot proceed. `dependency` is implementation-defined,
 * typically an unfinished item it depends on.
 *
 * @experimental
 */
export interface McpBlockedReason {
  kind:
    | "escalated"
    | "circuit_breaker"
    | "awaiting_human_gate"
    | "dependency"
    | "other";
  detail?: string;
  /** Id of the blocking object, when there is one. */
  ref?: string;
}

/**
 * Totals over a work item and all its non-cancelled descendants.
 * Rolled-up cost of not building is an upper bound, since a parent's
 * estimate may already include its children's.
 *
 * @experimental
 */
export interface McpCostRollup {
  costToBuildUsd: number;
  costOfNotBuildingUsd: number;
  itemCount: number;
  /** Descendants still in `proposed`. */
  unestimatedCount: number;
}

/**
 * A board entry: a `PrioritizedWorkItem` with board-only context.
 * `priorityScore` is `null` when the engine did not score the item; the
 * reason is `priorityAnnotation` or the item's status.
 *
 * @experimental
 */
export interface McpWorkItemEntry extends PrioritizedWorkItem {
  rollup?: McpCostRollup;
  blocked?: McpBlockedReason[];
  /**
   * The unexpired claim, if any. Authoritative; `workItem.claim` MUST also
   * show only an unexpired claim (MCP-SPEC.md §5.1).
   */
  claim?: WorkItemClaim;
}

/**
 * A compact view of a spec or taxonomy change proposal.
 *
 * @experimental
 */
export interface McpProposalSummary {
  id: ChangeProposalId;
  kind: ProposalKind;
  status: ChangeProposalStatus;
  pendingTier?: EnforcementTier;
  /** `specId` for a spec change, `taxonomyId` for a taxonomy change. */
  targetId: SpecId | TaxonomyId;
  rationale: string;
  author: Attribution;
  workItemId?: WorkItemId;
  updatedAt: Timestamp;
}

/**
 * A full proposal with its kind, and the handoff while it waits at the
 * human gate.
 *
 * @experimental
 */
export type McpProposalView = McpSpecProposalView | McpTaxonomyProposalView;

/**
 * A spec change proposal as returned by the binding.
 *
 * @experimental
 */
export interface McpSpecProposalView {
  kind: "spec_change";
  proposal: SpecChangeProposal;
  handoff?: McpHumanGateHandoff;
}

/**
 * A taxonomy change proposal as returned by the binding.
 *
 * @experimental
 */
export interface McpTaxonomyProposalView {
  kind: "taxonomy_change";
  proposal: TaxonomyChangeProposal;
  handoff?: McpHumanGateHandoff;
}

/**
 * Structured tool error, returned with `isError: true`. Mirrors
 * `RuntimeError` (MCP-SPEC.md §7).
 *
 * @experimental
 */
export interface McpToolError {
  category: ErrorCategory;
  message: string;
  retryable: boolean;
  reason?: McpErrorReason;
  context?: Record<string, unknown>;
}

/**
 * Machine-readable refinement of an error category.
 *
 * @experimental
 */
export type McpErrorReason =
  | "tier_required"
  | "not_participant"
  | "lease_held"
  | "not_lease_holder"
  | "escalated"
  | "human_principal_required"
  | "not_author"
  | "invalid_transition"
  | "spec_first_required"
  | "criteria_unverified"
  | "criteria_committed"
  | "type_constraint"
  | "deprecated_type"
  | "idempotency_conflict"
  | "question_out_of_date"
  | "question_locked"
  | "question_withdrawn"
  | "file_too_large"
  | "storage_limit";

// -----------------------------------------------------------------------
// Read tools
// -----------------------------------------------------------------------

/**
 * Kinds of inbox entry (MCP-SPEC.md §5.1).
 *
 * @experimental
 */
export type McpInboxEntryKind = McpInboxEntry["kind"];

/**
 * Fields every inbox entry carries.
 *
 * @experimental
 */
export interface McpInboxEntryBase {
  /** Since when the entry has needed attention. */
  since: Timestamp;
  /** Link to the implementation's UI for this entry. */
  url?: string;
}

/**
 * A proposal waiting at a human gate the calling human may approve.
 *
 * @experimental
 */
export interface McpInboxProposalAwaitingGate extends McpInboxEntryBase {
  kind: "proposal_awaiting_human_gate";
  proposal: McpProposalSummary;
  handoff: McpHumanGateHandoff;
}

/**
 * A work item transition waiting at a human gate the calling human may
 * approve.
 *
 * @experimental
 */
export interface McpInboxWorkItemAwaitingGate extends McpInboxEntryBase {
  kind: "work_item_awaiting_human_gate";
  workItem: WorkItem;
  handoff: McpHumanGateHandoff;
}

/**
 * A blocked work item the calling human stewards.
 *
 * @experimental
 */
export interface McpInboxBlockedWorkItem extends McpInboxEntryBase {
  kind: "blocked_work_item";
  workItem: WorkItem;
  reasons: McpBlockedReason[];
  /** The competing contexts behind an escalation. */
  pendingReviewReasons?: CompetingContext[];
}

/**
 * A conflicted proposal authored by the calling human or on their behalf.
 *
 * @experimental
 */
export interface McpInboxProposalConflicted extends McpInboxEntryBase {
  kind: "proposal_conflicted";
  proposal: McpProposalSummary;
  conflicts: ProposalConflict[];
}

/**
 * A domain the calling human stewards has crossed its alert threshold.
 *
 * @experimental
 */
export interface McpInboxBudgetAlert extends McpInboxEntryBase {
  kind: "budget_alert";
  domain: DomainId;
  budget: DomainBudget;
  /** `currentSpendUsd / monthlyLimitUsd`. */
  ratio: number;
}

/**
 * A transition the calling agent requested is waiting at a human gate.
 * Only in the inbox of an agent that acts for no human (MCP-SPEC.md §5.1).
 *
 * @experimental
 */
export interface McpInboxTransitionRequested extends McpInboxEntryBase {
  kind: "work_item_transition_requested";
  workItem: WorkItem;
  /** Where a person decides; `subject.to` is the requested status. */
  handoff: McpHumanGateHandoff;
}

/**
 * A question waiting for the calling human's answer. Not shown to an agent
 * that acts for no human: it cannot answer (CONVERSATION-SPEC.md §3.3).
 *
 * @experimental
 */
export interface McpInboxQuestionWaiting extends McpInboxEntryBase {
  kind: "question_waiting";
  question: Question;
  trust: ContentTrust;
}

/**
 * A thread with messages the caller has not read. One entry per thread,
 * however many messages arrived (CONVERSATION-SPEC.md §4.2).
 *
 * @experimental
 */
export interface McpInboxThreadUnread extends McpInboxEntryBase {
  kind: "thread_unread";
  thread: Thread;
  unreadCount: number;
  firstUnread: MessageNumber;
  trust: ContentTrust;
}

/**
 * An entry in the caller's inbox: the calling human's when the agent acts
 * for one, otherwise the agent's own (MCP-SPEC.md §5.1).
 *
 * @experimental
 */
export type McpInboxEntry =
  | McpInboxProposalAwaitingGate
  | McpInboxWorkItemAwaitingGate
  | McpInboxBlockedWorkItem
  | McpInboxProposalConflicted
  | McpInboxBudgetAlert
  | McpInboxTransitionRequested
  | McpInboxQuestionWaiting
  | McpInboxThreadUnread;

/**
 * Input of `meridian_inbox`.
 *
 * @experimental
 */
export interface McpInboxInput extends McpPageInput {
  kinds?: McpInboxEntryKind[];
  domain?: DomainId;
}

/**
 * Output of `meridian_inbox`.
 *
 * @experimental
 */
export interface McpInboxOutput {
  principal: McpPrincipal;
  entries: McpInboxEntry[];
  nextCursor?: string;
}

/**
 * Sort keys for the board. `cost_of_delay` is `costOfNotBuilding`;
 * `net_value` is `costOfNotBuilding − costToBuild`.
 *
 * @experimental
 */
export type McpWorkItemSort =
  | "priority"
  | "cost_of_delay"
  | "cost_to_build"
  | "net_value";

/**
 * Input of `meridian_list_work_items`.
 *
 * @experimental
 */
export interface McpListWorkItemsInput extends McpPageInput {
  domain?: DomainId;
  /** Items in this node's containment subtree (MCP-SPEC.md §5.1). */
  scopeNodeId?: KnowledgeNodeId;
  typeIds?: NodeTypeId[];
  types?: WorkItemType[];
  /** 0-based rung on the resolved ladder. */
  ladderRung?: number;
  /** Default: every status except `done` and `cancelled`. */
  statuses?: WorkItemStatus[];
  blocked?: boolean;
  claimed?: boolean;
  /** Default `priority`. */
  sort?: McpWorkItemSort;
  /** Default depends on `sort` (MCP-SPEC.md §5.1). */
  order?: "asc" | "desc";
  /** Default `own`. */
  costBasis?: "own" | "rollup";
  /** As in `AgentPriorityQuery`. Default true. */
  includeExplanation?: boolean;
}

/**
 * Output of `meridian_list_work_items`. Mirrors `AgentPriorityResponse`.
 *
 * @experimental
 */
export interface McpListWorkItemsOutput {
  items: McpWorkItemEntry[];
  /** Competing contexts of the escalated items on this page. */
  pendingReviewReasons?: CompetingContext[];
  domainBudgetStatus?: string;
  queriedAt: Timestamp;
  nextCursor?: string;
}

/**
 * Input of `meridian_get_work_item`.
 *
 * @experimental
 */
export interface McpGetWorkItemInput {
  workItemId: WorkItemId;
  includeExplanation?: boolean;
}

/**
 * A spec related to a work item, and why.
 *
 * @experimental
 */
export interface McpRelatedSpec {
  spec: Spec;
  reason: "declared_impact" | "inferred_impact" | "attached";
  sectionIds?: SpecSectionId[];
}

/**
 * Actual cost reported against a work item (MCP-SPEC.md §5.3).
 *
 * @experimental
 */
export interface McpActualCost {
  amountUsd: number;
  byDomain: Record<DomainId, number>;
}

/**
 * Output of `meridian_get_work_item`: the item and its context bundle.
 *
 * @experimental
 */
export interface McpWorkItemContext {
  item: McpWorkItemEntry;
  /** `parentId` chain, root first. */
  ancestors: WorkItem[];
  childCount: number;
  childStatusCounts: Partial<Record<WorkItemStatus, number>>;
  inferredImpact?: SpecImpactEntry[];
  relatedSpecs: McpRelatedSpec[];
  proposals: McpProposalSummary[];
  actualCost?: McpActualCost;
  handoff?: McpHumanGateHandoff;
}

/**
 * Kinds of object `meridian_search` can return.
 *
 * @experimental
 */
export type McpSearchKind =
  | "work_item"
  | "node"
  | "spec"
  | "section"
  | "proposal";

/**
 * Input of `meridian_search`.
 *
 * @experimental
 */
export interface McpSearchInput extends McpPageInput {
  query: string;
  kinds?: McpSearchKind[];
  domain?: DomainId;
}

/**
 * One search result. Ranking is implementation-defined.
 *
 * @experimental
 */
export interface McpSearchHit {
  kind: McpSearchKind;
  id: string;
  title: string;
  snippet?: string;
  domain?: DomainId;
  /** For `section` hits. */
  specId?: SpecId;
  score?: number;
}

/**
 * Output of `meridian_search`.
 *
 * @experimental
 */
export interface McpSearchOutput {
  hits: McpSearchHit[];
  nextCursor?: string;
}

/**
 * Input of `meridian_get_spec`.
 *
 * @experimental
 */
export interface McpGetSpecInput {
  specId: SpecId;
  /** Default: head. */
  revisionId?: SpecRevisionId;
  /** Default: all. A listed section brings its descendants. */
  sectionIds?: SpecSectionId[];
}

/**
 * Output of `meridian_get_spec`.
 *
 * @experimental
 */
export interface McpGetSpecOutput {
  spec: Spec;
  revision: Omit<SpecRevision, "sections">;
  /** Selected sections, in document order. */
  sections: SpecSection[];
  isHead: boolean;
  openProposalIds: ChangeProposalId[];
}

/**
 * Input of `meridian_get_taxonomy`.
 *
 * @experimental
 */
export interface McpGetTaxonomyInput {
  /** Default: current. */
  version?: number;
  domain?: DomainId;
}

/**
 * The taxonomy as one domain sees it (KNOWLEDGE-SPEC.md §3, §6).
 *
 * @experimental
 */
export interface McpResolvedTaxonomy {
  domain: DomainId;
  ladder: NodeTypeId[];
  ladderSource: "domain" | "default";
  ownedNodeTypes: NodeType[];
  sharedNodeTypes: NodeType[];
  ownedRelationTypes: RelationType[];
  sharedRelationTypes: RelationType[];
}

/**
 * Output of `meridian_get_taxonomy`.
 *
 * @experimental
 */
export interface McpGetTaxonomyOutput {
  taxonomy: TaxonomyDefinition;
  resolved?: McpResolvedTaxonomy;
}

/**
 * Input of `meridian_get_domain`.
 *
 * @experimental
 */
export interface McpGetDomainInput {
  domain: DomainId;
}

/**
 * Output of `meridian_get_domain`.
 *
 * @experimental
 */
export interface McpDomainView {
  id: DomainId;
  name: string;
  description?: Domain["description"];
  /** `email` MAY be omitted. */
  stewards: Steward[];
  budget?: DomainBudget;
  gates: GateConfig[];
  proposalGates: ProposalGateConfig[];
  priorityConfig?: DomainPriorityConfig;
  /** The resolved weight profile. */
  weightProfile?: WeightProfile;
  role: DomainMembership["role"];
}

/**
 * Input of `meridian_get_proposal` and the target of
 * `meridian_withdraw_proposal`.
 *
 * @experimental
 */
export interface McpGetProposalInput {
  proposalId: ChangeProposalId;
}

/**
 * Input of `meridian_get_trace`: where the trace starts
 * (DELIVERY-SPEC.md §7).
 *
 * @experimental
 */
export interface McpGetTraceInput {
  query: DeliveryTraceQuery;
}

/**
 * Output of `meridian_get_trace`. A runtime that stores no delivery
 * records still answers, with empty `builds`, `deployments`, and `runs`.
 *
 * @experimental
 */
export interface McpGetTraceOutput {
  trace: DeliveryTrace;
  /** True when the server left records out to bound the result. */
  truncated?: boolean;
  /**
   * True when objects on the chain were left out because the caller
   * cannot read them. Carries no count and no ids (DELIVERY-SPEC.md §7.1).
   */
  redacted?: boolean;
}

/**
 * Input of `meridian_get_question`.
 *
 * @experimental
 */
export interface McpGetQuestionInput {
  questionId: QuestionId;
}

/**
 * Output of every tool that returns one question.
 *
 * @experimental
 */
export interface McpQuestionOutput {
  question: Question;
  trust: ContentTrust;
}

/**
 * Input of `meridian_list_threads`. Newest activity first.
 *
 * @experimental
 */
export interface McpListThreadsInput extends McpPageInput {
  subject?: ThreadSubject;
  domain?: DomainId;
  /** Only threads the caller has not fully read. */
  unread?: boolean;
}

/**
 * A thread with the caller's unread count.
 *
 * @experimental
 */
export interface McpThreadEntry {
  thread: Thread;
  unreadCount: number;
}

/**
 * Output of `meridian_list_threads`.
 *
 * @experimental
 */
export interface McpListThreadsOutput {
  threads: McpThreadEntry[];
  trust: ContentTrust;
  nextCursor?: string;
}

/**
 * Input of `meridian_read_thread`: a thread by its id, or by the number of
 * any message in it. Exactly one of the two is required.
 *
 * @experimental
 */
export interface McpReadThreadInput extends McpPageInput {
  threadId?: ThreadId;
  /** Opens the thread that holds this message, on the page that shows it. */
  message?: MessageNumber;
  /** True to read without moving the caller's read marker. Default false. */
  peek?: boolean;
}

/**
 * Output of `meridian_read_thread`. Messages are oldest first.
 *
 * @experimental
 */
export interface McpReadThreadOutput {
  thread: Thread;
  messages: Message[];
  /** The caller's unread count after this read. */
  unreadCount: number;
  trust: ContentTrust;
  /** Later messages. */
  nextCursor?: string;
  /** Earlier messages, when the page does not start at the first one. */
  previousCursor?: string;
}

/**
 * Input of `meridian_get_file`.
 *
 * @experimental
 */
export interface McpGetFileInput {
  fileId: SharedFileId;
}

/**
 * Output of `meridian_get_file`. `content` is absent for a removed file.
 *
 * @experimental
 */
export interface McpGetFileOutput {
  file: SharedFile;
  content?: SharedFileContent;
  trust: ContentTrust;
}

// -----------------------------------------------------------------------
// Propose tools
// -----------------------------------------------------------------------

/**
 * A spec impact entry as submitted. `source` defaults to `declared`.
 *
 * @experimental
 */
export interface McpImpactEntryInput extends Omit<SpecImpactEntry, "source"> {
  source?: SpecImpactEntry["source"];
}

/**
 * Input of `meridian_create_work_item`. The item starts in `proposed`.
 *
 * @experimental
 */
export interface McpCreateWorkItemInput {
  title: string;
  description?: string;
  domains: DomainId[];
  /** One of `type` and `typeId` is required. */
  type?: WorkItemType;
  typeId?: NodeTypeId;
  parentId?: WorkItemId;
  lineage?: WorkItemId;
  costOfNotBuilding: CostEstimate;
  /** Default: unestimated (WORK-ITEM-SPEC.md §6). */
  costToBuild?: CostEstimate;
  confidence: number;
  specImpact?: McpImpactEntryInput[];
  idempotencyKey?: string;
}

/**
 * Output of tools that return one work item.
 *
 * @experimental
 */
export interface McpWorkItemOutput {
  workItem: WorkItem;
}

/**
 * Input of `meridian_transition_work_item`.
 *
 * @experimental
 */
export interface McpTransitionWorkItemInput {
  workItemId: WorkItemId;
  to: WorkItemStatus;
  note: string;
  /** Revised estimates, e.g. for `researching → ready`. */
  estimates?: {
    costToBuild?: CostEstimate;
    costOfNotBuilding?: CostEstimate;
    confidence?: number;
  };
}

/**
 * Output of `meridian_transition_work_item`. `pending` means the
 * transition is gated and the status has not changed.
 *
 * @experimental
 */
export interface McpTransitionOutput {
  outcome: "applied" | "pending";
  workItem: WorkItem;
  pendingTier?: EnforcementTier;
  handoff?: McpHumanGateHandoff;
}

/**
 * Input of `meridian_claim_work_item`.
 *
 * @experimental
 */
export interface McpClaimWorkItemInput {
  workItemId: WorkItemId;
  /** Requested lease. Default 900; servers MAY clamp. */
  leaseSeconds?: number;
  note?: string;
}

/**
 * Input of `meridian_renew_claim`.
 *
 * @experimental
 */
export interface McpRenewClaimInput {
  workItemId: WorkItemId;
  leaseSeconds?: number;
}

/**
 * Output of `meridian_claim_work_item` and `meridian_renew_claim`.
 *
 * @experimental
 */
export interface McpClaimOutput {
  claim: WorkItemClaim;
}

/**
 * Input of `meridian_release_work_item`.
 *
 * @experimental
 */
export interface McpReleaseWorkItemInput {
  workItemId: WorkItemId;
  note?: string;
}

/**
 * Input of `meridian_link_artifact`. `addedBy` and `addedAt` are set by
 * the server.
 *
 * @experimental
 */
export interface McpLinkArtifactInput {
  workItemId: WorkItemId;
  link: { kind: WorkItemLinkKind; url: string; title?: string };
}

/**
 * Input of `meridian_declare_impacts`.
 *
 * @experimental
 */
export interface McpDeclareImpactsInput {
  workItemId: WorkItemId;
  entries: McpImpactEntryInput[];
  /** `merge` (default) replaces entries per `specId`; `replace` replaces all. */
  mode?: "merge" | "replace";
}

/**
 * Output of `meridian_declare_impacts`.
 *
 * @experimental
 */
export interface McpDeclareImpactsOutput {
  specImpact: SpecImpact;
}

/**
 * Input of `meridian_propose_spec_change`.
 *
 * @experimental
 */
export interface McpProposeSpecChangeInput {
  specId: SpecId;
  baseRevisionId: SpecRevisionId;
  operations: SpecChangeOperation[];
  rationale: string;
  evidence?: ProposalEvidence[];
  workItemId?: WorkItemId;
  /** Default `manual`. */
  trigger?: SpecChangeTrigger;
  supersedes?: ChangeProposalId;
  /** Default true: enter `in_review`. False leaves a `draft`. */
  submit?: boolean;
  idempotencyKey?: string;
}

/**
 * Input of `meridian_propose_taxonomy_change`.
 *
 * @experimental
 */
export interface McpProposeTaxonomyChangeInput {
  taxonomyId: TaxonomyId;
  baseVersion: number;
  operations: TaxonomyOperation[];
  migrations?: NodeTypeMigration[];
  rationale: string;
  supersedes?: ChangeProposalId;
  submit?: boolean;
  idempotencyKey?: string;
}

/**
 * Input of `meridian_withdraw_proposal`.
 *
 * @experimental
 */
export interface McpWithdrawProposalInput {
  proposalId: ChangeProposalId;
  reason: string;
}

/**
 * Feedback signal types the binding accepts.
 *
 * @experimental
 */
export type McpEmittableFeedback =
  | HeartbeatFeedback
  | CostFeedback
  | ErrorFeedback
  | MetricFeedback
  | InsightFeedback
  | CompetingContextFeedback;

/**
 * An emittable signal without the fields the server sets: `agentId`,
 * `timestamp`, the fixed `tier`, and `CompetingContext.sourceAgentId`. A
 * client may still send them; a supplied `agentId` or `sourceAgentId`
 * that is not the caller's is rejected (MCP-SPEC.md §5.3).
 *
 * @experimental
 */
export type McpFeedbackSignalInput =
  | WithoutServerFields<Exclude<McpEmittableFeedback, CompetingContextFeedback>>
  | McpCompetingContextSignalInput;

/**
 * A competing context as submitted: `sourceAgentId` is set by the server.
 *
 * @experimental
 */
export interface McpCompetingContextInput extends Omit<
  CompetingContext,
  "sourceAgentId"
> {
  sourceAgentId?: AgentId;
}

/**
 * A `competing_context` signal as submitted.
 *
 * @experimental
 */
export type McpCompetingContextSignalInput = Omit<
  WithoutServerFields<CompetingContextFeedback>,
  "context"
> & { context: McpCompetingContextInput };

/**
 * Distributes over a signal union, making `agentId`, `timestamp`, and the
 * fixed `tier` optional on each member.
 */
type WithoutServerFields<T> = T extends { tier: infer Tier }
  ? Omit<T, "agentId" | "timestamp" | "tier"> & {
      agentId?: AgentId;
      timestamp?: Timestamp;
      tier?: Tier;
    }
  : never;

/**
 * Input of `meridian_emit_feedback`.
 *
 * @experimental
 */
export interface McpEmitFeedbackInput {
  signal: McpFeedbackSignalInput;
  /** Correlates the signal with a work item; for heartbeats, the claim to renew. */
  workItemId?: WorkItemId;
  idempotencyKey?: string;
}

/**
 * Output of `meridian_emit_feedback`.
 *
 * @experimental
 */
export interface McpEmitFeedbackOutput {
  receivedAt: Timestamp;
  /**
   * Claims a heartbeat renewed. MUST be present for a heartbeat, empty
   * when nothing was renewed; absent for other signals.
   */
  renewedClaims?: WorkItemClaim[];
  /** A work item the signal created or joined, if known at return time. */
  correlatedWorkItemId?: WorkItemId;
}

/**
 * Input of `meridian_ask_question`.
 *
 * @experimental
 */
export interface McpAskQuestionInput {
  subject: QuestionSubject;
  criterionIds?: CriterionId[];
  question: string;
  context?: string;
  /** Two to four, with distinct ids. */
  options: QuestionOption[];
  /** One of the option ids. */
  recommendedOptionId?: string;
  recommendationReason?: string;
  addressees?: string[];
  idempotencyKey?: string;
}

/**
 * Input of `meridian_answer_question`. Meant for a view the person clicks
 * in, not for the model (MCP-SPEC.md §5.7).
 *
 * @experimental
 */
export interface McpAnswerQuestionInput {
  questionId: QuestionId;
  response: QuestionResponse;
  idempotencyKey?: string;
}

/**
 * Input of `meridian_withdraw_question`.
 *
 * @experimental
 */
export interface McpWithdrawQuestionInput {
  questionId: QuestionId;
}

/**
 * Input of `meridian_start_thread`.
 *
 * @experimental
 */
export interface McpStartThreadInput {
  subject: ThreadSubject;
  title: string;
  /** The first message. */
  body: string;
  idempotencyKey?: string;
}

/**
 * Input of `meridian_post_message`.
 *
 * @experimental
 */
export interface McpPostMessageInput {
  threadId: ThreadId;
  body: string;
  /** A message in the same thread. */
  replyTo?: MessageNumber;
  idempotencyKey?: string;
}

/**
 * Output of `meridian_start_thread` and `meridian_post_message`.
 *
 * @experimental
 */
export interface McpMessageOutput {
  thread: Thread;
  message: Message;
  /** The message is conversation content (MCP-SPEC.md §6). */
  trust: ContentTrust;
}

/**
 * Input of `meridian_share_file`. With `content`, the file is posted by
 * the call; without it, the call returns a one-time upload.
 *
 * @experimental
 */
export interface McpShareFileInput {
  threadId: ThreadId;
  name: string;
  mediaType: string;
  /** Required without `content`. */
  sizeBytes?: number;
  /** Small files only; servers cap it. */
  content?: { encoding: "utf8" | "base64"; data: string };
  /** Text of the message that carries the file. */
  body?: string;
  replyTo?: MessageNumber;
  idempotencyKey?: string;
}

/**
 * Output of `meridian_share_file`. `upload_required` means nothing is
 * posted until the upload completes.
 *
 * @experimental
 */
export type McpShareFileOutput =
  | { outcome: "posted"; message: Message; trust: ContentTrust }
  | { outcome: "upload_required"; upload: FileUpload };

/**
 * Input of `meridian_remove_content`.
 *
 * @experimental
 */
export interface McpRemoveContentInput {
  target:
    | { kind: "message"; message: MessageNumber }
    | { kind: "file"; fileId: SharedFileId };
  reason?: string;
}

/**
 * Output of `meridian_remove_content`: the message as it now stands. For a
 * file, the message that carried it.
 *
 * @experimental
 */
export interface McpRemoveContentOutput {
  message: Message;
  /** The message is conversation content (MCP-SPEC.md §6). */
  trust: ContentTrust;
}

/**
 * Output of the proposal-creating tools.
 *
 * @experimental
 */
export interface McpProposeOutput<P> {
  proposal: P;
  handoff?: McpHumanGateHandoff;
}

// -----------------------------------------------------------------------
// Tool maps
// -----------------------------------------------------------------------

/**
 * Input shape of each tool.
 *
 * @experimental
 */
export interface McpToolInputs {
  meridian_inbox: McpInboxInput;
  meridian_list_work_items: McpListWorkItemsInput;
  meridian_get_work_item: McpGetWorkItemInput;
  meridian_search: McpSearchInput;
  meridian_get_spec: McpGetSpecInput;
  meridian_get_taxonomy: McpGetTaxonomyInput;
  meridian_get_domain: McpGetDomainInput;
  meridian_get_proposal: McpGetProposalInput;
  meridian_get_trace: McpGetTraceInput;
  meridian_create_work_item: McpCreateWorkItemInput;
  meridian_transition_work_item: McpTransitionWorkItemInput;
  meridian_claim_work_item: McpClaimWorkItemInput;
  meridian_renew_claim: McpRenewClaimInput;
  meridian_release_work_item: McpReleaseWorkItemInput;
  meridian_link_artifact: McpLinkArtifactInput;
  meridian_declare_impacts: McpDeclareImpactsInput;
  meridian_propose_spec_change: McpProposeSpecChangeInput;
  meridian_propose_taxonomy_change: McpProposeTaxonomyChangeInput;
  meridian_withdraw_proposal: McpWithdrawProposalInput;
  meridian_emit_feedback: McpEmitFeedbackInput;
  meridian_get_question: McpGetQuestionInput;
  meridian_list_threads: McpListThreadsInput;
  meridian_read_thread: McpReadThreadInput;
  meridian_get_file: McpGetFileInput;
  meridian_ask_question: McpAskQuestionInput;
  meridian_answer_question: McpAnswerQuestionInput;
  meridian_withdraw_question: McpWithdrawQuestionInput;
  meridian_start_thread: McpStartThreadInput;
  meridian_post_message: McpPostMessageInput;
  meridian_share_file: McpShareFileInput;
  meridian_remove_content: McpRemoveContentInput;
}

/**
 * Output shape of each tool, returned as `structuredContent`.
 *
 * @experimental
 */
export interface McpToolOutputs {
  meridian_inbox: McpInboxOutput;
  meridian_list_work_items: McpListWorkItemsOutput;
  meridian_get_work_item: McpWorkItemContext;
  meridian_search: McpSearchOutput;
  meridian_get_spec: McpGetSpecOutput;
  meridian_get_taxonomy: McpGetTaxonomyOutput;
  meridian_get_domain: McpDomainView;
  meridian_get_proposal: McpProposalView;
  meridian_get_trace: McpGetTraceOutput;
  meridian_create_work_item: McpWorkItemOutput;
  meridian_transition_work_item: McpTransitionOutput;
  meridian_claim_work_item: McpClaimOutput;
  meridian_renew_claim: McpClaimOutput;
  meridian_release_work_item: McpWorkItemOutput;
  meridian_link_artifact: McpWorkItemOutput;
  meridian_declare_impacts: McpDeclareImpactsOutput;
  meridian_propose_spec_change: McpProposeOutput<SpecChangeProposal>;
  meridian_propose_taxonomy_change: McpProposeOutput<TaxonomyChangeProposal>;
  meridian_withdraw_proposal: McpProposalView;
  meridian_emit_feedback: McpEmitFeedbackOutput;
  meridian_get_question: McpQuestionOutput;
  meridian_list_threads: McpListThreadsOutput;
  meridian_read_thread: McpReadThreadOutput;
  meridian_get_file: McpGetFileOutput;
  meridian_ask_question: McpQuestionOutput;
  meridian_answer_question: McpQuestionOutput;
  meridian_withdraw_question: McpQuestionOutput;
  meridian_start_thread: McpMessageOutput;
  meridian_post_message: McpMessageOutput;
  meridian_share_file: McpShareFileOutput;
  meridian_remove_content: McpRemoveContentOutput;
}

/**
 * Required tier of each tool (MCP-SPEC.md §5).
 *
 * @experimental
 */
export type McpToolTier<N extends McpToolName> = N extends McpReadToolName
  ? "read"
  : "propose";

/**
 * Error payload of a failed tool call, as `structuredContent`.
 *
 * @experimental
 */
export interface McpToolErrorResult {
  error: McpToolError;
}
