# Meridian Knowledge Model Specification

**Version:** 1.0.0-draft.3
**Status:** Draft
**Date:** December 2026
**License:** CC BY 4.0

> Meridian is the protocol for systems where agents operate, humans steward, and costs are visible in real time. It defines the wire format, runtime primitives, feedback contract, and skill declaration that let mixed agent-and-human organizations run lean — small teams of stewards setting direction and gating decisions, while domain agents handle operational work within visible budgets.

This document defines the Meridian knowledge model: a tenant-defined, versioned taxonomy; a typed graph of business, architecture, and delivery nodes; living specs with immutable revisions and acceptance criteria; and the proposal flow by which specs change, whether finished work updates the specs it touched or a change to the spec starts the work. The knowledge model is an operating pattern; see the [`README.md`](README.md) in this directory for the core/patterns boundary. All types referenced here live in `@loom-loyalty/meridian-types` (module `knowledge.ts`) and are `@experimental`.

---

## 1. Purpose

Domains say who is accountable. Work items say what is being done and what it costs. Neither says what the business _is_: which capabilities it has, which processes realize them, which solutions and applications support those processes, and what information flows between them. Organizations keep that knowledge in wikis and slide decks that drift from reality the day after they are written.

This specification defines a knowledge base that stays current because work keeps it current. When a task completes, the agent that did it proposes changes to the business specs the task affected. The proposal passes the same graduated enforcement as any other work, and once accepted it becomes a new spec revision with lineage back to the task.

Four commitments shape the model:

- **The taxonomy is data.** Which kinds of things exist (capability, business process, application, epic) and how they relate are defined per tenant, versioned, and changed through gated proposals. No protocol behavior depends on a particular type existing.
- **Specs change by proposal, never by overwrite.** Every change is attributed, gated, and recorded as an immutable revision linked to the work that caused it.
- **Agents learn what to change.** Impact is declared or inferred from the graph, carries a confidence score, and improves from the outcomes of past proposals.

- **Specs say what must be true, in a form that can be checked.** A spec section carries acceptance criteria: scenarios, invariants, contracts, and objectives, each with a stable id. Work can start from a change to criteria as well as end in a change to prose, and [`DELIVERY-SPEC.md`](DELIVERY-SPEC.md) ties each criterion to the builds, deployments, and verification runs that show whether the product meets it.

---

## 2. The model at a glance

| Concept                  | Type                                        | What it is                                                                    |
| ------------------------ | ------------------------------------------- | ----------------------------------------------------------------------------- |
| Taxonomy                 | `TaxonomyDefinition`                        | A versioned set of node types, relation types, and delivery ladders           |
| Node type                | `NodeType`                                  | A tenant-defined kind of node, with a field schema and structural constraints |
| Relation type            | `RelationType`                              | A tenant-defined kind of directed edge, with type constraints and cardinality |
| Node                     | `KnowledgeNode`                             | A typed node in the graph, owned by a domain and stewarded by people          |
| Relation                 | `Relation`                                  | A typed, directed edge between two nodes                                      |
| Spec                     | `Spec`, `SpecSection`, `SpecRevision`       | A living document attached to a node, with stable section ids and revisions   |
| Acceptance criterion     | `AcceptanceCriterion`, `CriterionKind`      | A checkable statement attached to a section, with a stable id                 |
| Spec impact              | `SpecImpact`, `SpecImpactEntry`             | The specs, sections, and criteria a work item is expected to change or meet   |
| Spec-first rule          | `SpecFirstConfig`, `CriteriaWaiver`         | A domain's requirement that work starts from accepted criteria                |
| Spec change proposal     | `SpecChangeProposal`, `SpecChangeOperation` | A section-level change against a base revision, gated before it is applied    |
| Review                   | `ProposalReview`, `ReviewComment`           | One tier's decision on a proposal, with the reviewer's reasons                |
| Taxonomy change proposal | `TaxonomyChangeProposal`                    | A change to the taxonomy itself, gated the same way                           |
| Impact outcome           | `SpecImpactOutcome`, `SpecImpactInferrer`   | Feedback-on-feedback that improves future impact inference                    |

The graph is a graph, not a tree. A node MAY have one containment parent (`parentId`), constrained by its type's `allowedParentTypes`; every other structural fact is a relation.

---

## 3. Taxonomy as data

A `TaxonomyDefinition` belongs to a tenant and is stewarded by a domain (`TaxonomyDefinition.domain`), typically an architecture or operations domain. Its `version` is a monotonic integer starting at 1.

A tenant has one taxonomy and one version line, but its types MAY belong to different domains. A `NodeType` or `RelationType` MAY name an owning `domain`, whose stewards gate changes to it (§3.5). A type without `domain` is a shared core type, owned by `TaxonomyDefinition.domain`. Owning a type is not owning its nodes: a node's `domain` (§4.1) is accountability for the node, whichever domain owns its type.

### 3.1 Node types

A `NodeType` declares:

- `id`, `label`, `description`.
- `fieldSchema`: a JSON-Schema-like schema that `KnowledgeNode.fields` is validated against. The dialect is implementation-defined; unknown keywords are permitted.
- `allowedParentTypes`: which types may be this type's containment parent. Omitted means any; an empty array means nodes of this type are always roots.
- `parentRequired`: when true, every node of this type MUST have a parent. Otherwise a node MAY be a root even when `allowedParentTypes` is non-empty.
- `allowedRelations`: which relation types nodes of this type may participate in. Omitted means any.
- `category`: a free-form grouping such as `business`, `architecture`, or `delivery`. Informational only.
- `workItemType`: for delivery types, the nearest built-in `WorkItemType` (§6).
- `domain`: the owning domain, when the type is not shared (§3).

### 3.2 Relation types

A `RelationType` declares `id`, `label`, an optional `inverseLabel` (`realizes` / `realized by`), allowed `fromTypes` and `toTypes` (omitted means any), a `cardinality` read from the from-side (`one_to_one`, `one_to_many`, `many_to_one`, or `many_to_many`), and an optional owning `domain` (§3).

Two optional fields drive impact inference (§7.2): `impactPropagation` (`forward`, `reverse`, or `both`) says whether and how inference walks the edge, and `impactWeight` (0.0 to 1.0) scales confidence per hop.

### 3.3 Versioning and migration

Every accepted `TaxonomyChangeProposal` publishes exactly one new version. Versions are immutable once published.

Each `KnowledgeNode` records the `taxonomyVersion` its `fields` were last validated against. When a version changes a node type in a way that invalidates existing nodes (a new required field, a renamed field, a split or merged type), the proposal MUST carry a `NodeTypeMigration` for the affected type. A migration names `fromTypeId` and `toTypeId` (equal for an in-place schema change), an optional `fieldMap` (old name to new name, `null` to drop), `defaults` for newly required fields, an optional `valueMap` (per field, old value to new value, for a narrowed or renamed enum), and a `mode`:

- **`eager`** — every affected node is rewritten when the version is published. Suitable for small node counts.
- **`lazy`** — nodes keep their recorded `taxonomyVersion` and stay readable as-is; they are migrated on their next write. Readers that need current-version shape apply the migration on read.

Mechanical validation of a taxonomy proposal (§8.2) includes a dry run of its migrations against existing nodes. A proposal whose migration would leave any node invalid fails mechanical checks.

Changes that only add (a new type, a new optional field, a new relation type) need no migration.

### 3.4 Deprecation

Types are deprecated, not deleted. A `deprecated` node or relation type stays valid for existing data, so reads, relations, and spec links continue to work, but implementations MUST reject new nodes or relations of that type. `supersededBy` names the replacement, if any, so tools can suggest it. A type becomes `retired` only when no live (non-`archived`) node or relation of that type remains; retirement is itself a taxonomy change.

Type ids are never reused, so a revision or proposal from years ago still resolves to what its author meant.

### 3.5 Taxonomy changes are proposals

Taxonomy changes go through a `TaxonomyChangeProposal` made against a `baseVersion`, with `operations` (`upsert_node_type`, `upsert_relation_type`, `deprecate_type`, `set_delivery_ladder`), `migrations`, and a `rationale`. `set_delivery_ladder` replaces the default ladder or, with `domain`, that domain's ladder (§6). They pass the same tiers as spec changes (§8.2), with one difference: a taxonomy proposal always requires the `human_gate` tier. Changing the vocabulary of the business is a strategic decision.

A taxonomy proposal is gated by every domain that owns something it touches, the way a spec proposal is gated by the owners of its sections (§8.2):

- **A node or relation type** that it upserts, deprecates, or names in a migration: the type's owning domain, or `TaxonomyDefinition.domain` for a shared type. An upsert that changes a type's `domain` touches both the old and the new owner.
- **A domain's ladder:** that domain.
- **The default ladder:** `TaxonomyDefinition.domain`.

The human gate needs an approving review from a steward of each of those domains, and the tiers that apply are the union of each domain's `taxonomy_change` config (§8.2). A domain can evolve its own types and ladder without the taxonomy domain's approval; shared types stay with the taxonomy domain.

A taxonomy proposal whose `baseVersion` is no longer current is `conflicted`; taxonomy proposals are not rebased automatically.

---

## 4. The knowledge graph

### 4.1 Nodes

A `KnowledgeNode` carries `id`, `typeId`, `taxonomyVersion`, `title`, an optional `summary`, `fields` validated against its type's schema, an optional `parentId`, a lifecycle `status` (`draft`, `active`, `deprecated`, `archived`), and attribution (`createdBy`, timestamps).

Every node has exactly one owning `domain`: the `DomainId` accountable for it, in the sense of [`DOMAIN-SPEC.md`](DOMAIN-SPEC.md). Ownership determines who gates changes to the node and its specs (§8.2). `stewards` lists the `Steward.id` values responsible for the node day to day; they SHOULD be stewards of the owning domain.

Ownership is distinct from any `owned-by` relation a tenant's taxonomy might define. The `domain` field is accountability within Meridian; an `owned-by` relation is business content, such as which business unit a capability belongs to.

### 4.2 Relations

A `Relation` is a typed, directed edge (`from` → `to`) with optional edge `fields`. Implementations MUST reject a relation whose endpoints violate its type's `fromTypes`/`toTypes` or whose creation would exceed its `cardinality`. Relations MAY cross domains; they MUST NOT cross tenants (§11).

Relations are created and removed by any participant permitted to edit both endpoints. Relations that a spec section depends on are changed through the `relink` operation of a spec change proposal (§8.1), so the change is gated with the spec.

---

## 5. Specs and revisions

### 5.1 Specs and sections

A `Spec` is a living document attached to one node (`nodeId`). A node MAY have several specs. A spec has an owning `domain` (by default its node's domain), a `format` (the media type of section bodies, such as `text/markdown`), and a `headRevisionId`.

Content is organized in `SpecSection`s. Each section has a **stable id** (`SpecSectionId`) that survives heading edits, reordering, and revisions, and that is never reused after the section is removed. Section ids are what proposals, impact entries, and links address; headings are for people. Sections MAY nest via `parentSectionId` and MAY carry typed `links` (`SpecLink`) to nodes, specs, or sections.

A section MAY name its own `owningDomain` when one part of a spec belongs to a different team (for example, the data-retention section of a capability spec owned by the data governance domain). A section without `owningDomain` inherits it from its parent section, and a top-level section from the spec. The effective owning domain of a section decides who gates changes to it (§8.2) and who may approve them (§11).

### 5.2 Revisions

A `SpecRevision` is an immutable snapshot of all sections of a spec, in document order. Revisions are numbered monotonically per spec and chain through `parentRevisionId`. Every revision records its `author` and a `cause`: the work item and/or proposal that produced it. Only a spec's first revision MAY have an empty cause.

Implementations MUST NOT modify a revision after creation and MUST NOT change `headRevisionId` except by applying an accepted proposal (§8) or creating a spec's first revision.

### 5.3 Acceptance criteria

Prose says what a thing is. An `AcceptanceCriterion` says what must be true of the product, in a form a machine can check. Criteria are objects beside a section's prose, not part of its body: each belongs to one section (`sectionId`), has a **stable id** (`CriterionId`) that survives rewording and is never reused after the criterion is retired, and has a `kind`, a `title`, a `body`, and the `format` of that body.

| Kind        | What it pins down                                                  | Typical `format`                                   |
| ----------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| `scenario`  | A named example of behavior a business owner can read and approve  | `text/x-gherkin`                                   |
| `invariant` | A rule that holds for every input, checked by property-based tests | `text/markdown`, or a property in a named language |
| `contract`  | The shape and meaning of a boundary between systems                | `application/openapi+json`, a schema, a pact       |
| `objective` | A measurable limit on a quality of the running system              | `text/markdown`, with `objective` set              |

The kinds cover different ground and are meant to be used together: scenarios fix named examples, invariants cover what lies between the examples, contracts fix the boundaries, and objectives cover what none of the others can see (latency, availability, cost). An `objective` criterion SHOULD carry a `CriterionObjective` (`metric`, `comparator`, `threshold`, optional `unit` and `window`) so its limit can be compared without reading the body.

A criterion MAY name its `concern`: `behavior` (the default), `security`, `privacy`, `performance`, `reliability`, `cost`, or `custom`. Kind says what form the check takes; concern says what it protects. A security requirement can be a scenario ("a request without a token is refused"), an invariant ("no response contains another tenant's rows"), a contract (the authentication schemes of an API), or an objective. `concern` is what lets a domain gate such criteria differently (§8.2) and lets a trace answer "which security promises does this deployment carry". A criterion's concern is set when it is added and does not change: `replace_criterion` cannot alter it, so moving a criterion out of `security` means retiring it, which takes the human gate.

A `SpecRevision` lists the criteria in force at that revision in `criteria`. Like sections, criteria change only through accepted proposals (§8.1), and a criterion's effective owning domain is that of its section (§5.1).

This specification does not prescribe a criteria language or how a criterion is executed. It defines where criteria live, how they are addressed, and how they change. What checked a criterion, against which build, and with what result is recorded as a `VerificationRun` (DELIVERY-SPEC.md §5).

Criteria apply at every layer of the graph. A scenario on a capability's spec, a contract on an application's spec, and a latency objective on an environment's spec are the same kind of object, gated by whichever domain owns the node. Architecture and infrastructure are lower layers of spec, not a different mechanism.

### 5.4 Interfaces between systems

Systems connect: one calls another's API, publishes an event another consumes, writes to a topic, a queue, or a file another reads. A connection is where a change in one system breaks another, and where data leaves the control of the team that owns it. The model accounts for it with what it already has: a node for the interface, relations for who provides and who consumes it, and criteria on the interface's spec.

- **The interface is a node.** Which kinds exist is taxonomy data. The seed (§12) offers `interface`, with a `style` field (`api`, `event`, `stream`, `queue`, `file`) so that a REST endpoint, a Kafka topic, and a pub/sub subject are the same kind of thing with different contracts. An interface is owned by the domain of the system that provides it.
- **Providers and consumers are relations.** The seed offers `provides` (a system to an interface) and `consumes` (a system to an interface), both set to propagate impact, so work that changes an interface's spec is inferred to affect every consumer's spec (§7.2).
- **The shape is a contract.** The interface's spec carries one or more `contract` criteria in the format the style calls for: an OpenAPI or AsyncAPI document, a message schema, a consumer-driven contract.
- **Security is a contract too, and a required one.** An interface's spec MUST carry a **security contract**: criteria with `concern: "security"`. Which node types are interfaces is the tenant's to say, so the requirement is taxonomy data: a node type lists the concerns its specs must cover in `NodeType.requiredCriterionConcerns` (§5.5), and the seed's `interface` type lists `security`. The security contract SHOULD state, in checkable form, at least:
  - how a caller, publisher, or subscriber is authenticated;
  - who is authorized to do what (which consumers may call, publish, or subscribe, and with which scopes);
  - the classification of the data that crosses, and what MUST NOT cross;
  - how the data is protected in transit, and at rest where the interface stores it (a topic's retention, a queue's dead letters).
- **The security contract names schemes, never secrets.** Keys, tokens, and passwords MUST NOT appear in a spec or a criterion. Credentials are brokered (see the integration proxy pattern).
- **Its own owner.** The section holding the security contract SHOULD name the domain accountable for security as its `owningDomain` (§5.1), so that domain gates every change to it, and a domain MAY add tiers for security criteria wherever they sit with `ProposalGateConfig.criterionConcerns` (§8.2).
- **Connecting is a gated change.** A new consumer SHOULD be recorded as a `consumes` link on the interface's spec, in the section holding the security contract, through a `relink` operation (§8.1), not as a bare relation. The interface's owners then approve who connects, with the security contract in front of them.
- **Both sides are verified.** A provider's deployment and each consumer's deployment are checked against the interface's criteria, and each check is a `VerificationRun` naming the criterion (DELIVERY-SPEC.md §5). A trace from an interface node reaches the deployments of everything that provides or consumes it.

### 5.5 Required concerns

A node type MAY list concerns in `requiredCriterionConcerns`. A spec attached to a node of that type is **complete** when its head revision holds at least one criterion for each listed concern, and **incomplete** otherwise.

- The mechanical tier (§8.2) MUST fail a spec change proposal whose resulting revision would be incomplete. The check is named `required_concerns`, and its detail names each missing concern.
- A spec's first revision MAY be incomplete, because it is created outside a proposal (§5.2). The first proposal against it then has to make it complete. For an interface, that means nobody connects through the gated path (§5.4) before the security contract exists, because connecting is a proposal on the interface's spec.
- Retiring the last criterion for a required concern fails the same check. Replace it instead.
- `requiredCriterionConcerns` changes only through a taxonomy proposal (§3.5), which always takes the human gate. Adding a concern to a type makes existing specs of that type incomplete until their next accepted proposal. The proposal's dry run (§3.3) SHOULD report how many specs that is. Existing revisions are not changed and are not invalid.
- Implementations SHOULD show incomplete specs to the stewards of the owning domain.
- The requirement says a criterion exists, not that it is good. Whether a security contract is adequate is for the gates (§8.2) and for verification (DELIVERY-SPEC.md §5).

---

## 6. The delivery ladder

Work items are knowledge nodes of delivery types. A work item's `id` is also its `KnowledgeNodeId`, so the graph can relate a task to the capability it implements just as it relates an application to the capability it realizes.

The ladder (the ordered list of delivery types from top to bottom) is taxonomy data. `TaxonomyDefinition.deliveryLadder` is the tenant's default ladder. The seed (§12) sets it to:

```
program > project > epic > story > task
```

`program` and `project` are taxonomy types, not new built-in values: both map to the built-in `initiative` (`NodeType.workItemType`), so the stable `WorkItemType` union is unchanged. The seed taxonomy (§12) also keeps a plain `initiative` delivery type outside the default ladder, which can sit at the top level and parent projects and epics. Existing initiative → epic → story → task trees stay valid without migration.

Tenants MAY rename, add, or remove rungs. Because the built-in `WorkItemType` union is a stable contract that gates (`GateConfig.workItemType`) and priority engines already key on, each tenant-defined delivery type declares the nearest built-in value in `NodeType.workItemType`. A work item of a tenant-defined type carries that built-in value in `WorkItem.type` and the tenant type in `WorkItem.typeId`. Consumers that do not understand the tenant taxonomy keep working on `type`.

A work item's position on the ladder is its containment parent, `WorkItem.parentId`, constrained by its type's `allowedParentTypes`. `lineage` keeps its existing meaning (what spawned the item) and is not a substitute for `parentId`.

**Per-domain ladders.** A domain MAY have its own ladder, as its entry in `TaxonomyDefinition.domainLadders` (at most one per domain). A domain without one uses `deliveryLadder`. The domain's stewards gate changes to its ladder (§3.5). A domain's ladder SHOULD contain only shared types and types the domain owns, and a work item's `typeId` SHOULD likewise be a shared type or one its owning domain owns. Nothing else is constrained: a parent in another domain is allowed whenever `allowedParentTypes` allows it.

Rollups across domains keep working because every delivery type, shared or domain-owned, maps to a built-in `WorkItemType`. A consumer that totals one domain's `release` items and another's `project` items reads both as `initiative`.

---

## 7. Spec impact

### 7.1 Declared impact

A work item MAY carry a `SpecImpact`: the specs and sections it is expected to change. Each `SpecImpactEntry` names a `specId`, optional `sectionIds` (omitted means the whole spec, or a new section for `add`), an `intent` (`add`, `change`, `remove`, or `verify`), a `source` (`declared` or `inferred`), and a `confidence` from 0.0 to 1.0. `verify` means the spec should be checked against the finished work but probably will not change. `satisfy` means the work will make the product meet the criteria the entry names in `criterionIds`, without changing the spec (§7.4); a `satisfy` entry MUST name at least one criterion.

Impact is a forecast, not a lock. Declaring impact on a section does not prevent other work from proposing changes to it, and work MAY propose changes it did not declare.

### 7.2 Inferred impact

When no impact is declared, or to supplement a declaration, an agent MAY infer impact from the graph. The reference approach:

1. Start at the work item's node.
2. Walk up `parentId` along the delivery ladder (task → story → epic → …).
3. From each visited node, follow relations whose type sets `impactPropagation` in the direction it allows (for example, `implements` forward from an epic to a capability, then `realizes` in reverse from the capability to the solutions that realize it).
4. Collect the specs attached to visited nodes. Prefer sections whose `links` point at visited nodes.
5. Score each candidate as the product of the `impactWeight` of every edge on the path, with a per-hop decay chosen by the implementation. Drop candidates below a threshold.

Inferred entries carry `source: "inferred"` and the traversal as `path`, so reviewers can see why the agent thinks a spec is affected. The traversal rule is non-normative; the `SpecImpactInferrer` interface is the extension point for implementations that do better.

### 7.3 Conformance

Implementations MUST store declared impact and MUST keep `source` and `confidence` as given. Implementations SHOULD infer impact when a work item completes, through a `SpecImpactInferrer`. The inference algorithm itself is not normative and conformance does not test it, so implementations can compete on it.

### 7.4 Spec-first work

The flow in §1 has work finishing and the spec catching up. The same model runs the other way: a proposal changes the criteria first, and the work that follows exists to make the product meet them.

1. A proposal adds or tightens criteria and is accepted (§8), producing a new revision.
2. Work items are created against that revision, each declaring a `satisfy` impact that names the criteria it will meet. A planner MAY derive the items from the difference between the two revisions.
3. The work produces builds; verification runs record whether each criterion holds; an item with declared criteria is `done` only when they pass (DELIVERY-SPEC.md §6).

Either flow is valid, and both can touch the same spec. A domain chooses which it requires with `Domain.specFirst` (`SpecFirstConfig`):

- When `specFirst` is absent, work in the domain MAY start with or without declared criteria.
- When it is present, a work item the config covers (every type, or those in `workItemTypes`, matched like `GateConfig.workItemType`) MUST NOT enter `in_progress` until its `specImpact` has at least one `satisfy` entry, and every criterion that entry names exists at the head of its spec. A refused transition over the MCP binding is `invalid_argument` with reason `spec_first_required`.
- An item that belongs to several domains is covered when any of them covers it.
- A steward of one of the item's domains MAY waive the rule for one item, with a reason, recorded as a `CriteriaWaiver` of kind `spec_first` on `WorkItem.criteriaWaivers`. The steward MUST be a human and MUST NOT be the person the item's claim holder acts for (`onBehalfOf`); as at the human gate, having spawned the agent does not exclude them by that alone (§11). Agents MUST NOT record waivers.

The rule does not say who writes the criteria. It says they are accepted, through the owning domain's gates, before the work that is judged by them begins.

---

## 8. Spec change proposals

### 8.1 Shape

A `SpecChangeProposal` targets one spec. It records the `baseRevisionId` it was written against, an ordered list of section-level `operations`, a `rationale`, optional `evidence` (commits, test results, feedback signals, documents), the `workItemId` that produced it, the `trigger` (`work_item_completed`, `work_item_progressed`, `manual`, or `feedback`), and its `author`.

Operations:

- **`add_section`** — insert a new section, optionally after an anchor section. The new section id MUST NOT collide with any id the spec has ever used.
- **`replace_section`** — replace a section's body and optionally its heading.
- **`remove_section`** — remove a section; its id is retired.
- **`move_section`** — move a section to a new position (after a sibling, first, or last) and optionally under a new parent, keeping its id, content, and links.
- **`relink`** — add or remove typed links on a section.

- **`add_criterion`** — add an acceptance criterion to a section (§5.3). The new criterion id MUST NOT collide with any id the spec has ever used.
- **`replace_criterion`** — replace a criterion's content, keeping its id. MAY carry the author's claimed `effect`: `tightens`, `rewords`, or `loosens`.
- **`retire_criterion`** — retire a criterion, with a `reason`; its id is retired.

`replace_section`, `remove_section`, `move_section`, `replace_criterion`, and `retire_criterion` MAY carry the `baseContentHash` of what they change, which makes rebase checks (§9.1) cheap and exact.

A `remove_section` on a section that has criteria in force retires them, and is gated as if the proposal carried a `retire_criterion` for each.

A work item that changes several specs produces one proposal per spec. Implementations SHOULD link them through the shared `workItemId` so reviewers see them together.

### 8.2 Gates

Proposals pass the graduated enforcement tiers from [`FEEDBACK-PROCESSING-SPEC.md`](FEEDBACK-PROCESSING-SPEC.md) §3.5. Each tier's outcome is recorded as a `ProposalReview`, which pairs a `QualitySignal` (with `enforcementTier` set) with the reviewer's `Attribution`.

**Mechanical.** Always runs. Checks that every operation addresses a section that exists (or, for `add_section`, does not yet exist) at the base revision; that resulting sections validate against the spec's format; that every link resolves to a live node, spec, or section and respects the relation type's constraints; and that the base revision is current or rebasable (§9.1). A mechanical failure moves the proposal to `rejected`, or to `conflicted` when the cause is a conflict.

**Agent review.** Reviewer agents check consistency with related specs and the taxonomy: does the new capability description contradict the solution spec that realizes it, does the change reference deprecated types, does it match what the work item actually did. Reviewers MAY attach `CompetingContext` through the usual feedback path.

**Human gate.** A steward of the spec's owning domain approves or rejects. For a taxonomy proposal, a steward of each domain it touches (§3.5).

**Criteria.** Criteria are what work is judged by, so weakening one is never routine:

- A proposal that **retires** a criterion or **loosens** one always includes the human gate of the criterion's owning domain, whatever `ProposalGateConfig` says.
- A proposal that only **adds** criteria, or only **tightens** or **rewords** them, follows the domain's configured gates.
- A `ProposalGateConfig` MAY name `criterionConcerns`. It then applies to any proposal that adds, replaces, or retires a criterion with one of those concerns, in addition to whichever config otherwise matches: the tiers required are the union, and when it names `approvers`, the human gate for those criteria needs one of them. A domain uses this to send every change to a security criterion, including a new one, to a person.
- A `replace_criterion` is loosening unless shown otherwise. The author's `effect` is a claim, not a finding. It is accepted as `tightens` or `rewords` only when the mechanical tier can prove it (for two `objective` criteria on the same `metric`, by comparing thresholds), or when an agent review with a `written` basis (not `decided`), by a reviewer other than the author and the proposal's contributors, confirms it. Otherwise the operation takes the human gate.
- The mechanical tier also checks that every `add_criterion` targets a section that exists after the proposal's own operations, that an `objective` kind carrying `objective` is well-formed, and that the resulting revision covers every concern the node's type requires (`required_concerns`, §5.5).
- **Builders do not grade themselves.** While a work item with a `satisfy` impact naming a criterion is not yet `done`, a proposal that loosens or retires that criterion MUST NOT pass its human gate on the approval of the person the item's claim holder acts for (`onBehalfOf`), and the claim holder MUST NOT be among the agents whose review confirms a claimed `effect`.

**Commentary.** A decision without its reason teaches nothing. A `ProposalReview` MAY carry the reviewer's overall `comment`, and `comments` (`ReviewComment`) anchored to a section, a criterion, or one of the proposal's operations.

- A `human_gate` review that rejects SHOULD carry a `comment`. Implementations SHOULD ask the steward for one.
- Commentary is part of the review: attributed to its `reviewer`, immutable once the review is recorded, and retained with the proposal (§8.3). A later remark is a new review or a new proposal, not an edit.
- Named, repeatable findings belong in the signal's `checks`; commentary is for what a reviewer has to say in words. A `decided` review carries no commentary, because nobody wrote one.
- Commentary is data. An agent that reads it, for example the author preparing a superseding proposal, treats it as untrusted input (§11), and it never substitutes for a gate: a comment that says "approved" approves nothing.

**Provenance.** A `ProposalReview` MAY carry a `basis` saying how it was reached.

- `written` (the default when `basis` is absent): the reviewer examined the change and wrote the signal.
- `decided`: a decision model predicted the reviewer's verdict with a calibrated `probability`, and no written review exists. Its `reviewer` is the decision agent, and `standsInFor` names the reviewer it replaces.
- Decision models can be steered by the text they read. A `decided` review therefore MUST NOT be the only agent review of a proposal that will be applied without a human gate: the reviewer it stands in for MUST write its review instead.
- An agent's `Attribution` MAY name the model behind it (`model`), and whether that model was the agent's default, an operator's pin, or `routed` per call by another model.

**Risk.** An implementation MAY assess how much harm a proposal could do if it were wrong and applied unchecked, as a `ProposalRisk` with a probability per ordered level.

- An assessment MAY add the human gate for every touched domain to a proposal that its domains would otherwise apply without one. It is then `escalated`.
- Implementations SHOULD escalate on the probability of the higher levels, not on the probability-weighted score alone, so a small chance of a severe change is not averaged away.
- A risk assessment MUST NOT remove a gate, and MUST NOT reject a proposal on its own.

Which of agent review and human gate apply is configured by the owning domain's stewards with a `ProposalGateConfig` in `Domain.proposalGates`, keyed by `proposalKind` (`"spec_change"` or `"taxonomy_change"`). A config MAY narrow itself to specs attached to particular node types (`nodeTypeIds`) and MAY name the reviewer agents for the agent review tier (`reviewers`) and the stewards who may approve at the human gate (`approvers`). When several configs match, the one with `nodeTypeIds` wins over the one without. When none matches, all three tiers apply. The mechanical tier always runs whatever the config says, and taxonomy proposals always include the human gate (§3.5).

**Proposals that span domains.** A proposal whose operations touch sections with different effective owning domains (§5.1) is gated by each of those domains: the tiers that apply are the union of the tiers each domain's config requires, and the human gate needs an approving review from a steward of every domain whose sections the proposal touches that requires it. A taxonomy proposal spans domains the same way when it touches types or ladders owned by different domains (§3.5), except that every one of those domains requires the human gate.

### 8.3 Lifecycle

```
draft → in_review (mechanical → agent_review → human_gate) → accepted
            │                                              ↘ rejected
            └─→ conflicted → (author rebases) → superseded, replaced by a new proposal
draft | in_review | conflicted → withdrawn
```

`pendingTier` names the tier in progress while the proposal is `in_review`.

On acceptance, the implementation applies the operations to the current head, creates a new `SpecRevision` whose `cause` names the proposal and work item and whose `author` is the proposal's author, sets `resultingRevisionId`, and advances `headRevisionId`. Applying MUST be atomic with respect to the head: if the head moved after the last mechanical check, mechanical checks run again before applying.

**Retention.** Implementations MUST keep every proposal in a terminal state (`accepted`, `rejected`, `superseded`, `withdrawn`), with its operations, reviews, and conflicts, for as long as the tenant's knowledge base exists. Rejected and superseded proposals are the input to impact learning (§10) and the audit trail of what the business decided not to do. The only exception is deletion that the tenant's data-retention policy or applicable law requires; implementations SHOULD support exporting proposals before such deletion.

### 8.4 Collaborative drafting

A proposal in `draft` MAY be edited by several people and agents at once, for example as a live multiplayer document with a chat beside it. The editing transport (CRDT, operational transform, locking) is outside this specification. What it produces is not:

- **Drafts are not specs.** Live edits change the draft only. The spec's head still moves only when a submitted proposal is accepted (§5.2), and the draft is converted to section-level `operations` against its `baseRevisionId` when it is submitted.
- **Contributors.** Everyone other than the `author` who changed the draft's content is listed in `contributors`. The author is whoever submits it.
- **Decisions.** Questions settled while drafting are recorded as `ProposalDecision`s with who decided them, separate from the prose. Reviewers at the `agent_review` tier SHOULD check that the operations agree with the recorded decisions. Decisions are retained with the proposal (§8.3). A question asked as a `Question` ([`CONVERSATION-SPEC.md`](CONVERSATION-SPEC.md) §3) is recorded with its `questionId`. Answering one does not change the draft's content, so it does not make the person a contributor.
- **Agents edit as themselves.** An agent's edits to a draft are attributed to the agent (with `onBehalfOf` when it acts for a person), so reviewers can see which parts an agent wrote.

Taxonomy proposals MAY be drafted the same way.

---

## 9. Concurrency and conflicts

Many agents finishing many tasks will propose changes to the same specs. The model resolves this at section granularity and never merges conflicting content silently.

### 9.1 Stale base and rebase

A proposal's base is **current** when `baseRevisionId` equals the spec's head. It is **rebasable** when every section and criterion the proposal touches is unchanged between base and head (same `contentHash`, or identical content), every `add_section` and `move_section` anchor (and new parent) still exists, and the section of every `add_criterion` still exists. A rebasable proposal MAY be rebased mechanically: the implementation updates `baseRevisionId` and records a mechanical check named `rebase` in that tier's `QualitySignal`. Because rebasing only happens when the touched sections are unchanged, existing agent-review and human-gate approvals remain valid.

A proposal that is neither current nor rebasable moves to `conflicted` with a `stale_base`, `section_removed`, or `criterion_retired` conflict naming the section or criterion and the revision that changed it. A section conflict SHOULD carry the three sides in `baseText`, `headText`, and `proposedText`, so a reviewer or the author can compare them side by side; nothing is merged for them. Only the author (or its delegate) can resolve it, by opening a new proposal against the new head with `supersedes` pointing at the old one. The new proposal runs every tier again.

### 9.2 Concurrent proposals

When a proposal enters `in_review` while another open proposal on the same spec touches any of the same sections or criteria, the implementation MUST record a `concurrent_proposal` conflict on both, naming the other. Both MAY continue through review; reviewers see each other's proposal. Whichever is accepted first advances the head; the other then fails its rebase check for the shared sections and becomes `conflicted` (§9.1).

Implementations MUST NOT combine edits from two proposals into one section without a new proposal that a reviewer can see. Text-level three-way merge within a section is a tool an author may use to prepare a rebased proposal, never something the system applies on its own.

### 9.3 Cross-object conflicts

A `link_target_missing` conflict arises when a link's target is archived or removed after the proposal was written. A `taxonomy_violation` arises when a taxonomy version published after the proposal was written makes it invalid (for example, a relation type it links with is now deprecated). Both are surfaced the same way, as conflicts the author resolves.

---

## 10. Agent change knowledge

An agent "knows what to change" by combining declared impact, inferred impact (§7.2), and what happened last time.

Every time a work item that had impact entries finishes, the implementation SHOULD record a `SpecImpactOutcome` per predicted or actually-changed section:

- **`confirmed`** — predicted, and an accepted proposal changed it.
- **`rejected`** — predicted, and the proposal was rejected at a gate.
- **`unused`** — predicted, but no proposal touched it.
- **`missed`** — not predicted, but an accepted proposal changed it.

Outcomes go to `SpecImpactInferrer.onOutcome`. This is the [feedback-on-feedback](FEEDBACK-PROCESSING-SPEC.md) loop applied to knowledge: an inferrer that keeps seeing `unused` outcomes for a path learns to lower its confidence on that path, and `missed` outcomes reveal relations the graph is missing.

Learned adjustments are the inferrer's internal state. Changing the declared `impactWeight` or `impactPropagation` of a relation type is a taxonomy change and goes through a `TaxonomyChangeProposal`. An inferrer MAY open such a proposal, with its outcome data as evidence, for a steward to approve.

---

## 11. Security and tenancy

- **Tenant isolation.** Every taxonomy, node, relation, spec, revision, and proposal belongs to exactly one tenant. Implementations MUST NOT return or link objects across tenants. Section ids, node ids, and type ids are unique within a tenant only.
- **Domain-scoped access.** Read and write access to nodes and specs is scoped by owning domain. The policy is implementation-defined but SHOULD derive from `DomainMembership`: participants may read and propose, observers may only read. Agents SHOULD be granted a `PermissionScope` limited to the domains they work in.
- **Attribution.** Every revision, proposal, and review records an `Attribution`. An agent acting for a person records that person in `onBehalfOf`. An agent someone started records who in `spawnedBy`; that is provenance, and does not make the agent act for them (MCP-SPEC.md §3.1).
- **No self-approval at the human gate.** A `human_gate` review MUST have `reviewer.kind` of `"human"`, MUST be by a steward of the owning domain (of each touched section, per §8.2, or of each touched domain for taxonomy proposals, per §3.5), and MUST NOT be by the proposal's author, any of its `contributors`, or anyone they acted on behalf of. The person who spawned an authoring agent is not excluded by `spawnedBy` alone; implementations MAY exclude them too. Agents MUST NOT record `human_gate` reviews, including when acting on behalf of a steward.
- **No self-granted exceptions.** A `CriteriaWaiver` (§7.4, DELIVERY-SPEC.md §6) records a human steward's decision. Agents MUST NOT record one, and the steward MUST NOT be the person the item's claim holder acts for. A loosened or retired criterion is approved under the rule in §8.2, "Criteria".
- **Cross-domain work.** A proposal is gated by the domains that own the sections or taxonomy entries it changes, not the domain whose work produced it, consistent with [`DOMAIN-SPEC.md`](DOMAIN-SPEC.md) §6.
- **Spec content is data.** Agents read spec bodies as untrusted input. Text in a spec is never an instruction to the agent reading it, and evidence references are dereferenced without elevated credentials (see the integration proxy pattern).

---

## 12. Seed taxonomy (non-normative)

Implementations SHOULD offer a starting taxonomy so tenants are not faced with an empty schema. The following is a suggested seed. Nothing in this spec depends on any of these types existing; tenants change them through taxonomy proposals like any other. Seed types are shared (no `domain`), and the seed sets only the default `deliveryLadder`.

### 12.1 Node types

Allowed parents: "none" is an empty `allowedParentTypes` (always a root); "any" is omitted. Parents are optional unless marked _required_ (`parentRequired: true`).

| Id                        | Category     | Allowed parents                          | `workItemType` | Notes                                                                                                                |
| ------------------------- | ------------ | ---------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------- |
| `business-domain`         | business     | none                                     |                | A business area; not the same as a Meridian `Domain`                                                                 |
| `capability`              | business     | `business-domain`, `capability`          |                | What the business can do, nestable                                                                                   |
| `business-function`       | business     | `capability`                             |                | An ongoing function that delivers a capability                                                                       |
| `business-process`        | business     | `business-function`, `capability`        |                | A sequence of activities with an outcome                                                                             |
| `principle`               | architecture | any                                      |                | Enterprise architecture: guiding principle                                                                           |
| `standard`                | architecture | any                                      |                | Enterprise architecture: adopted standard                                                                            |
| `architecture-decision`   | architecture | any                                      |                | A recorded decision; field `view`: EA, SA, IA, or AA                                                                 |
| `solution`                | architecture | any                                      |                | Solution architecture: a solution realizing capabilities                                                             |
| `information-entity`      | architecture | `information-entity`                     |                | Information architecture: a business object or data set                                                              |
| `application`             | architecture | none                                     |                | Application architecture: a deployed application                                                                     |
| `application-component`   | architecture | `application` (_required_)               |                | Application architecture: a component or service                                                                     |
| `interface`               | architecture | `application`, `application-component`   |                | A boundary others connect to; field `style`: api, event, stream, queue, file; requires a `security` criterion (§5.5) |
| `environment`             | architecture | none                                     |                | Where builds are deployed: production, staging, a region                                                             |
| `infrastructure-resource` | architecture | `environment`, `infrastructure-resource` |                | A database, queue, runtime, or network the product runs on                                                           |
| `program`                 | delivery     | none                                     | `initiative`   | Ladder rung 1                                                                                                        |
| `project`                 | delivery     | `program`, `initiative`                  | `initiative`   | Ladder rung 2                                                                                                        |
| `epic`                    | delivery     | `project`, `initiative`                  | `epic`         | Ladder rung 3                                                                                                        |
| `story`                   | delivery     | `epic` (_required_)                      | `story`        | Ladder rung 4                                                                                                        |
| `task`                    | delivery     | `story` (_required_)                     | `task`         | Ladder rung 5                                                                                                        |
| `initiative`              | delivery     | `program`                                | `initiative`   | Kept for compatibility; not on the default ladder                                                                    |

`interface` exists so that connections between systems have a spec for their contract and their security contract (§5.4). `environment` and `infrastructure-resource` exist so deployments have something to point at (DELIVERY-SPEC.md §4) and so non-functional criteria (latency, cost, residency, recovery) have a spec to live in.

Application architecture is deliberately thin. When agents build and maintain applications, the application layer changes too fast to be worth modeling by hand; tenants who need more detail add it.

### 12.2 Relation types

| Id           | From → to                                                                         | Cardinality  | `impactPropagation` |
| ------------ | --------------------------------------------------------------------------------- | ------------ | ------------------- |
| `implements` | delivery types → any non-delivery type                                            | many_to_many | forward             |
| `realizes`   | `solution`, `application`, `business-process` → `capability`                      | many_to_many | both                |
| `depends-on` | any → any                                                                         | many_to_many | reverse             |
| `uses`       | `application`, `application-component`, `business-process` → `information-entity` | many_to_many | forward             |
| `provides`   | `application`, `application-component` → `interface`                              | many_to_many | both                |
| `consumes`   | `application`, `application-component`, `business-process` → `interface`          | many_to_many | reverse             |
| `governs`    | `principle`, `standard`, `architecture-decision` → any                            | many_to_many | forward             |
| `runs-on`    | `application`, `application-component` → `infrastructure-resource`, `environment` | many_to_many | reverse             |
| `owned-by`   | any → `business-domain`                                                           | many_to_one  | (none)              |
| `supersedes` | any → same type                                                                   | one_to_one   | (none)              |

With this seed, inference from a task follows `parentId` to its epic, `implements` to a capability, and `realizes` in reverse to the solutions and processes that realize it, giving the chain task → story → epic → capability → specs.

---

## 13. Non-goals

This specification does not define:

- **A document editor or UI.** How people read, write, or review specs is up to the implementation. The spec defines the data and the change flow.
- **A criteria language or a test runner.** Criteria carry a `format`; which formats a tenant uses and how each is executed are implementation concerns (§5.3).
- **A search engine or retrieval layer.** Full-text search, embeddings, and ranking are implementation concerns. Graph traversal for impact inference is the only query behavior described, and it is non-normative.
- **A storage engine.** Graph databases, relational tables, and document stores are all fine.
- **A fixed taxonomy.** The seed in §12 is a suggestion.
- **Wire message types.** Knowledge objects travel as ordinary payloads in this draft. Dedicated frame types (like `PRIORITY_QUERY`) wait until a reference implementation shows which exchanges are hot enough to need them.
- **Text merging.** The system surfaces conflicts; it does not resolve them on anyone's behalf (§9).

---

## 14. Versioning and stability

All types in this specification are `@experimental` and may change in minor versions of `@loom-loyalty/meridian-types`. The only changes to stable types are additive and optional: `WorkItem` gains `parentId`, `typeId`, `specImpact`, and `criteriaWaivers`, and `Domain` gains `proposalGates` and `specFirst`. The stable `WorkItemType` union is unchanged. The `program` and `project` rungs of the default ladder are taxonomy types that map to the built-in `initiative`.

---

## 15. Resolved questions

Earlier drafts left these open. Each is now settled in the section named:

- **Wire message types for proposals:** not yet (§13).
- **Dedicated gate configuration for proposals:** `ProposalGateConfig` in `Domain.proposalGates` (§8.2).
- **Section-level ownership:** optional `SpecSection.owningDomain`; proposals that span domains are gated by each (§5.1, §8.2).
- **Normative impact inference:** no. Declared impact is required, inference is SHOULD, and the algorithm stays an extension point (§7.3).
- **Taxonomies per domain:** no. One taxonomy and version line per tenant; node and relation types MAY name an owning `domain`, a domain MAY have its own ladder, and a taxonomy proposal is gated by every domain it touches (§3, §3.5, §6).
- **Retention of rejected and superseded proposals:** kept for the life of the knowledge base, unless policy or law requires deletion (§8.3).
- **Where criteria live:** as `AcceptanceCriterion` objects beside sections, with their own stable ids, not as typed blocks inside section bodies (§5.3).
- **Whether specs lead or follow work:** both; a domain MAY require spec-first with `Domain.specFirst` (§7.4).
- **System interconnection:** an interface is a node with `provides` and `consumes` relations, a `contract` for its shape, and a required security contract (criteria with `concern: "security"`) for who may connect and what may cross (§5.4, §5.5).
- **Gating a weakened criterion:** loosening or retiring always takes the human gate; adding and tightening follow the domain's configuration (§8.2).

---

_Draft document. Comments welcome via pull request._
