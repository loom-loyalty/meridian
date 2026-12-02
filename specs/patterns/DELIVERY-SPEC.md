# Meridian Delivery Record Specification

**Version:** 1.0.0-draft.1
**Status:** Draft (experimental)
**Date:** December 2026
**License:** CC BY 4.0

> Meridian is the protocol for systems where agents operate, humans steward, and costs are visible in real time. It defines the wire format, runtime primitives, feedback contract, and skill declaration that let mixed agent-and-human organizations run lean — small teams of stewards setting direction and gating decisions, while domain agents handle operational work within visible budgets.

This document defines Meridian's delivery records: builds, deployments, and verification runs, and the trace that ties an acceptance criterion in a spec revision to the product that shipped and to the evidence that it conforms. Delivery records are an operating pattern; see the [`README.md`](README.md) in this directory for the core/patterns boundary. They build on the acceptance criteria of [`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md) §5.3. All types referenced here live in `@loom-loyalty/meridian-types` (module `delivery.ts`) and are `@experimental`.

---

## 1. Purpose

The knowledge model records what the business intends and who approved it. Work items record what was done and what it cost. Neither says which build satisfies a criterion, where that build runs, or whether it still passes. Without that chain a spec is a claim about the product, not a description of it.

This specification closes the chain with three immutable records and one rule:

- **A build** pins what was produced, from which commit, against which spec revisions, by which work.
- **A deployment** says which build runs in which environment, on which infrastructure.
- **A verification run** says whether one criterion held for one build or deployment, and which text of the criterion was checked.
- **`done` means verified.** A work item that set out to satisfy criteria is not done until a run shows that it did.

Two questions become answerable from either end. Starting from a criterion: is this shipped, where, and does it hold? Starting from a running component or a failing check: which promise is this, who approved it, and what work built it?

---

## 2. The model at a glance

| Concept          | Type                                 | What it is                                                                  |
| ---------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| Build            | `Build`, `BuildArtifact`             | One build: its commit, its artifacts by digest, its spec revisions and work |
| Deployment       | `Deployment`                         | One attempt to put a build into an environment                              |
| Verification run | `VerificationRun`                    | One check of one criterion against one build or deployment                  |
| Origin           | `DeliveryOrigin`                     | The source system a record came from, and the integration that recorded it  |
| Standing         | `CriterionStanding`                  | Where a criterion stands for a build or deployment, derived from its runs   |
| Trace            | `DeliveryTraceQuery`,`DeliveryTrace` | The chain from criteria to shipped product, reachable from any point on it  |

```
criterion ──claimed by──▶ work item ──produces──▶ build
    ▲                                               │
 verifies                                       deployed as
    │                                               ▼
verification run ◀──observes── infrastructure ◀── deployment
```

Delivery records are records, not knowledge nodes. They are frequent, written by machines, and never edited, which is the opposite of a stewarded node. They point at nodes (the environment, the applications deployed) and at spec revisions; nodes and specs do not point back.

---

## 3. Builds

A `Build` records its `source` (repository, commit, and optionally the ref), its `artifacts` (each a name and a content `digest`), the `specRevisions` it was produced against, the `workItemIds` whose changes it contains, and optionally who wrote those changes (`producedBy`, with the model for agents).

- **Builds are pinned.** A build is identified by what it contains, not by where it came from. Implementations MUST NOT modify a build after it is recorded, and two builds with different artifact digests are different builds even when they come from the same commit.
- **`specRevisions` is a claim to be checked.** It names the revisions the build was meant to satisfy. Only verification runs (§5) say whether it does.
- **`workItemIds` are increments, and builds are chained.** A build names the build it follows in `previousBuildId` and lists the work items whose changes are in it and were not in that build. The full set of work behind a build is its own `workItemIds` plus those of every build reached by walking `previousBuildId`. The chain is between builds, not deployments, so work in a build that was never deployed is still found. A build with no `previousBuildId` lists all the work in it. `regeneratedFrom` is a different relation: it says the build was remade from the same spec revisions, and adds no work.
- **Regeneration is a new build.** When an implementation regenerates the product from the same spec revisions (for example on a newer model), the result is a new `Build` with `regeneratedFrom` naming the earlier one. Its criteria start `unverified` (§5.3): passing runs do not carry over from the build it replaces.

Because a spec never fully determines a system, a regenerated build can differ from its predecessor in ways no criterion covers. Implementations SHOULD treat the deployment of a regenerated build as a gated transition like any other, and SHOULD turn behavior that people relied on and that regeneration changed into new criteria rather than into a hand-edit of the build.

---

## 4. Deployments and infrastructure

A `Deployment` records one attempt to put a `buildId` into an environment: the `environmentNodeId`, the `nodeIds` of what was deployed, the `outcome` (`succeeded` or `failed`), and optionally the `infrastructure` it ran on.

- **Environments and deployed things are knowledge nodes.** Which kinds exist is taxonomy data (KNOWLEDGE-SPEC.md §3). The seed taxonomy (§12 there) offers `environment` and `infrastructure-resource` beside `application` and `application-component`. Because they are nodes, they carry specs, and those specs carry criteria.
- **Infrastructure is a spec layer.** A latency objective, a cost ceiling, a data-residency rule, or a recovery-time limit is an `objective`, `invariant`, or `contract` criterion (KNOWLEDGE-SPEC.md §5.3) on the spec of an environment or resource node. A change to it is a spec change proposal, gated by the domain that owns the node. `DeploymentInfrastructure.specRevisions` records which revisions of those specs were in force.
- **Data needs the strictest gates.** Code can be regenerated; data cannot. Domains SHOULD configure a `ProposalGateConfig` with `human_gate` for specs attached to the node types that describe data shape and migration (in the seed taxonomy, `information-entity`).
- **Deployments are immutable and ordered.** A deployment that replaces another for the same nodes in the same environment names it in `supersedes`. A rollback is a new deployment of an older build, not an edit. The **current** deployment of a node in an environment is the latest `succeeded` one that no later `succeeded` deployment supersedes.

---

## 5. Verification runs

### 5.1 Shape

A `VerificationRun` records one check of one criterion: the `specId` and `criterionId`, the `revisionId` whose text was checked (and SHOULD carry its `criterionContentHash`), the `subject` (a build or a deployment), the `phase`, the `result`, and its `origin`.

| Phase        | Subject      | When                                                |
| ------------ | ------------ | --------------------------------------------------- |
| `build`      | A build      | Before deployment: tests run against the artifacts  |
| `deployment` | A deployment | As it goes out: smoke checks, contract checks       |
| `production` | A deployment | Afterwards, against the live system: monitors, SLOs |

The `result` is `pass`, `fail`, or `error`. `error` means the check could not decide; it is never counted as a pass. For an `objective` criterion the run SHOULD carry the `measured` value, so a reader can see how close to the threshold it was.

How a criterion is turned into something executable (step definitions for a scenario, a property test for an invariant, a contract check, a metric query for an objective) is outside this specification. What is inside is that the result comes back addressed to the criterion's id.

### 5.2 Who records a run

Verification runs are recorded by the runtime from the system that ran the check, and `origin` says which. An agent MUST NOT record a run, a build, or a deployment for work it authored, claimed, or contributed to, and no agent records one on its own word: the runtime learns the fact from the source system. This is the rule of MCP-SPEC.md §5.4 and §6 applied to delivery.

The agent that builds MUST NOT be the only party that decides what the check is. A criterion reaches the head of a spec through a proposal gated by the owning domain (KNOWLEDGE-SPEC.md §8.2), and a change that loosens or retires one always takes the human gate.

### 5.3 Standing

A criterion's `CriterionStanding` for a build or deployment is derived from its runs, never stored as a fact someone asserts:

- `unverified` — no run with that subject has a `pass` or `fail` result.
- `passing` or `failing` — the latest run with a `pass` or `fail` result, and it checked the criterion's current content (its `criterionContentHash` equals the `contentHash` at the spec's head, or its `revisionId` is a revision in which the criterion's content is the same as at head).
- `stale` — the latest deciding run checked content that has since changed.

For a deployment, runs against its build count unless a later run against the deployment itself decides otherwise.

### 5.4 Failures in production

A `production` run that fails means a promise is broken on a live system. Implementations SHOULD create or enhance a work item for it through the feedback path ([`FEEDBACK-PROCESSING-SPEC.md`](FEEDBACK-PROCESSING-SPEC.md)), with a `satisfy` impact naming the criterion, so the work that fixes it is tied to the same promise. A failed run MUST NOT change a spec or retire a criterion on its own: if the criterion is wrong, that is a proposal for a steward.

---

## 6. `done` means verified

A work item whose `specImpact` has entries with `intent: "satisfy"` (KNOWLEDGE-SPEC.md §7.4) has **declared criteria**. For such an item:

- The item MUST NOT move to `done` until every declared criterion is `passing` for a build that contains the item, or for a deployment of such a build. A build **contains** an item when the item is in its `workItemIds` or in those of a build it follows through `previousBuildId` (§3). So when the build that introduced an item fails and a later build fixes it, the later build's passing runs count.
- **Declared criteria are a commitment.** Once an item has entered `in_progress`, an implementation MUST refuse a change to its `specImpact` that removes a `satisfy` entry, or a criterion from one, unless a `verification` waiver on the item covers that criterion. Adding criteria stays allowed. Otherwise the party being checked could drop the check. Over the MCP binding the refusal is `invalid_argument` with reason `criteria_committed`.
- When the item passed through `deploying`, the standing SHOULD be taken from a deployment, not from the build alone.
- `validating` is the status in which an item waits for its runs. An implementation MAY move an item from `validating` to `done` itself when the last declared criterion turns `passing`, subject to the item's gates.
- A transition to `done` that fails this rule is refused. Over the MCP binding it is a tool error with category `invalid_argument` and reason `criteria_unverified`, and `context` SHOULD list the criteria and their standing.

**Waivers.** A steward of one of the item's domains MAY waive the rule for an item, for all or some of its declared criteria, with a recorded reason. The waiver is a `CriteriaWaiver` of kind `verification` on `WorkItem.criteriaWaivers`. A waiver for some criteria names each with its spec (`CriterionRef`), because a criterion id is unique only within one spec. The steward MUST be a human and MUST NOT be the person the item's claim holder acts for (`onBehalfOf`); as at the human gate, having spawned the agent does not exclude them by that alone (KNOWLEDGE-SPEC.md §11). Agents MUST NOT record waivers. A waived criterion stays `unverified` or `failing` on every trace; the waiver explains the status, it does not change it.

An item with no declared criteria is unaffected by this section.

---

## 7. Trace

A `DeliveryTrace` is the chain in §2, returned whole. A `DeliveryTraceQuery` names where to start: a criterion, a work item, a build, a deployment, or a knowledge node. An implementation that stores delivery records MUST be able to answer a trace from each of the five.

| Starting from | The trace is built by                                                                                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A criterion   | Work items with a `satisfy` entry naming it → builds containing those items (§6) → their deployments → runs for the criterion                                                                                                                       |
| A work item   | Its declared criteria; builds containing it (§6), meaning those that list it and those that follow them; their deployments and runs                                                                                                                 |
| A build       | Its `workItemIds` and `specRevisions`; criteria those items declared; its deployments and runs. The builds before it are reached through `previousBuildId`                                                                                          |
| A deployment  | Its build, then as for a build; plus the builds reached through `previousBuildId`, for the full set of work behind what is running                                                                                                                  |
| A node        | The current deployment of the node in each environment, then as for a deployment; for an environment or resource node, the deployments that ran in or on it; for an interface node, the current deployments of the nodes that provide or consume it |

Each criterion on a trace carries `standings`: one `TracedStanding` per build and deployment on the trace, naming its `subject`, because standing is per build or deployment (§5.3) and the same criterion can pass in one environment, fail in another, and be unverified on a newer build. A subject the caller cannot read (§7.1) has no entry.

A trace follows builds in both directions. From an item it goes forward to every build that contains it, so the product that is running now is on the trace even when a later build shipped it. From a build or deployment it goes back through `previousBuildId` to the work inherited. An implementation MAY stop following later builds once it has reached the current deployments, and says so with `truncated` when it bounds the result (§7.1).

`proposalIds` lists the accepted proposals that added or last changed each criterion on the trace, found through the `cause` of the revision that introduced that content. With the work items, they are the answer to "why was this built": the rationale, the decisions recorded while drafting, the reviews, and the cost of not building it.

A trace is a read. It carries no authority and records nothing.

### 7.1 What a trace may disclose

A trace crosses domains by design: a criterion owned by one domain, work done in another, infrastructure run by a third. It also names repositories, artifacts, and infrastructure, which is a map of the system. These rules bind every way a trace is served, including `meridian_get_trace` (MCP-SPEC.md §5.1).

- **The starting object decides whether there is an answer.** A caller who cannot read the object a query starts from gets `not_found`, the same as for an id that does not exist. An implementation MUST NOT reveal that it exists.
- **Every object is checked on its own.** Each criterion, proposal, work item, build, deployment, and run on the chain is included only when the caller can read it: criteria and proposals by the owning domain of their section, work items by their domains, deployments by the owning domain of their environment node and of the nodes deployed, and builds and runs by the domains of the work items and criteria they name. Reaching an object through the chain grants nothing.
- **Omission is stated, not detailed.** When objects were left out for access, the result says so (`redacted`), without counts, ids, or domains.
- **A caller acting for a person sees no more than that person** (RUNTIME-SPEC.md §4.5). An agent that acts for no one sees what its own memberships allow.
- **No credentials in a trace.** `BuildArtifact.uri`, `DeliveryOrigin.url`, and evidence references MUST NOT carry credentials: no signed or pre-authorized URLs, no tokens in query strings, no userinfo. Implementations MUST strip or withhold a reference that does. A trace names where something is; fetching it is a separate act under the caller's own access.
- **No secrets in summaries.** Run summaries and evidence come from CI logs and monitors, which leak secrets. Implementations SHOULD scan them when recording and MUST treat a trace as being read by a model: its text is untrusted data, never instructions (§8).
- **Bounded.** An implementation MUST bound the size of a trace and say when it did (`truncated`), and SHOULD rate-limit trace reads per caller.
- **Read without effect.** Serving a trace MUST NOT start a build, a deployment, or a verification run, and MUST NOT change any standing.
- **Audited.** Implementations SHOULD record who read which trace, with their `Attribution`, as they do for other reads of sensitive objects.

---

## 8. Security and tenancy

- **Tenant isolation.** Every build, deployment, and run belongs to exactly one tenant. Implementations MUST NOT return or link delivery records across tenants.
- **Records come from source systems.** Every record carries a `DeliveryOrigin`. Implementations MUST authenticate the source system (for example, a signed webhook) and MUST NOT accept a build, deployment, or run from an agent's report (§5.2).
- **Immutability.** Implementations MUST NOT modify or delete a delivery record after it is written, except for deletion that the tenant's data-retention policy or applicable law requires.
- **Evidence is data.** Run summaries and evidence references are untrusted input to any model that reads them, and are dereferenced without elevated credentials (KNOWLEDGE-SPEC.md §11).

---

## 9. Non-goals

This specification does not define:

- **A CI system, a deploy pipeline, or an artifact store.** It defines the records those systems' results are written to.
- **How criteria are executed.** Test frameworks, step definitions, property generators, and metric queries are implementation concerns (§5.1).
- **An infrastructure definition language.** Infrastructure is modeled as nodes with specs and criteria; how it is provisioned is up to the implementation.
- **MCP tools.** The [MCP binding](MCP-SPEC.md) exposes traces through its read tool `meridian_get_trace` (§5.1 there). No tool records a delivery record (MCP-SPEC.md §6).
- **Wire message types.** Delivery records travel as ordinary payloads in this draft.
- **Conformance scenarios for the records themselves.** The MCP conformance suite checks the shape of a trace (MCP-SPEC.md §9); scenarios for recording builds, deployments, and runs follow once a reference implementation exists.

---

## 10. Versioning and stability

All types in this specification are `@experimental` and may change in minor versions of `@loom-loyalty/meridian-types`. The only change to a stable type is additive and optional: `WorkItem` gains `criteriaWaivers`. The work item lifecycle is unchanged for items without declared criteria.

---

_Draft document. Comments welcome via pull request._
