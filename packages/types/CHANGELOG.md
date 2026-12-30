# @loom-loyalty/meridian-types

## 0.10.0

### Minor Changes

- 9cd43ba: Conversation records (new CONVERSATION-SPEC 1.0.0-draft.1, MCP binding
  1.0.0-draft.5, KNOWLEDGE-SPEC 1.0.0-draft.3). The new `conversation.ts` module
  adds `Question` (two to four options, a recommendation, and an append-only
  history of answers), `Thread` and `Message` (permanent message numbers, unread
  per reader), and `SharedFile` (single-use uploads, short-lived links). Nothing
  in it approves, rejects, or waives anything. `ProposalDecision` gains
  `questionId`.

  The MCP catalogue gains eleven tools: `meridian_get_question`,
  `meridian_list_threads`, `meridian_read_thread`, `meridian_get_file`,
  `meridian_ask_question`, `meridian_answer_question`,
  `meridian_withdraw_question`, `meridian_start_thread`, `meridian_post_message`,
  `meridian_share_file`, and `meridian_remove_content`. A runtime must now serve
  them to stay MCP-conformant. `McpInboxEntry` gains `question_waiting` and
  `thread_unread`, so an exhaustive switch over entry kinds needs two more cases,
  and `McpErrorReason` gains five values. A view may now answer a question, post,
  and share a file; it still cannot approve.

  The conformance suite adds six scenarios (MCP-SPEC.md §9, 13 to 18). Five of
  them run only when the target provides `people()`, `outOfDateQuestion()`, or
  `otherTenantAgent()`.

  Everything above is optional or experimental. No stable type changes.

## 0.9.0

### Minor Changes

- 8d1972c: Acceptance criteria and delivery records (KNOWLEDGE-SPEC 1.0.0-draft.2, new
  DELIVERY-SPEC 1.0.0-draft.1, MCP binding 1.0.0-draft.4). A spec section can
  carry `AcceptanceCriterion` objects (scenario, invariant, contract, objective)
  with stable ids, changed through the new `add_criterion`, `replace_criterion`
  and `retire_criterion` proposal operations; loosening or retiring one always
  takes the human gate. `SpecImpactEntry` gains `criterionIds` and the `satisfy`
  intent, and a domain can require spec-first work with `Domain.specFirst`. The
  new `delivery.ts` module adds `Build`, `Deployment`, `VerificationRun` and
  `DeliveryTrace`, which tie a criterion to the shipped product; a work item
  with declared criteria reaches `done` only with passing verification, unless a
  steward records a `CriteriaWaiver` (`WorkItem.criteriaWaivers`).
  A criterion can name its `concern` (`security`, `privacy`, `performance` and
  so on), and `ProposalGateConfig.criterionConcerns` lets a domain add gates for
  those criteria. KNOWLEDGE-SPEC.md §5.4 says how interfaces between systems
  are modelled, with a security contract on each.
  `NodeType.requiredCriterionConcerns` makes that contract required: a proposal
  that leaves a spec of such a type without a criterion for a listed concern
  fails mechanical checks (§5.5), and the seed's `interface` type lists
  `security`.
  `ProposalReview` gains `comment` and anchored `comments` (`ReviewComment`),
  so a reviewer's reasons are kept with the decision.
  `McpErrorReason` gains `spec_first_required`, `criteria_unverified` and
  `criteria_committed`.
  Everything above is optional and experimental.

  The MCP catalogue gains one read tool, `meridian_get_trace`, which returns a
  `DeliveryTrace` from a criterion, work item, build, deployment or node. A
  runtime must now serve it to stay MCP-conformant; one that stores no delivery
  records answers with empty `builds`, `deployments` and `runs`. The conformance
  suite adds `trace-from-work-item` and `trace-hidden-from-outsider` (MCP-SPEC.md
  §9 scenarios 11 and 12); the second runs when the target provides
  `outsideAgent()`. DELIVERY-SPEC.md §7.1 sets what a trace may disclose.

  A build names the build it follows (`Build.previousBuildId`), a trace gives a
  criterion's standing per build and deployment (`TracedCriterion.standings`),
  and a partial waiver names criteria with their spec (`CriterionRef`).

## 0.8.0

### Minor Changes

- 089e10e: Domain-owned taxonomy types and per-domain delivery ladders
  (`KNOWLEDGE-SPEC.md` §3, §3.5, §6). All of it is experimental and additive:
  - optional `domain` on `NodeType` and `RelationType`. Omitted means a shared
    core type, owned by `TaxonomyDefinition.domain`.
  - optional `domainLadders` (`DomainDeliveryLadder`: `domain`, `ladder`) on
    `TaxonomyDefinition`. `deliveryLadder` stays the tenant default.
  - optional `domain` on `SetDeliveryLadderOperation`, to set (or, with an
    empty ladder, remove) one domain's ladder.

  Taxonomy proposals are now gated by every domain owning a type or ladder they
  touch, and always include the human gate for each.

- 089e10e: Experimental MCP binding (`MCP-SPEC.md`): the tool contract a runtime serves
  over the Model Context Protocol so assistants and externally hosted agents
  can work inside a Meridian system. All of it is experimental and additive:
  - new module `mcp.ts`: `McpToolName`, `McpPermissionTier` (`read`,
    `propose`), `ExternalAgent`, `McpToolInputs` / `McpToolOutputs` for 19
    `meridian_*` tools, `McpHumanGateHandoff`, `McpToolError`.
  - `WorkItemClaim` (claim with lease) and `WorkItemLink` (pull request,
    branch, CI run, session), with optional `WorkItem.claim` and
    `WorkItem.links` (`WORK-ITEM-SPEC.md` §8).

  No tool approves, rejects, records a review, or changes gates, budgets,
  stewards, or membership.

- 599e0b8: Spawned agents act as themselves (MCP binding 1.0.0-draft.3). `Attribution`
  and `ExternalAgent` gain an optional `spawnedBy` (`SpawnAttribution`): who
  started an agent, recorded as provenance only, so the agent does not act for
  its spawner, and the spawner is not excluded from approving its work by that
  alone. `meridian_inbox` now serves agents that act for no one with their own
  entries, including the new `work_item_transition_requested` kind, instead of
  `permission_denied`. The conformance suite adds `spawned-agent-identity`
  (MCP-SPEC.md §9 scenario 10), run when the target provides `spawnedAgent()`.

### Patch Changes

- 089e10e: MCP binding 1.0.0-draft.2 (`MCP-SPEC.md`), resolving conformance review
  findings. Types: `McpFeedbackSignalInput` makes the server-set `tier`
  optional, and a `competing_context` signal's `context.sourceAgentId` too
  (new `McpCompetingContextInput`, `McpCompetingContextSignalInput`); doc
  comments state that `renewedClaims` is always present for a heartbeat, that
  `pendingReviewReasons` covers the escalated items on the page, and that
  only an unexpired claim is shown. Conformance: `observer-cannot-create`
  requires reason `not_participant`; `claim-after-lease-expiry` requires an
  expired claim to be omitted; `heartbeat-extends-lease` requires
  `renewedClaims: []` from a heartbeat with nothing to renew (sent without
  `tier`); `foreign-agent-id-rejected` also rejects a foreign
  `sourceAgentId`; `transition-applied-and-release` requires
  `invalid_argument`/`invalid_transition` when leaving `cancelled`.

## 0.7.0

### Minor Changes

- 225a231: Review provenance, risk, and model attribution for knowledge proposals
  (`KNOWLEDGE-SPEC.md` §8.2). All of it is experimental and additive:
  - optional `basis` (`ReviewBasis`: `written` or `decided`, `standsInFor`,
    `probability`) on `ProposalReview`. A decided review never stands alone
    before an unattended apply.
  - optional `risk` (`ProposalRisk`) on `SpecChangeProposal`. It may add a
    human gate (`escalated`), but never removes one or rejects.
  - optional `model` (`ModelAttribution`: model, `default`/`pinned`/`routed`,
    router, probability) on `Attribution`.

## 0.6.0

### Minor Changes

- c03135d: Knowledge model additions found while building Shuttle's knowledge base (all `@experimental`, additive):
  - `MoveSectionOperation` (`move_section`) joins `SpecChangeOperation`: move a section after a sibling, first, or last, optionally under a new parent, keeping its id, content, and links. Collaborative drafts can now express reordering.
  - `ProposalConflict` gains optional `baseText`, `headText`, and `proposedText`, so a section conflict carries all three sides instead of packing them into `detail`.
  - `NodeTypeMigration` gains optional `valueMap` (per field, old value → new value), so a narrowed or renamed enum can be migrated instead of failing the dry run.

  `KNOWLEDGE-SPEC.md` §3.3, §8.1, and §9.1 are updated to match.

## 0.5.0

### Minor Changes

- 1c5d370: Collaborative drafting of knowledge proposals (`KNOWLEDGE-SPEC.md` §8.4):
  add experimental `ProposalDecision`, and optional `contributors` and
  `decisions` on `SpecChangeProposal` and `TaxonomyChangeProposal`.
  Contributors to a draft cannot pass its human gate.
- 73a43b1: Add the experimental knowledge model (`knowledge.ts`, see
  `specs/patterns/KNOWLEDGE-SPEC.md`): a tenant-defined, versioned taxonomy
  (`TaxonomyDefinition`, `NodeType`, `RelationType`, `NodeTypeMigration`),
  the knowledge graph (`KnowledgeNode`, `Relation`), living specs
  (`Spec`, `SpecSection`, `SpecRevision`), spec impact (`SpecImpact`,
  `SpecImpactEntry`), and gated change proposals (`SpecChangeProposal`,
  `TaxonomyChangeProposal`, `ProposalReview`, `ProposalConflict`), plus the
  `SpecImpactInferrer` extension point. All new types are `@experimental`.

  `WorkItem` gains optional, experimental `parentId`, `typeId` and
  `specImpact` fields. The stable `WorkItemType` union is unchanged: the
  default ladder's `program` and `project` rungs are taxonomy types that map
  to `initiative`, with the tenant type in `typeId`.

- 34f3181: Resolve the knowledge model's open questions (`KNOWLEDGE-SPEC.md` §15):
  add experimental `ProposalGateConfig` / `ProposalKind` and the optional,
  experimental `Domain.proposalGates` field for gating spec and taxonomy
  change proposals, and optional `SpecSection.owningDomain` for sections
  owned by a different domain than their spec.

## 0.4.4

### Patch Changes

- 8517863: Publish `src/` alongside `dist/`. The emitted `.js.map` and `.d.ts.map`
  files point at `../src/*.ts`, which wasn't in the tarball, so stack traces
  and "go to definition" in adopters' editors resolved to missing files.

## 0.4.3

### Patch Changes

- a3d91a5: No-op patch to exercise the fixed OIDC publish path.

  The Release workflow's publish job now uses Node 24 (which ships
  npm 11.x natively) instead of attempting to upgrade Node 22's
  bundled npm 10.x in place. The in-place upgrade path hit a
  `Cannot find module 'promise-retry'` race on the GH runner
  that --force didn't resolve.

  After this lands, every `@loom-loyalty/meridian-*` package gets
  published with signed provenance via the full Trusted Publishers
  OIDC pipeline.

## 0.4.2

### Patch Changes

- 85c31fc: Verify Trusted Publishers OIDC flow across every package.

  No-op patch bump that forces every `@loom-loyalty/meridian-*`
  package to republish via the OIDC + Trusted Publishers pipeline.

  Why a deliberate no-op bump: the first real publish run
  (changesets published via `gh workflow run release.yml` from
  PR #38) 404'd on `meridian-conformance` and
  `meridian-runtime-cloudflare`. npm returns 404 (not 403) when a
  Trusted Publisher config is missing or mismatched for a specific
  package — confusingly, "package not found" covers both "doesn't
  exist" and "exists but no TP entry matches". That first run
  confirmed OIDC tokens mint correctly and provenance attestations
  land in Sigstore (indices 1360301067, 1360301068) — just the
  per-package TP entries were incomplete.

  TP is now configured on all six. This changeset exercises each
  one so we verify the full pipeline in one run:
  - 6 separate npm publishes, each with its own OIDC token
  - 6 separate provenance attestations in Sigstore
  - 6 registry entries bumped by a patch version

  If any single package 404s on this run, that's the one with a
  TP config problem — isolated signal instead of hoping subsequent
  changesets happen to touch it.

  Adopter-facing change: none. No code changes in this commit; the
  behavior is identical across all 6 packages.

## 0.4.0

### Minor Changes

- 81a0e39: M4a: Shared-secret bearer auth for `createMeridianWorker`.

  Before this, the worker was fully open — anyone who guessed the URL
  could spawn agents, send messages, terminate. The M3 examples
  warned adopters to keep the URL private; now the runtime can
  enforce auth itself.

  **Adopter API**

  ```ts
  createMeridianWorker({
    agents: [...],
    auth: { bearer: env.MERIDIAN_ADMIN_TOKEN },
  });
  ```

  When `auth.bearer` is set, every mutation route on the built-in
  surface (`POST /agents/:id/spawn`, `DELETE /agents/:id`,
  `POST /agents/:id/messages`, `POST /agents/:id/broadcast`,
  `POST /agents/:id/inbox/drain`) requires
  `Authorization: Bearer <token>` or rejects with a `MRD-CF-AU-*`
  code. Reads (`GET /`, `GET /.well-known/agent-card.json`,
  `GET /agents/:id`, `GET /agents/:id/inbox`) stay open — discovery
  and polling don't need a secret.

  When `auth.bearer` is absent or empty, the worker stays open (same
  behavior as before M4a). Adopters running publicly MUST configure
  auth or restrict via Cloudflare Access / private URL.

  Custom routes (passed via `config.routes`) are NOT auto-gated —
  adopters call `enforceBearer(req, config.auth)` explicitly at the
  top of any handler that needs it. Keeps public custom endpoints
  (`/conformance`, `/healthz`) working without reconfiguration.

  **AgentCard `securitySchemes`**

  `GET /.well-known/agent-card.json` now populates `securitySchemes`
  when auth is enabled:

  ```json
  {
    "securitySchemes": {
      "bearer": {
        "type": "http",
        "scheme": "bearer",
        "description": "Shared-secret bearer token. ..."
      }
    }
  }
  ```

  A2A-aware clients can discover the required scheme without a
  separate probe. An empty `securitySchemes: {}` object is now an
  explicit signal that the worker is open — adopters who forgot to
  configure auth see this on their smoke check.

  **New error codes (MRD-CF-AU-\*)**

  All three map to HTTP 401 with `category: "unauthenticated"`.
  - `MRD-CF-AU-001` — no Authorization header on a gated route
  - `MRD-CF-AU-002` — Bearer token doesn't match the configured secret
  - `MRD-CF-AU-003` — Authorization header uses a non-Bearer scheme

  Token comparison is constant-time (XOR accumulation over UTF-8 bytes)
  so timing attacks against the secret don't work by default.

  **New exports**

  From `@loom-loyalty/meridian-runtime-cloudflare`:
  - `enforceBearer(req, config.auth)` — call from custom route handlers
    to gate them the same way built-ins are gated
  - `AuthConfig`, `BearerAuthConfig` types

  **Types-package update**

  `ErrorCategory` gains `"unauthenticated"` (minor bump).
  Pre-existing `permission_denied` stays for authorization failures
  (AuthZ, not AuthN); the new category covers `no-valid-credential`
  paths. Matches gRPC status-code conventions.

  **Test totals**
  - `runtime-cloudflare`: 105 → 114 tests green (+9 auth tests covering
    missing header, wrong scheme, wrong token, correct token accepted,
    constant-time byte-level rejection, empty-bearer = disabled,
    AgentCard securitySchemes in both modes, read routes stay open).

  **v0.1 scope gates**
  - Only shared-secret bearer. OIDC / OAuth2 / custom `AuthPlugin`
    interface lands in v0.1.5 when a real second implementation
    stabilizes the interface (eng-review decision 2026-04-21).
  - No WebSocket transport auth yet. Current worker has no WebSocket
    endpoint (/admin/tail WebSocket lands in M4b alongside admin
    routes).

  **Next**
  - M4b: admin routes (`/admin/agents/:id/inspect`, `/admin/domains`,
    `/admin/domains/:id/queue`) — all bearer-gated via the same
    helper.
  - M4c: `packages/meridian-cli` — `meridian init/gen-token/demo/doctor`
    - admin clients (`inspect/tail/queue/domains`) with token handling.

- ab88293: M6: Opt-in multi-tenancy for `createMeridianWorker`.

  Adopters can now run one Meridian runtime across multiple tenants
  without forking. Tenancy is **off by default** — existing deploys
  upgrading from M5 see no change to their DO addresses, registry
  keys, or `AgentHandle` shape. Multi-tenant adopters (Shuttle and
  similar) opt in by providing a `TenantAuthorizer`.

  **Adopter API**

  ```ts
  import {
    createMeridianWorker,
    type TenantAuthorizer,
  } from "@loom-loyalty/meridian-runtime-cloudflare";

  class JwtTenantAuthorizer implements TenantAuthorizer {
    async resolveTenantId(req: Request): Promise<string> {
      const { tid } = await verifyJwt(req);
      return tid;
    }
  }

  export default createMeridianWorker({
    agents: [...],
    tenancy: { authorizer: new JwtTenantAuthorizer() },
  });
  ```

  **Server-enforced isolation invariants (tenancy on)**
  1. **DO namespacing** — `env.AGENT.idFromName("${tenantId}::${agentId}")`.
     Same agentId under two tenants maps to two distinct DOs with
     their own SQLite, alarms, inbox.
  2. **Registry scoping** — each tenant gets its own RegistryDO shard
     keyed `${tenantId}::default`. `registry.list()` has zero
     cross-tenant leakage by construction.
  3. **Cross-agent send containment** — when agent A sends to "B",
     the target DO is resolved under A's own tenantId (stored in meta
     at spawn). Sending into another tenant's namespace is impossible.
  4. **Broadcast containment** — broadcasts query only the sender's
     tenant-scoped registry shard.
  5. **Admin route scoping** — `GET /admin/domains` and
     `GET /admin/agents/:id` call the authorizer before reading. A
     tenant-B caller asking about tenant-A's agent gets 404
     `MRD-CF-LC-002`.
  6. **Spawn body cannot spoof tenant** — the worker forces the
     authorizer-resolved `tenantId` onto the spawn config.
  7. **Handle carries `tenantId`** — `AgentHandle` responses from a
     tenant-aware worker include `tenantId`; single-tenant handles
     omit it.

  **Types-package update**
  - `SpawnConfig.tenantId?: string` — optional, additive
  - `AgentHandle.tenantId?: string` — optional, additive (absent on
    single-tenant runtimes, present on multi-tenant)

  **New exports from `@loom-loyalty/meridian-runtime-cloudflare`**
  - `TenantAuthorizer` interface
  - `SingleTenantAuthorizer` — default (returns `"default"`)
  - `TenancyConfig`, `TenantContext` types
  - `scopedAgentName(agentId, tenant)` — exposed for adopters who
    need to compute DO names outside the built-in routes
  - `scopedRegistryKey(tenant)` — exposed for the same reason

  **Backward compatibility**

  Single-tenant mode is bit-for-bit identical to M5. When `tenancy`
  is undefined:
  - DO names stay `env.AGENT.idFromName(agentId)` — no prefix
  - Registry shard stays `"default"`
  - `AgentMeta` omits `tenantId`
  - `AgentHandle` omits `tenantId`

  No migration needed for existing adopter deploys.

  **Test totals**
  - `runtime-cloudflare`: 123 → 129 tests green (+6 tenancy tests
    covering DO namespace isolation, admin `/domains` per-tenant
    listing, cross-tenant inspect returns 404, `tenantId` on handles,
    single-tenant fallback, `SingleTenantAuthorizer` stub behavior).

  **v0.1 scope gates (deferred to v0.1.5)**
  - `TenantLimits.maxCostUsd` aggregate caps across agents in a
    tenant — per-agent `ResourceLimits` still enforced today
  - Analytics Engine `meridian.tenant_id` dimension tag on metrics
    (plumbed through `obs.metric` tags, but not auto-tagged per
    request yet — adopters can add it manually via the adopter-facing
    `AgentContext.obs.metric` tag arg)
  - Tenant provisioning flow, cross-region routing, spawn-bomb rate
    limiting — Shuttle (multi-tenant operator) territory

## 0.3.0

### Minor Changes

- 0784199: Resolve two spec drifts flagged during runtime-cloudflare v0.1 planning.

  **`InsightFeedback.summary`** — narrative examples in
  `MERIDIAN-IN-PRACTICE.md` Ch 1 use a single `summary` field, but the type
  only defined `message` + `category`. Add `summary?: string` as the
  preferred narrative form. `message` and `category` become optional to
  keep backward compatibility with earlier draft implementations;
  producers SHOULD supply at least one of the three forms.

  **`DomainBudget.lastUpdatedAt`** — the priority engine explainer already
  threads a `readAt` timestamp through its budget staleness annotation,
  and DOMAIN-SPEC §3 requires `currentSpendUsd` freshness to be
  observable. Expose that freshness on the domain budget directly via an
  optional `lastUpdatedAt: Timestamp` field. Non-breaking, additive;
  explainers can now read the value off the domain object instead of
  needing a separate parameter.

  Both changes are additive at the type-shape level. Existing in-repo
  consumers continue to typecheck. External consumers on TypeScript
  strict mode that destructure `insight.message` or `insight.category`
  into variables typed as `string` will see `string | undefined` after
  this bump and need to add a null check. No known external consumers
  exist at this pre-1.0 stage; tagging as minor rather than major on
  that basis. If we learn of downstream consumers during v0.1.x, we
  will re-evaluate.

## 0.2.0

### Minor Changes

- b6d540f: Initial publication of the priority engine data contracts and reference
  implementation alongside spec `v1.0.0-draft.5`.
  - `@loom-loyalty/meridian-types` gains the priority-engine surface:
    `WeightProfile`, `DomainPriorityConfig`, `CircuitBreakerConfig`,
    `AgentPriorityQuery`, `AgentPriorityResponse`, `PrioritizedWorkItem`,
    `PriorityLearner`, `PriorityAnnotation`, `WeightDelta`, `Duration`.
    `Domain` gains optional `priorityConfig`. `CostEstimate` gains optional
    `providedBy` / `estimatorAgentId` / `estimatedAt` for the
    detector/estimator handoff. `ErrorCategory` converted from a TypeScript
    `enum` to a string literal union; `MessageType` converted from a
    TypeScript `enum` to a `const` object + derived numeric union
    (both changes are API-compatible for callers using literal values).
  - `@loom-loyalty/meridian-wire` adds `PRIORITY_QUERY` (0x40) and
    `PRIORITY_RESPONSE` (0x41) message types.
  - `@loom-loyalty/meridian-priority-reference` is published for the
    first time. Reference WSJF-derived engine with circuit-breaker,
    explainer, three default weight profiles, `NoOpLearner`.
