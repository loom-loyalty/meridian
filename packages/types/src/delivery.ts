/**
 * Delivery record types.
 *
 * Builds, deployments, and verification runs: the records that tie an
 * acceptance criterion in a spec revision to the product that shipped and
 * to the evidence that it conforms. See specs/patterns/DELIVERY-SPEC.md.
 *
 * @experimental - all types in this module
 */

import type { Timestamp, WorkItemId } from "./primitives.js";
import type {
  AcceptanceCriterion,
  Attribution,
  ChangeProposalId,
  CriterionId,
  KnowledgeNodeId,
  ProposalEvidence,
  SpecId,
  SpecRevisionId,
} from "./knowledge.js";

// -----------------------------------------------------------------------
// Identifiers
// -----------------------------------------------------------------------

/**
 * Identifier for a build record. Unique within a tenant.
 *
 * @experimental
 */
export type BuildId = string;

/**
 * Identifier for a deployment record. Unique within a tenant.
 *
 * @experimental
 */
export type DeploymentId = string;

/**
 * Identifier for a verification run. Unique within a tenant.
 *
 * @experimental
 */
export type VerificationRunId = string;

// -----------------------------------------------------------------------
// Shared shapes
// -----------------------------------------------------------------------

/**
 * Where a delivery record came from. Delivery records are written by the
 * runtime from the system that produced the fact (a CI system, a deploy
 * pipeline, a monitor), never from the word of the agent whose work the
 * record describes (DELIVERY-SPEC.md §8).
 *
 * @experimental
 */
export interface DeliveryOrigin {
  /** The source system, e.g. `"github-actions"`, `"wrangler"`, `"synthetic-monitor"`. */
  system: string;
  /** Link to the run, release, or check in the source system. */
  url?: string;
  /** The runtime integration that recorded it. `kind` is `"system"`. */
  recordedBy: Attribution;
}

/**
 * One spec at one revision.
 *
 * @experimental
 */
export interface SpecRevisionRef {
  specId: SpecId;
  revisionId: SpecRevisionId;
}

// -----------------------------------------------------------------------
// Builds
// -----------------------------------------------------------------------

/**
 * The source a build was produced from.
 *
 * @experimental
 */
export interface BuildSource {
  /** Repository, as a URL or an implementation-defined name. */
  repository: string;
  /** Full commit id. */
  commit: string;
  /** Branch or tag the commit was built from, when known. */
  ref?: string;
}

/**
 * One output of a build, pinned by content digest.
 *
 * @experimental
 */
export interface BuildArtifact {
  name: string;
  /** Content digest with its algorithm, e.g. `"sha256:9f86d0…"`. */
  digest: string;
  /** Where the artifact is stored, when it is addressable. */
  uri?: string;
}

/**
 * An immutable record of one build: the commit it came from, the
 * artifacts it produced, the spec revisions it was built to satisfy, and
 * the work that went into it. See DELIVERY-SPEC.md §3.
 *
 * @experimental
 */
export interface Build {
  id: BuildId;
  tenantId?: string;
  source: BuildSource;
  artifacts: BuildArtifact[];
  /** The spec revisions this build was produced against. */
  specRevisions: SpecRevisionRef[];
  /**
   * The build this one follows: the build `workItemIds` is counted
   * against. Omitted for the first build of a product. The full set of
   * work behind a build is its own `workItemIds` plus those of every build
   * reached through this field (DELIVERY-SPEC.md §3).
   */
  previousBuildId?: BuildId;
  /**
   * Work items whose changes are in this build and were not in
   * `previousBuildId`. With no `previousBuildId`, all the work in it.
   */
  workItemIds: WorkItemId[];
  /**
   * Who wrote the changes in this build. For agents, `model` records
   * which model generated them.
   */
  producedBy?: Attribution[];
  /**
   * Set when this build was regenerated from the same spec revisions as
   * an earlier build, rather than produced by new work.
   */
  regeneratedFrom?: BuildId;
  origin: DeliveryOrigin;
  createdAt: Timestamp;
}

// -----------------------------------------------------------------------
// Deployments
// -----------------------------------------------------------------------

/**
 * The infrastructure a deployment ran on, as far as it is known.
 *
 * @experimental
 */
export interface DeploymentInfrastructure {
  /** Revision of the infrastructure definition, e.g. a commit of infrastructure code. */
  revision?: string;
  /** Revisions of the infrastructure specs in force at deployment. */
  specRevisions?: SpecRevisionRef[];
  /** Knowledge nodes for the resources the deployment uses. */
  resourceNodeIds?: KnowledgeNodeId[];
}

/**
 * An immutable record of one attempt to put a build into an environment.
 * See DELIVERY-SPEC.md §4.
 *
 * @experimental
 */
export interface Deployment {
  id: DeploymentId;
  tenantId?: string;
  buildId: BuildId;
  /** The knowledge node for the environment deployed to. */
  environmentNodeId: KnowledgeNodeId;
  /**
   * Knowledge nodes for what was deployed: applications, components, or
   * whatever the tenant's taxonomy models. These are what a trace starts
   * from when someone asks why a running thing exists.
   */
  nodeIds: KnowledgeNodeId[];
  infrastructure?: DeploymentInfrastructure;
  outcome: "succeeded" | "failed";
  /**
   * The deployment this one replaced for the same nodes in the same
   * environment. A rollback is a new deployment of an older build.
   */
  supersedes?: DeploymentId;
  origin: DeliveryOrigin;
  deployedAt: Timestamp;
}

// -----------------------------------------------------------------------
// Verification
// -----------------------------------------------------------------------

/**
 * When a criterion was checked: against a build before it is deployed,
 * against a deployment as it goes out, or against a live deployment
 * afterwards.
 *
 * @experimental
 */
export type VerificationPhase = "build" | "deployment" | "production";

/**
 * Outcome of a verification run. `error` means the check could not
 * decide (it crashed, timed out, or lacked data); it is neither a pass
 * nor a fail.
 *
 * @experimental
 */
export type VerificationResult = "pass" | "fail" | "error";

/**
 * What a verification run checked.
 *
 * @experimental
 */
export type VerificationSubject =
  | { kind: "build"; buildId: BuildId }
  | { kind: "deployment"; deploymentId: DeploymentId };

/**
 * An immutable record of one check of one criterion against one build or
 * deployment. See DELIVERY-SPEC.md §5.
 *
 * @experimental
 */
export interface VerificationRun {
  id: VerificationRunId;
  tenantId?: string;
  specId: SpecId;
  criterionId: CriterionId;
  /** The revision whose text of the criterion was checked. */
  revisionId: SpecRevisionId;
  /** `contentHash` of the criterion as checked. */
  criterionContentHash?: string;
  subject: VerificationSubject;
  phase: VerificationPhase;
  result: VerificationResult;
  /** For `objective` criteria: the value measured. */
  measured?: number;
  summary?: string;
  evidence?: ProposalEvidence[];
  origin: DeliveryOrigin;
  ranAt: Timestamp;
}

/**
 * Where a criterion stands for one build or deployment
 * (DELIVERY-SPEC.md §5.3).
 *
 * - `unverified`: no run has checked it.
 * - `passing`: the latest deciding run passed, against the current text.
 * - `failing`: the latest deciding run failed, against the current text.
 * - `stale`: the latest deciding run checked text that has since changed.
 *
 * @experimental
 */
export type CriterionStanding = "unverified" | "passing" | "failing" | "stale";

// -----------------------------------------------------------------------
// Trace
// -----------------------------------------------------------------------

/**
 * Where a trace starts. Any one of these reaches all the others
 * (DELIVERY-SPEC.md §7).
 *
 * @experimental
 */
export type DeliveryTraceQuery =
  | { from: "criterion"; specId: SpecId; criterionId: CriterionId }
  | { from: "work_item"; workItemId: WorkItemId }
  | { from: "build"; buildId: BuildId }
  | { from: "deployment"; deploymentId: DeploymentId }
  | { from: "node"; nodeId: KnowledgeNodeId };

/**
 * Where one criterion stands for one build or deployment on a trace.
 *
 * @experimental
 */
export interface TracedStanding {
  /** The build or deployment `standing` is for. */
  subject: VerificationSubject;
  standing: CriterionStanding;
  /** The run `standing` was derived from, if any. */
  latestRunId?: VerificationRunId;
}

/**
 * One criterion on a trace, with where it stands for each build and
 * deployment on the trace.
 *
 * @experimental
 */
export interface TracedCriterion {
  specId: SpecId;
  /** The revision `criterion` is read from: the spec's head. */
  revisionId: SpecRevisionId;
  criterion: AcceptanceCriterion;
  /**
   * One entry per build and deployment on the trace that the caller can
   * read, including those where the criterion is `unverified`. Empty when
   * the trace reaches no build or deployment.
   */
  standings: TracedStanding[];
}

/**
 * The chain from criteria to shipped product and back: what was promised,
 * the proposals and work that promised and built it, the builds and
 * deployments that carry it, and the runs that checked it.
 *
 * @experimental
 */
export interface DeliveryTrace {
  query: DeliveryTraceQuery;
  criteria: TracedCriterion[];
  /** Accepted proposals that added or last changed the criteria: the why. */
  proposalIds: ChangeProposalId[];
  workItemIds: WorkItemId[];
  builds: Build[];
  deployments: Deployment[];
  runs: VerificationRun[];
}
