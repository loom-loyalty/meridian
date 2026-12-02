# Meridian Work Item Schema Specification

**Version:** 1.0.0-draft.4
**Status:** Draft
**Date:** December 2026
**License:** CC BY 4.0

> Meridian is the protocol for systems where agents operate, humans steward, and costs are visible in real time. It defines the wire format, runtime primitives, feedback contract, and skill declaration that let mixed agent-and-human organizations run lean — small teams of stewards setting direction and gating decisions, while domain agents handle operational work within visible budgets.

This document defines the Meridian work item schema: the four built-in work item types (initiative, epic, story, task) and the taxonomy-defined delivery ladder (default: program, project, epic, story, task), the two cost estimates (cost-to-build + cost-of-not-building) denominated in USD, the required field set, and the lifecycle. Work items are an operating pattern; see the [`README.md`](README.md) in this directory for the core/patterns boundary.

---

## 1. Purpose

This specification defines the work item schema for Meridian systems. Work items are the units of work that flow through the system: programs, projects, epics, stories, and tasks (and initiatives, from the original vocabulary). Every work item carries two cost estimates in real dollars, enabling automated prioritization.

---

## 2. Work item types

Meridian defines four built-in work item types (`WorkItemType`), unchanged since draft.1:

- **Initiative** — a high-level goal or long-running body of work, single-domain or cross-domain. "Reduce infrastructure costs by 20%." "Modernize partner onboarding."
- **Epic** — a domain-scoped body of work. An initiative may produce epics in multiple domains.
- **Story** — a unit of deliverable work within an epic. Stories are what agents and humans pull from the board.
- **Task** — a sub-unit of a story. Typically a single action: write a migration, run a test, review a change.

The **delivery ladder** is taxonomy data (§2.2), not this list. The default ladder in [`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md) is:

```
program > project > epic > story > task
```

- **Program** — a long-running, outcome-level body of work that groups projects.
- **Project** — a bounded effort within a program, with a defined outcome and end, that groups epics.

`program` and `project` are taxonomy types that map to the built-in `initiative`. Existing initiative → epic → story → task trees remain valid; no migration is required.

### 2.1 Parent and lineage

A work item's place on the ladder is its containment parent, `parentId` (for example, the epic a story belongs to). This is distinct from `lineage`, which records what spawned the item (a feedback signal, an insight, or another work item) and may point outside the ladder. Both are optional.

### 2.2 Taxonomy-defined ladders

The ladder is data, not a fixed hierarchy. Adopters of [`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md) define their delivery types and ladder in their taxonomy and may rename, add, or remove rungs. A domain may also have its own ladder in place of the tenant default (KNOWLEDGE-SPEC.md §6). Work items are then knowledge nodes of delivery types: the work item `id` is also its node id, and the graph relates work to the capabilities, processes, and specs it affects.

Each tenant-defined delivery type maps to the nearest built-in `WorkItemType`. A work item of such a type carries the built-in value in `type` and the tenant type in `typeId`, so gates (`GateConfig.workItemType`) and priority engines written against the built-in values keep working.

---

## 3. Required fields

Every work item must carry:

**Two cost estimates.** This is the defining characteristic of Meridian work items.

- `costToBuild` — what it costs to do this work. Denominated in USD. Broken down into: tokens, compute, human hours, and any other measurable cost.
- `costOfNotBuilding` — what it costs to NOT do this work. Denominated in USD. Broken down into: revenue impact, risk exposure, and debt accumulation.

Both are real dollar values, not story points, t-shirt sizes, or Fibonacci numbers. Estimates may be rough, but they must be expressed in dollars so implementations can compare heterogeneous work items (see [`PRIORITY-ENGINE-SPEC.md`](PRIORITY-ENGINE-SPEC.md) for the data contract Meridian adopters converge on).

**Domain assignment.** Which domain(s) this work belongs to.

**Source.** Who or what created this work item: `human`, `agent`, or `feedback` (created automatically by the feedback processing system).

**Confidence.** A score between 0.0 and 1.0 indicating how confident the system is in the cost estimates. Low-confidence work items may require human review before entering the active queue.

**Lineage.** What feedback signal, insight, or parent work item spawned this one. Lineage enables tracing from a deployed index back to the hot query that triggered the story.

**Status.** Current state in the pipeline: `proposed`, `researching`, `ready`, `in_progress`, `in_review`, `approved`, `deploying`, `validating`, `done`, `cancelled`.

The following fields are optional and `@experimental`:

- `parentId` — containment parent on the ladder (§2.1).
- `typeId` — tenant taxonomy type, when it differs from the built-in `type` (§2.2).
- `specImpact` — the specs and sections this item is expected to change. See [`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md) §7.
- `claim` — the agent working the item, under a lease (§8.1).
- `links` — external evidence such as pull requests and CI runs (§8.2).
- `criteriaWaivers` — steward exceptions to the spec-first rule or the verification rule for `done` (§7.1).

---

## 4. Priority scoring

Meridian does not prescribe a specific priority formula. It prescribes the data that must be present for any priority system to work: the two cost estimates, confidence, domain, and lineage. See [`PRIORITY-ENGINE-SPEC.md`](PRIORITY-ENGINE-SPEC.md) for the normative data contracts Meridian adopters share (escalation mechanism, query protocol, weight-profile shape) and for the Loom reference formula that ships in [`@loom-loyalty/meridian-priority-reference`](../../packages/priority-reference/). Other implementations may use the reference, override its weights via `WeightProfile`, or implement their own engine entirely.

The recommended approach is a WSJF-inspired formula:

```
Priority = (costOfNotBuilding + timeCriticality + riskReduction) × confidence / costToBuild
```

Where `timeCriticality` increases as items age in the queue (cost of delay accumulates over time). Implementations define their own scoring logic using these inputs.

---

## 5. Cost estimate structure

```typescript
interface CostEstimate {
  amountUsd: number;
  breakdown?: {
    tokens?: number; // estimated token cost
    compute?: number; // estimated compute cost
    humanHours?: number; // estimated human time cost
    revenueImpact?: number; // revenue at risk (costOfNotBuilding)
    riskExposure?: number; // probability × impact (costOfNotBuilding)
    debtAccumulation?: number; // ongoing cost if deferred (costOfNotBuilding)
  };
  basis?: string; // human-readable explanation of methodology
  providedBy?: DomainId; // domain accountable for this estimate
  estimatorAgentId?: AgentId; // specific agent that produced the estimate
  estimatedAt?: Timestamp; // when the estimate was produced
}
```

The `basis` field is important for auditability. "Estimated from similar past stories" or "Calculated from current query cost × projected traffic" gives humans and the compound learning layer context for how reliable the estimate is.

The `providedBy`, `estimatorAgentId`, and `estimatedAt` fields support the detector/estimator handoff (§6) and compound learning:

- `providedBy` — the domain accountable for the estimate. On `costOfNotBuilding` this is typically the detecting domain (the domain that observes the impact of not building). On `costToBuild` this is typically the executing domain (the domain that will bear the work). The two cost estimates on a single work item often carry different `providedBy` values.
- `estimatorAgentId` — the specific agent or reviewer that produced the estimate. Lets systems weight estimates by the estimator's historical accuracy.
- `estimatedAt` — lets downstream consumers detect stale estimates and trigger re-estimation when underlying conditions change.

When an estimate is revised during the work item lifecycle, implementations MAY overwrite the existing `CostEstimate` or retain prior estimates via observability logs. The spec does not mandate a revision history on the work item itself.

---

## 6. Cross-domain cost estimation (detector/estimator handoff)

Meridian separates the **detector** (the agent or human that notices a problem) from the **estimator** (the agent or human that knows what the work costs to build). An infrastructure monitoring agent can estimate the cost of NOT fixing a hot query — that's its observation surface. It cannot estimate the engineering cost of the migration; that's engineering-domain information.

The work item lifecycle encodes this handoff:

- **`proposed`** — the detector creates the work item and populates `costOfNotBuilding` (and any domain-local context it has). `costToBuild` is typically unestimated at this stage. When unestimated, set `costToBuild.amountUsd` to `0` and `costToBuild.basis` to a string starting with `"unestimated"` (e.g. `"unestimated — engineering to provide"`), so the reason is auditable. Status is the normative signal, not the basis string: **priority engines MUST exclude work items in `proposed` status from priority queries**, since their `costToBuild` is not yet trustworthy.
- **`researching`** — the executing domain (engineering, design, security, etc.) takes the work item and estimates `costToBuild` with a substantive `basis` string. The work item may cross multiple domains during this phase if the work is complex.
- **`ready`** — both costs are populated with real estimates and real basis strings. Priority engines consider the item from this status forward.
- **`in_progress` onward** — implementation, review, deploy, validation.

Work items may be enhanced at any point during their lifecycle — with a new `CompetingContext`, with a revised cost estimate, with additional risk notes — not just during `researching`. The `lineage` field tracks enhancement chains when one work item supersedes another.

A work item that never finds an estimator can stay in `proposed` indefinitely or transition to `cancelled`; the spec does not set a timeout.

---

## 7. Work item lifecycle

Work items move through statuses. Transitions are driven by agents, humans, or the feedback system:

```
proposed → researching → ready → in_progress → in_review → approved → deploying → validating → done
                                                                                            ↗
                                                                               cancelled ←──┘
```

Not every work item passes through every status. A simple task may go directly from `ready` to `in_progress` to `done`. A program or initiative may spend weeks in `researching`.

The `in_review` status triggers graduated enforcement: mechanical checks first, then agent review, then human gates (as defined in the Feedback Processing Spec).

For adopters of [`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md), progress and completion also produce spec change proposals against the specs the item affected. Those proposals are gated separately, by the domain that owns each spec, and an accepted proposal records the work item as the cause of the new spec revision.

### 7.1 Work judged by criteria (experimental)

For adopters of acceptance criteria (KNOWLEDGE-SPEC.md §5.3) and delivery records ([`DELIVERY-SPEC.md`](DELIVERY-SPEC.md)), two rules bind the lifecycle. Both apply only where they are opted into, so the lifecycle above is unchanged for everyone else.

- **Starting.** In a domain that sets `Domain.specFirst`, a covered item MUST NOT enter `in_progress` until it declares a `satisfy` impact on criteria that exist at a spec's head (KNOWLEDGE-SPEC.md §7.4).
- **Finishing.** An item that declares a `satisfy` impact MUST NOT move to `done` until every criterion it names is passing for a build that contains the item, or a deployment of one (DELIVERY-SPEC.md §6). Once the item is `in_progress`, a criterion it declared can be dropped only with a steward's waiver. `validating` is where such an item waits for its verification runs.

A steward MAY waive either rule for one item, with a reason. Waivers are recorded on the item in `criteriaWaivers` (`CriteriaWaiver`), by the runtime, from a human steward's decision. Agents never record them.

Links (§8.2) remain evidence for reviewers. What counts toward `done` is a `VerificationRun` the runtime recorded from the system that ran the check, not a link an agent attached.

---

## 8. Claims and links (experimental)

### 8.1 Claims

Participants "can pull work" ([`DOMAIN-SPEC.md`](DOMAIN-SPEC.md) §4). A claim is how an agent says it has pulled an item, so two agents do not work it at once.

A `WorkItemClaim` records the `agentId` holding it, the human it acts for (`onBehalfOf`), `claimedAt`, and `leaseExpiresAt`. Claims are leases:

- At most one unexpired claim exists per item. An expired claim is the same as none, and another agent may then claim the item.
- Only a participant of one of the item's domains may claim it. Escalated and circuit-broken items ([`PRIORITY-ENGINE-SPEC.md`](PRIORITY-ENGINE-SPEC.md) §3, §4) and items in `done` or `cancelled` cannot be claimed.
- The holder keeps the lease by renewing it, explicitly or with a heartbeat. A holder that stops heartbeating loses the claim when the lease expires.
- Claiming does not change status. An applied transition to `done` or `cancelled` ends the claim.
- While a claim is held, only the holder moves the item's status. Stewards MAY break a claim through the implementation's own tools.

Cost the holder reports against the item (`Cost.attributedTo`) is actual cost to build, attributed to the domain where the work is performed (DOMAIN-SPEC.md §6).

### 8.2 Links

`links` lists `WorkItemLink`s: a `kind` (`pull_request`, `branch`, `ci_run`, `session`, or `other`), a `url`, an optional `title`, and who added it and when. Links are evidence for reviewers, not gate outcomes: a CI run linked here is not a `mechanical` pass until the runtime records a `QualitySignal` for it.

The [MCP binding](MCP-SPEC.md) exposes claims and links to externally hosted agents (§5.2 there) and describes how CI, automated review, and pull request approval map onto the enforcement tiers (§5.4 there).

---

_Draft document. Comments welcome via pull request._
