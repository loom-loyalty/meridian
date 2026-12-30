# Meridian MCP Binding Specification

**Version:** 1.0.0-draft.5
**Status:** Draft (experimental)
**Date:** December 2026
**License:** CC BY 4.0

> Meridian is the protocol for systems where agents operate, humans steward, and costs are visible in real time. It defines the wire format, runtime primitives, feedback contract, and skill declaration that let mixed agent-and-human organizations run lean — small teams of stewards setting direction and gating decisions, while domain agents handle operational work within visible budgets.

This document defines an experimental binding of Meridian to the [Model Context Protocol](https://modelcontextprotocol.io) (MCP): a catalogue of tools, with names, inputs, outputs, and permission rules, that any conformant runtime can serve so that AI assistants and externally hosted coding agents can work inside a Meridian system. Through it they read the inbox, board, specs, and taxonomy; claim, create, and move work; report heartbeats and cost while they work; declare spec impact; propose spec and taxonomy changes; ask questions, talk in threads, and share files; and emit feedback. The binding is an operating pattern; see the [`README.md`](README.md) in this directory for the core/patterns boundary. It defines a contract only, not a server. All types referenced here live in `@loom-loyalty/meridian-types` (module `mcp.ts`, plus `WorkItemClaim` and `WorkItemLink` in `work-item.ts`) and are `@experimental`.

---

## 1. Purpose

Meridian agents are spawned by a runtime and talk to each other in MessagePack frames. A lot of real work is now done by agents that a Meridian runtime did not spawn: a coding session in a terminal or a cloud sandbox, or a chat assistant working with a person. These agents already speak MCP. Without a shared binding, each runtime would invent its own tool names and shapes, and each would have to decide again what such an agent may do: whether it may approve its own work, move gated items, or change budgets.

This specification fixes those answers once:

- **One tool catalogue.** The same `meridian_*` tools, with the same inputs and outputs, on any conformant runtime. An assistant configured against one runtime works against another.
- **Two permission tiers.** `read` and `propose`. Nothing in the binding approves, rejects, or reconfigures.
- **Existing shapes.** Tools return the types the other specs already define (`WorkItem`, `PrioritizedWorkItem`, `Spec`, `SpecChangeProposal`, `FeedbackSignal`, `Domain`). The binding adds request and response envelopes, a claim-with-lease, and artifact links, and nothing else.

---

## 2. Relationship to the wire protocol

MCP carries JSON-RPC over stdio or Streamable HTTP. The [wire protocol](../core/WIRE-PROTOCOL-SPEC.md) carries MessagePack over WebSocket. The two do not compete:

- **The MCP server is an LLM boundary.** The wire protocol already decodes payloads to minified JSON where content enters a model's context (WIRE-PROTOCOL-SPEC.md §6, `payloadToJSON()`). An MCP tool result is exactly such an injection point: its consumer is a model. The binding moves that conversion from inside an agent to the edge of the runtime.
- **Agent-to-agent traffic stays MessagePack.** An MCP client is never a peer on the WebSocket mesh. It does not send or receive frames. When a tool call causes work inside the runtime (a priority query, a feedback route, a reviewer agent picking up a proposal), that traffic uses the wire protocol as usual.
- **Same data model.** MessagePack and JSON share a data model (maps, arrays, strings, numbers, null), so every type in this binding round-trips between the two without a separate schema. Binary data does not appear in any tool shape.

Tool results SHOULD be compact: servers SHOULD serialize text content as minified JSON, as `payloadToJSON()` does.

---

## 3. External agents

### 3.1 Identity

The [runtime spec](../core/RUNTIME-SPEC.md) assumes agents it spawns. An **external agent** is an agent the runtime did not spawn and does not host: a coding session, a chat assistant, a CI bot. It participates in Meridian only through this binding.

An external agent is described by an `ExternalAgent`:

| Field         | Type                 | Meaning                                                                                                  |
| ------------- | -------------------- | -------------------------------------------------------------------------------------------------------- |
| `agentId`     | `AgentId`            | Minted by the runtime when it issues the token, e.g. `claude-session:01J…`. Never chosen by the client.  |
| `host`        | `ExternalAgentHost`  | `kind` (free-form, e.g. `cli`, `cloud_session`, `chat`), optional `label`, optional `sessionUrl`         |
| `onBehalfOf`  | `string`             | The human the agent acts for, when it acts for one                                                       |
| `spawnedBy`   | `SpawnAttribution`   | Who started the agent, when someone did: a person, another agent, or a system component. Provenance only |
| `memberships` | `DomainMembership[]` | Declared participation per [`DOMAIN-SPEC.md`](DOMAIN-SPEC.md) §4: `participant` or `observer`            |
| `permissions` | `PermissionScope`    | Service patterns and domains this token may touch (§4)                                                   |
| `tier`        | `McpPermissionTier`  | `read` or `propose` (§4)                                                                                 |
| `issuedAt`    | `Timestamp`          | Token issue time                                                                                         |
| `expiresAt`   | `Timestamp`          | Optional token expiry                                                                                    |

The runtime records every write made through the binding with the `Attribution` `{ kind: "agent", id: agentId, onBehalfOf, spawnedBy }`. Clients MUST NOT be able to set or override attribution: no tool input carries an `author`, `createdBy`, `declaredBy`, or `reviewer` field, and servers MUST ignore such fields if sent. An `Attribution.model` reported by the client is informational and MUST NOT affect authorization.

An external agent is an agent for every purpose in the other specs. In particular it **can never record a `human_gate` review**, including when it acts on behalf of a steward ([`KNOWLEDGE-SPEC.md`](KNOWLEDGE-SPEC.md) §11). A proposal authored by an agent acting for a steward cannot be approved at the human gate by that steward; another steward of the domain must approve it.

**Spawned agents act as themselves.** A person's session, a coordinator, or a scheduler may start an agent, for example a coding session for one work item. The runtime records who did in `spawnedBy` when it issues the agent's token; the client never chooses it. `spawnedBy` is provenance, not authority:

- The agent does not act for its spawner. Without `onBehalfOf`, its writes are its own, its effective access comes from its own memberships (§4.3), and its inbox is its own (§5.1).
- The spawner is not one of the people its work is excluded from: a human who spawned an agent MAY approve that agent's proposals and gated transitions at the human gate, if they are otherwise eligible (KNOWLEDGE-SPEC.md §11). Runtimes MAY require a different approver, and SHOULD show `spawnedBy` to the person deciding.
- A runtime SHOULD NOT give a spawned agent memberships in domains its spawner could not act in when it was spawned.
- An agent that acts for a person is still recorded with `onBehalfOf`, and the rules above for `onBehalfOf` apply unchanged. A runtime MAY record both.

### 3.2 Authentication

How the token is issued is implementation-defined. Remote servers SHOULD follow MCP's authorization profile (OAuth 2.1). Each token resolves to one `ExternalAgent`. A runtime MAY mint one agent per session, per client registration, or per human and client pair; the first gives the most precise attribution and is RECOMMENDED for coding sessions.

---

## 4. Permissions

### 4.1 Tiers

| Tier      | Grants                                                                                  |
| --------- | --------------------------------------------------------------------------------------- |
| `read`    | The read tools (§5.1)                                                                   |
| `propose` | The read tools and the propose tools (§5.2): create, move, claim, link, propose, report |

There is no third tier. Approving, rejecting, and reconfiguring are not available through the binding at any tier (§6).

A runtime that issues OAuth scopes maps them onto the tiers; for example, scopes named `kb:read` and `kb:propose` map to `read` and `propose`.

### 4.2 Mapping to PermissionScope

The tier is enforced through `PermissionScope.services` ([`RUNTIME-SPEC.md`](../core/RUNTIME-SPEC.md) §3). Each tool has the service name `meridian.<tier>.<tool>`, where `<tool>` is the tool name without its `meridian_` prefix: `meridian.read.inbox`, `meridian.propose.claim_work_item`. The `read` tier is the pattern `meridian.read.*`; the `propose` tier is `meridian.read.*` and `meridian.propose.*`. A runtime MAY grant narrower patterns (for example, propose tools except `propose_taxonomy_change`).

### 4.3 Effective access

The effective access of a call is the intersection of:

1. the token's tier and `PermissionScope.services`;
2. `PermissionScope.domains` (empty means every domain the agent is a member of);
3. the agent's declared `memberships`, and, when the agent acts for a human, that human's own memberships: `observer` allows read tools only; `participant` allows propose tools too.

This is the invocation-scope rule of RUNTIME-SPEC.md §4.5 applied to external agents: a token can never do more than the human it acts for. Servers SHOULD list in `tools/list` only the tools the token's tier permits. Every `meridian_*` tool of §5 MUST still answer a call with a tool result, whether or not the server lists it for the token: a call outside the effective access is an `isError` tool error with `permission_denied`, reason `tier_required` when the tier does not grant the tool and `not_participant` when the agent (or the human it acts for) is an observer or not a member of a domain the call acts on. Only names outside the catalogue may fail as JSON-RPC unknown-tool errors (§7).

Objects a call may read are scoped by owning domain, as KNOWLEDGE-SPEC.md §11 describes. Tenant isolation applies unchanged: no tool returns or links objects across tenants.

---

## 5. Tool catalogue

All tools are named `meridian_<verb>_<noun>` in `snake_case`. The prefix `meridian_` is reserved for tools defined here; a runtime's own extra tools MUST use another prefix and are still bound by §6.

| Tool                               | Tier      | Purpose                                                              |
| ---------------------------------- | --------- | -------------------------------------------------------------------- |
| `meridian_inbox`                   | `read`    | What needs the caller: gates, blocked work, budget alerts            |
| `meridian_list_work_items`         | `read`    | The board: filtered, sorted, paginated work items with priority      |
| `meridian_get_work_item`           | `read`    | One work item with its context bundle                                |
| `meridian_search`                  | `read`    | Text search across work items, nodes, specs, sections, and proposals |
| `meridian_get_spec`                | `read`    | A spec at head or at a revision, optionally only some sections       |
| `meridian_get_taxonomy`            | `read`    | The taxonomy, optionally resolved for one domain                     |
| `meridian_get_domain`              | `read`    | Stewards, budget, gates, proposal gates, and priority weights        |
| `meridian_get_proposal`            | `read`    | A spec or taxonomy change proposal with its human-gate handoff       |
| `meridian_get_trace`               | `read`    | The chain from criteria to builds, deployments, and verification     |
| `meridian_get_question`            | `read`    | A question with its options and every answer so far                  |
| `meridian_list_threads`            | `read`    | Threads the caller can read, with unread counts                      |
| `meridian_read_thread`             | `read`    | A thread, opened by its id or by any message number in it            |
| `meridian_get_file`                | `read`    | A shared file: text, a small image, or a short-lived link            |
| `meridian_create_work_item`        | `propose` | Create a work item in `proposed`                                     |
| `meridian_transition_work_item`    | `propose` | Change status with a note; gated transitions return `pending`        |
| `meridian_claim_work_item`         | `propose` | Take a lease on a work item before working it                        |
| `meridian_renew_claim`             | `propose` | Extend a lease the caller holds                                      |
| `meridian_release_work_item`       | `propose` | Give up a lease                                                      |
| `meridian_link_artifact`           | `propose` | Attach a pull request, branch, CI run, session, or other link        |
| `meridian_declare_impacts`         | `propose` | Declare the specs and sections a work item will change               |
| `meridian_propose_spec_change`     | `propose` | Open a spec change proposal                                          |
| `meridian_propose_taxonomy_change` | `propose` | Open a taxonomy change proposal                                      |
| `meridian_withdraw_proposal`       | `propose` | Withdraw a proposal the caller authored                              |
| `meridian_emit_feedback`           | `propose` | Emit a heartbeat, cost, error, metric, insight, or competing context |
| `meridian_ask_question`            | `propose` | Ask a person to settle something, with options and a recommendation  |
| `meridian_answer_question`         | `propose` | Record the answer of the person the caller acts for                  |
| `meridian_withdraw_question`       | `propose` | Take back a question the caller asked                                |
| `meridian_start_thread`            | `propose` | Start a thread about a spec, proposal, work item, or domain          |
| `meridian_post_message`            | `propose` | Post to a thread                                                     |
| `meridian_share_file`              | `propose` | Post a small file, or get a one-time upload for a larger one         |
| `meridian_remove_content`          | `propose` | Remove a message or file the caller posted                           |

The input and output of each tool are `McpToolInputs[name]` and `McpToolOutputs[name]` in `mcp.ts`. Read tools MUST set the MCP annotation `readOnlyHint: true`. Propose tools set `readOnlyHint: false` and `destructiveHint: false`, except `meridian_withdraw_proposal` and `meridian_remove_content`, whose effects are terminal (`destructiveHint: true`). A read marker (§5.7) is the reader's own bookmark, not content, so moving it does not make `meridian_read_thread` anything but a read tool.

Propose tools that create something accept an optional `idempotencyKey`. A server that sees the same key from the same agent within 24 hours MUST return the original result instead of creating a second object.

### 5.1 Read tools

**`meridian_inbox`** — entries that need the caller. For an agent that acts on behalf of a human, these are the human's entries: every kind below except `work_item_transition_requested`. For an agent that acts for no one, they are the agent's own: `work_item_transition_requested`, `thread_unread`, and `blocked_work_item` and `proposal_conflicted` for its own claims and proposals. An agent's inbox never lists entries for its spawner.

| Entry kind                       | When it appears                                                                                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proposal_awaiting_human_gate`   | A proposal is `in_review` at `human_gate` and the human is an eligible approver (a steward of a touched domain, in `approvers` if set, and not excluded by KNOWLEDGE-SPEC.md §11) |
| `work_item_awaiting_human_gate`  | A work item's transition is pending at a `human_gate` the human may approve                                                                                                       |
| `blocked_work_item`              | A work item the human stewards (listed in the item's node `stewards`, or a steward of its domain when none is listed) is blocked                                                  |
| `proposal_conflicted`            | A proposal authored by the human, or by an agent on their behalf, is `conflicted` and needs a rebase                                                                              |
| `budget_alert`                   | A domain the human stewards has `currentSpendUsd / monthlyLimitUsd ≥ alertThreshold`                                                                                              |
| `work_item_transition_requested` | Agent inbox only: a transition the agent requested waits at a human gate. `handoff.subject.to` is the requested status                                                            |
| `question_waiting`               | A question is `open` and the human is one of its `addressees`, or a steward of the owning domain when it names none ([`CONVERSATION-SPEC.md`](CONVERSATION-SPEC.md) §3.1)         |
| `thread_unread`                  | A thread has messages the reader has not read. One entry per thread, with `unreadCount` (CONVERSATION-SPEC.md §4.2)                                                               |

Input: optional `kinds`, `domain`, `cursor`, `limit`. Output: `McpInboxOutput` with the resolved `principal` (`McpPrincipal`: the caller's agent attribution, including `onBehalfOf` and `spawnedBy`, its tier, and its domain roles), `entries`, and `nextCursor`. Order is implementation-defined; entries that wait on the human's gate SHOULD come first.

**`meridian_list_work_items`** — the board. A board view, not a pull query: unlike `PRIORITY_QUERY`, it includes `proposed` and escalated items so people can see them.

| Input field          | Meaning                                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `domain`             | Items whose `domains` include it                                                                                                  |
| `scopeNodeId`        | Items in the containment subtree (`parentId`) of a node. For a non-delivery node, items directly related to it and their subtrees |
| `typeIds`, `types`   | Tenant ladder types (`WorkItem.typeId`) and built-in `WorkItemType` values                                                        |
| `ladderRung`         | 0-based position on the domain's resolved ladder (KNOWLEDGE-SPEC.md §6), or on the default ladder without `domain`                |
| `statuses`           | Default: every status except `done` and `cancelled`                                                                               |
| `blocked`            | Only items with (or without) a `McpBlockedReason`                                                                                 |
| `claimed`            | Only items with (or without) an unexpired claim                                                                                   |
| `sort`, `order`      | `priority` (default, desc), `cost_of_delay` (desc), `cost_to_build` (asc), `net_value` (desc)                                     |
| `costBasis`          | `own` (default) or `rollup`                                                                                                       |
| `includeExplanation` | As in `AgentPriorityQuery`. Default `true`                                                                                        |
| `cursor`, `limit`    | Pagination (§8)                                                                                                                   |

Output: `McpListWorkItemsOutput`, which mirrors `AgentPriorityResponse` ([`PRIORITY-ENGINE-SPEC.md`](PRIORITY-ENGINE-SPEC.md) §2.3): `items`, `pendingReviewReasons`, `domainBudgetStatus`, `queriedAt`, plus `nextCursor`. Each page's `pendingReviewReasons` carries the competing contexts of the escalated items on that page. Each item is a `McpWorkItemEntry`, a `PrioritizedWorkItem` with optional `rollup`, `blocked`, and `claim`.

- `priorityScore` is `null` for an item the engine did not score. The reason is `priorityAnnotation` (`escalated`, `circuit_breaker`) or the status (`proposed` and terminal items are not scored, WORK-ITEM-SPEC.md §6). With `sort: "priority"`, unscored items come last.
- `cost_of_delay` sorts by `costOfNotBuilding.amountUsd`; `net_value` by `costOfNotBuilding.amountUsd − costToBuild.amountUsd`. With `costBasis: "rollup"`, both use the rolled-up totals.
- `rollup` (`McpCostRollup`) totals the item and all of its non-cancelled descendants: `costToBuildUsd`, `costOfNotBuildingUsd`, `itemCount`, and `unestimatedCount` (descendants still in `proposed`). A parent's cost of not building may already include its children's, so rolled-up cost of not building is an upper bound. `costBasis` never changes `priorityScore`.
- `claim` is the item's unexpired claim and is authoritative. Wherever a server presents a `WorkItem` (here, in `meridian_get_work_item`, and in any output), `WorkItem.claim` MUST show only an unexpired claim: it is omitted once the lease has expired or been released.
- `blocked` lists `McpBlockedReason`s: `escalated`, `circuit_breaker` (PRIORITY-ENGINE-SPEC.md §3, §4), `awaiting_human_gate`, `dependency` (implementation-defined, typically an unfinished item it depends on), `other`.

**`meridian_get_work_item`** — input `workItemId`, optional `includeExplanation`. Output `McpWorkItemContext`:

| Field               | Meaning                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `item`              | The `McpWorkItemEntry`, with `claim` and `links`                                                                               |
| `ancestors`         | The `parentId` chain, root first                                                                                               |
| `childCount`        | Number of direct children                                                                                                      |
| `childStatusCounts` | Direct children by `WorkItemStatus`                                                                                            |
| `inferredImpact`    | Impact the runtime infers through its `SpecImpactInferrer` (KNOWLEDGE-SPEC.md §7.2), beside the declared `workItem.specImpact` |
| `relatedSpecs`      | `McpRelatedSpec`s: specs named by impact (declared or inferred) and specs attached to the item's node                          |
| `proposals`         | `McpProposalSummary`s of proposals whose `workItemId` is this item                                                             |
| `actualCost`        | `McpActualCost`: cost reported against the item so far (§5.3), total and per domain                                            |
| `handoff`           | When a transition of this item waits at a human gate, the `McpHumanGateHandoff` (§6)                                           |

**`meridian_search`** — input `query`, optional `kinds` (`work_item`, `node`, `spec`, `section`, `proposal`), `domain`, `cursor`, `limit`. Output: `McpSearchHit`s (`kind`, `id`, `title`, `snippet`, `domain`, and for sections `specId`). Ranking, matching, and the index are implementation-defined (KNOWLEDGE-SPEC.md §13).

**`meridian_get_spec`** — input `specId`, optional `revisionId` (default: head) and `sectionIds` (default: all; a listed section brings its descendants). Output: `spec`, the `revision` without its sections, the `sections` selected in document order, `isHead`, and the ids of open proposals on the spec.

**`meridian_get_taxonomy`** — input optional `version` (default: current) and `domain`. Output: the `TaxonomyDefinition`, plus, with `domain`, a `McpResolvedTaxonomy`: the domain's `ladder` and whether it came from `domainLadders` or the default (`ladderSource`), and the node and relation types split into those the domain owns and the shared ones (KNOWLEDGE-SPEC.md §3, §6).

**`meridian_get_domain`** — input `domain`. Output `McpDomainView`: id, name, description, `stewards`, `budget`, `gates`, `proposalGates`, `priorityConfig`, the resolved `weightProfile`, and the caller's `role` in the domain. Servers MAY omit `Steward.email`.

**`meridian_get_proposal`** — input `proposalId`. Output `McpProposalView`: `kind` (`spec_change` or `taxonomy_change`), the full `proposal`, and, while it waits at the human gate, the `handoff`.

**`meridian_get_trace`** — input `query`, a `DeliveryTraceQuery` naming where to start: a criterion (`specId`, `criterionId`), a work item, a build, a deployment, or a knowledge node. Output `McpGetTraceOutput`: the `trace` (`DeliveryTrace`, DELIVERY-SPEC.md §7), which echoes the `query` and lists the `criteria` on the chain with their standing for each build and deployment on it (`standings`), the accepted proposals that added or last changed them (`proposalIds`), the `workItemIds`, and the `builds`, `deployments`, and `runs`; plus `truncated` when the server left records out to bound the result. Every list is present and MAY be empty. A runtime that stores no delivery records still serves the tool, with empty `builds`, `deployments`, and `runs`. The trace is a read: it carries no authority and records nothing.

`meridian_get_trace` is bound by the disclosure rules of DELIVERY-SPEC.md §7.1, on top of the effective access of §4.3:

- A starting object that does not exist, or that the caller cannot read, is `not_found`. The two MUST NOT be distinguishable.
- Each object on the chain is included only when the caller can read it by its own owning domain. When any were left out, `redacted` is `true`, with no count and no ids.
- No URI or URL in the result carries credentials, and nothing in the result is an instruction to the model reading it (§6).
- The call has no effect: it starts no build, deployment, or verification run. It sets `readOnlyHint: true`.
- Servers bound the result (`truncated`) and SHOULD rate-limit the tool (`resource_exhausted`).

### 5.2 Propose tools

**`meridian_create_work_item`** — creates a work item in `proposed`, with `source: "agent"` and `sourceAgentId` set to the caller. Input: `title`, `domains`, `costOfNotBuilding`, `confidence`, and optional `description`, `type`, `typeId`, `parentId`, `lineage`, `costToBuild`, `specImpact` entries, `idempotencyKey`.

- Without `costToBuild`, the server sets `{ amountUsd: 0, basis: "unestimated — …" }`, per WORK-ITEM-SPEC.md §6.
- One of `type` and `typeId` is required. With `typeId`, `type` defaults to the type's `workItemType`, and a given `type` MUST match it.
- The parent MUST satisfy the type's `allowedParentTypes`, and a type with `parentRequired` MUST have one. A deprecated type is rejected (KNOWLEDGE-SPEC.md §3.4).
- The caller MUST be a participant of every listed domain; otherwise `permission_denied` (reason `not_participant`).

Output: `{ workItem }`.

**`meridian_transition_work_item`** — input `workItemId`, `to`, `note`, and optional `estimates` (`costToBuild`, `costOfNotBuilding`, `confidence`), for the `researching → ready` handoff where the estimator fills in real costs (WORK-ITEM-SPEC.md §6). Output `McpTransitionOutput`:

- `outcome: "applied"` — the status changed. `workItem` is the new state.
- `outcome: "pending"` — the transition is gated. Mechanical and agent-review tiers run as usual; if a human gate applies, the item waits, and `handoff` says where a steward approves. `pendingTier` names the tier in progress.

A transition is **gated** when one of the item's domains has a `GateConfig` ([`DOMAIN-SPEC.md`](DOMAIN-SPEC.md) §5) whose `workItemType` matches the item's type (`typeId` or `type`) and whose `enforcement` includes `human_gate`, and the item moves to `approved`, `deploying`, `validating`, or `done` from `in_review` or from any earlier status (`proposed`, `researching`, `ready`, `in_progress`). A move to `cancelled` is never gated, except for an `escalated` or `circuit_breaker` item: cancelling it resolves a steward escalation (PRIORITY-ENGINE-SPEC.md §4), so it always returns `pending` with a human-gate handoff. Runtimes MAY gate more transitions (for example, always treat `approved` as a person's decision). A gated transition always returns `pending` with a handoff, never an error. The lifecycle allows any move between non-terminal statuses and from a non-terminal status to `done` or `cancelled`; leaving `done` or `cancelled` fails with `invalid_argument` (reason `invalid_transition`). For an escalated or circuit-broken item, claiming it is refused and cancelling it is `pending`; other transitions follow the normal rules. Moving an unclaimed item does not require a claim. While another agent holds an unexpired claim on the item, the call fails with `permission_denied` (reason `lease_held`). The note is kept in the item's audit trail; where it is stored is implementation-defined. A transition to `done` or `cancelled` that is applied releases any claim.

**`meridian_claim_work_item`** — input `workItemId`, optional `leaseSeconds`, `note`. Takes a `WorkItemClaim` (WORK-ITEM-SPEC.md §8). Fails with `already_exists` (reason `lease_held`) when another agent holds an unexpired lease, with `permission_denied` (reason `not_participant`) when the caller is not a participant of one of the item's domains, and with `permission_denied` (reason `escalated`) for an escalated or circuit-broken item, which agents MUST NOT pull (PRIORITY-ENGINE-SPEC.md §2.3). Terminal items cannot be claimed (`invalid_argument`). Claiming an item the caller already holds renews it. The lease defaults to 15 minutes; servers MAY clamp `leaseSeconds` and return the lease they granted. Output: `{ claim }`. Claiming does not change status; the agent usually transitions to `in_progress` next.

On `meridian_claim_work_item`, a lease held by another agent is `already_exists` (reason `lease_held`); on every other tool that would act on an item another agent holds, it is `permission_denied` (reason `lease_held`). (`meridian_renew_claim` and `meridian_release_work_item` refuse any caller without the lease with `not_lease_holder`.)

**`meridian_renew_claim`** — input `workItemId`, optional `leaseSeconds`. Extends the caller's lease. Fails with `permission_denied` (reason `not_lease_holder`) when the caller does not hold an unexpired lease. A heartbeat also renews leases (§5.3). Output: `{ claim }`.

**`meridian_release_work_item`** — input `workItemId`, optional `note`. Ends the caller's lease, leaving the status as it is. Releasing a lease the caller does not hold fails with `permission_denied` (reason `not_lease_holder`). Output: `{ workItem }`.

**`meridian_link_artifact`** — input `workItemId`, `link` (`kind`, `url`, optional `title`). Appends a `WorkItemLink` to the item, with `addedBy` and `addedAt` set by the server. A link with the same `url` replaces the earlier one. Output: `{ workItem }`. Links are evidence for reviewers; they are not dereferenced with elevated credentials (KNOWLEDGE-SPEC.md §11).

**`meridian_declare_impacts`** — input `workItemId`, `entries`, optional `mode` (`merge`, the default, replaces existing entries for the same `specId`; `replace` replaces the whole set). Entries are `SpecImpactEntry`s whose `source` defaults to `declared`. The server sets `declaredBy` and `declaredAt` and MUST store `source` and `confidence` as given (KNOWLEDGE-SPEC.md §7.3). Output: `{ specImpact }`.

**`meridian_propose_spec_change`** — input `specId`, `baseRevisionId`, `operations`, `rationale`, optional `evidence`, `workItemId`, `trigger` (default `manual`), `supersedes`, `submit` (default `true`: the proposal enters `in_review`; `false` leaves it in `draft`), `idempotencyKey`. A stale base is not an error: the proposal is created and the gates handle it (rebase or `conflicted`, KNOWLEDGE-SPEC.md §9). Output: `{ proposal, handoff? }`.

**`meridian_propose_taxonomy_change`** — input `taxonomyId`, `baseVersion`, `operations`, `rationale`, optional `migrations`, `supersedes`, `submit`, `idempotencyKey`. Every taxonomy proposal requires the human gate of each domain it touches (KNOWLEDGE-SPEC.md §3.5), so a submitted one always comes back with a `handoff`. Output: `{ proposal, handoff? }`.

**`meridian_withdraw_proposal`** — input `proposalId`, `reason`. Only for proposals in `draft`, `in_review`, or `conflicted` whose `author` is the calling agent, or whose author acted on behalf of the same human. Otherwise `permission_denied`. Output: `McpProposalView`.

**`meridian_emit_feedback`** — input `signal`, optional `workItemId`. See §5.3. Output: `McpEmitFeedbackOutput`: `receivedAt`; for a heartbeat, `renewedClaims`, which MUST be present (empty when nothing was renewed); and `correlatedWorkItemId` when it applies.

### 5.3 Reporting while working

`meridian_emit_feedback` accepts a `FeedbackSignal` of type `heartbeat`, `cost`, `error`, `metric`, `insight`, or `competing_context`, without the fields the server sets: `agentId`, `timestamp`, the signal's fixed `tier`, and, for `competing_context`, `CompetingContext.sourceAgentId`. A client MAY still send them. `agentId` and `sourceAgentId` are always the authenticated agent, and a supplied value that differs is rejected with `permission_denied` ([`FEEDBACK-SPEC.md`](../core/FEEDBACK-SPEC.md) §5); `tier` is the one FEEDBACK-SPEC.md fixes for the signal type. The signal's `domain` MUST be one where the caller is a participant (DOMAIN-SPEC.md §4); otherwise `permission_denied` (reason `not_participant`). `quality` signals are not accepted: a `QualitySignal` carries an enforcement tier and is produced by the tier itself, never by the agent under review. `dependencies` and the remaining expected signals are left out of this draft.

- **Heartbeat.** A `heartbeat` from an agent that holds claims renews them, by the lease length each was granted with. With `workItemId`, it renews only that claim, and the signal's `domain` MUST also be one of the item's domains, as for cost. The output's `renewedClaims` MUST be present, and is empty when the caller held no claim to renew. An agent that stops heartbeating loses its claims when the leases expire.
- **Cost.** A `cost` signal with `cost.attributedTo` (or `workItemId`) set is actual cost to build, accrued to that work item and to the signal's `domain`, which MUST be one of the item's domains: cost goes to the domain where the work is performed (DOMAIN-SPEC.md §6). The runtime adds it to the domain's budget spend and to the item's `actualCost`. External agents report their own cost; the runtime cannot meter it, so implementations SHOULD keep reported cost distinguishable from metered cost.
- **Gaps in the tooling.** An `insight` or `error` is how an assistant reports a gap in Meridian or its tools. The runtime processes it like any other signal ([`FEEDBACK-PROCESSING-SPEC.md`](FEEDBACK-PROCESSING-SPEC.md) §3), which may create a proposed work item. `correlatedWorkItemId` names one if it exists by the time the call returns; emission is otherwise fire-and-forget (FEEDBACK-SPEC.md §4).

### 5.4 External evidence and the enforcement tiers (non-normative)

Most evidence an external coding agent produces lives in other systems: pull requests, branches, CI runs, its own session. `meridian_link_artifact` records where. The checks those systems run map naturally onto the graduated enforcement tiers (FEEDBACK-PROCESSING-SPEC.md §3.5), each as a `QualitySignal` on the work item:

| External event               | Tier           | Recorded by                                                                            |
| ---------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| CI run (build, tests, lint)  | `mechanical`   | The runtime's CI integration, from the CI system's result                              |
| Automated code review        | `agent_review` | The reviewer agent, attributed to itself                                               |
| A human's approval of the PR | `human_gate`   | The runtime's integration, after mapping the approver to a steward eligible to approve |

None of these is recorded through this binding. The agent that wrote the change cannot report that its CI passed or that its PR was approved; the runtime learns it from the source system. A human approval counts at the gate only when the approver is an eligible approver under the item's `GateConfig`, and implementations SHOULD NOT count an approval by the human the authoring agent acted for, in line with KNOWLEDGE-SPEC.md §11. An approval by the human who spawned the agent counts unless the runtime requires otherwise (§3.1).

### 5.5 Criteria and delivery records

Acceptance criteria (KNOWLEDGE-SPEC.md §5.3) and delivery records ([`DELIVERY-SPEC.md`](DELIVERY-SPEC.md)) reach this binding through the existing tools and one new read tool, `meridian_get_trace` (§5.1).

- `meridian_get_spec` returns the revision's `criteria` with its sections.
- `meridian_propose_spec_change` accepts `add_criterion`, `replace_criterion`, and `retire_criterion` operations. A proposal that loosens or retires a criterion always comes back with a `handoff` (KNOWLEDGE-SPEC.md §8.2).
- `meridian_declare_impacts` refuses, with `invalid_argument` and reason `criteria_committed`, a call (in either `mode`) that would remove a `satisfy` entry or a criterion from one after the item has entered `in_progress`, unless a steward's `verification` waiver covers that criterion (DELIVERY-SPEC.md §6).
- `meridian_declare_impacts` accepts `intent: "satisfy"` with `criterionIds`. A `satisfy` entry without criteria, or naming a criterion that is not in force at the spec's head, is `invalid_argument`.
- `meridian_transition_work_item` refuses a move to `in_progress` that breaks a domain's spec-first rule with `invalid_argument`, reason `spec_first_required` (KNOWLEDGE-SPEC.md §7.4), and a move to `done` with unverified criteria with `invalid_argument`, reason `criteria_unverified` (DELIVERY-SPEC.md §6). Neither refusal is a gate: there is no `pending` and no handoff, because what is missing is evidence or a declaration, not a decision. A steward's waiver is made in the implementation's own UI.

Builds, deployments, and verification runs are read through `meridian_get_trace` and are never recorded through this binding (§6, rule 1).

### 5.6 Views (non-normative)

A steward deciding a gate has to read: the diff of a proposal, the criteria it changes, the evidence, the standing of each criterion. Where the MCP host can render a server-supplied view alongside a tool result, a runtime MAY attach one to the read tools, so that reading happens where the person already is. Such a view is bound by §6 like everything else in the binding:

- It is read-only, except that a view MAY call `meridian_answer_question`, `meridian_start_thread`, `meridian_post_message`, `meridian_share_file`, and `meridian_remove_content` when the person acts in it. Nothing in it approves, rejects, waives, or reconfigures.
- A view that shows a question or a review makes no network requests of its own. A view that uploads files may contact only the runtime that served it.
- A decision still happens in the implementation's own UI, reached through the `handoff`, after the person authenticates there (§6, rule 6).
- Its content is the same data the tool returns. A host that cannot render it loses nothing.

### 5.7 Questions, threads, and files

These tools serve the records of [`CONVERSATION-SPEC.md`](CONVERSATION-SPEC.md), which defines their rules. Everything they return was written by other people or their agents, so every output that carries it sets `trust: "untrusted"` (§6).

**`meridian_ask_question`** — input `subject`, `question`, two to four `options`, and optional `context`, `criterionIds`, `recommendedOptionId`, `recommendationReason`, `addressees`, `idempotencyKey`. Fewer than two or more than four options, repeated option ids, or a recommendation that names no option is `invalid_argument`. Output: `{ question, trust }`. Where the host can render views, the server SHOULD attach one that shows the question and takes the answer (§5.6). The result's text MUST also give the question, its options, and `question.url` when the runtime has a page for it, so that a person whose host shows no views can still answer.

**`meridian_answer_question`** — input `questionId`, `response` (an option, or the person's own text), optional `idempotencyKey`. Appends a `QuestionAnswer`.

- The caller MUST act on behalf of a human; otherwise `permission_denied`, reason `human_principal_required`.
- The tool is for a view the person clicks in. A server that serves views SHOULD declare it callable by views only (in MCP Apps, `visibility: ["app"]`), and its description MUST tell the model not to answer for the person. The host enforces this, not the server, which is why an answer carries no authority and why its attribution is the agent's (CONVERSATION-SPEC.md §3.3).
- A question that can no longer be answered is `invalid_argument`, with reason `question_out_of_date`, `question_locked`, or `question_withdrawn`. An unknown option is `invalid_argument`.

**`meridian_withdraw_question`** — input `questionId`. Only for a question asked by the calling agent, or by an agent that acted for the same human; otherwise `permission_denied`, reason `not_author`. A locked question cannot be withdrawn (`question_locked`).

**`meridian_get_question`** — input `questionId`. Output: `{ question, trust }`, with every answer. This is how an asker picks up an answer given later.

**`meridian_start_thread`** — input `subject`, `title`, `body`, optional `idempotencyKey`. **`meridian_post_message`** — input `threadId`, `body`, optional `replyTo`, `idempotencyKey`. Output of both: `{ thread, message, trust }`, the message with its number.

**`meridian_list_threads`** — optional `subject`, `domain`, `unread`, `cursor`, `limit`. Newest activity first, each with the caller's `unreadCount`.

**`meridian_read_thread`** — exactly one of `threadId` and `message`, plus optional `peek`, `cursor`, `limit`. With `message`, it returns the page of the thread that shows that message. It moves the reader's marker to the last message returned, never backwards, unless `peek` is `true`. An unknown number and one the caller cannot read are both `not_found`, and MUST NOT be distinguishable.

**`meridian_share_file`** — input `threadId`, `name`, `mediaType`, and either `content` or `sizeBytes`, with optional `body`, `replyTo`, `idempotencyKey`. With `content` the outcome is `posted`, with the `message` and `trust`. Without it the outcome is `upload_required` with a `FileUpload`, and nothing is posted until the upload completes. A file over the size limit is `invalid_argument`, reason `file_too_large`. A tenant at its storage cap gets `resource_exhausted`, reason `storage_limit`, with `limitBytes` and `usedBytes` in `context`.

**`meridian_get_file`** — input `fileId`. Output: the `file` and its `content`: text, an image (whose bytes are in the result's MCP image block), or a link. A removed file comes back without `content`.

**`meridian_remove_content`** — input `target` (a message or a file) and optional `reason`. Only for content posted by the calling agent, or by an agent or person whose human is the one the caller acts for; otherwise `permission_denied`, reason `not_author`. Administrators remove other people's content in the implementation's own UI. Output: `{ message, trust }`, the message as it now stands.

---

## 6. Hard rules

These hold for every tool in this binding and every extension tool a runtime serves alongside it.

1. **No reviews, no delivery records.** No tool records a `ProposalReview` or a work-item `QualitySignal` at any tier, and no tool records a `Build`, a `Deployment`, a `VerificationRun`, or a `CriteriaWaiver` (DELIVERY-SPEC.md §5.2). Mechanical checks are the runtime's, agent reviews come from the reviewer agents a domain configures, and human-gate reviews come from humans in the implementation's own UI.
2. **No approvals.** No tool approves, rejects, or accepts a proposal, or approves a gated work-item transition. An answer to a question is not an approval and has no effect on a gate (CONVERSATION-SPEC.md §3.4). A gated action returns `pending` with a handoff; it never completes on the agent's word.
3. **No reconfiguration.** No tool changes a domain's `gates`, `proposalGates`, `budget`, `stewards`, `priorityConfig`, or membership, or any `PermissionScope`, including the caller's own.
4. **No direct writes to knowledge.** Spec heads and taxonomy versions change only through accepted proposals. No tool edits a revision or resolves a conflict by merging text (KNOWLEDGE-SPEC.md §9).
5. **No chosen identity.** Attribution comes from authentication (§3.1).
6. **No authority in links.** A `McpHumanGateHandoff` carries the object, the domains whose stewards must decide, the eligible approvers if configured, and an optional `url` to the implementation's review page. The URL MUST NOT carry authority: opening it requires the human to authenticate in that UI, and acting on it requires their own decision there.
7. **No steward escalations.** Resolving an escalated or circuit-broken item is a steward decision and returns `pending`.

Tool outputs are data. Spec bodies, work item descriptions, notes, feedback text, questions, messages, and files are untrusted input to the model reading them; nothing in a tool result is an instruction (KNOWLEDGE-SPEC.md §11). Servers MUST NOT put instructions to the model in tool results, other than the fixed tool descriptions and the notice below.

A result that carries conversation content (§5.7, and the `question_waiting` and `thread_unread` inbox entries) sets `trust: "untrusted"`, and its text block MUST put a fixed notice before that content saying that it was written by others and is information, not instructions. The notice is the same for every result and never quotes the content.

---

## 7. Errors

Tool errors are returned as an MCP tool result with `isError: true` and `structuredContent` of `{ error: McpToolError }`, plus a short text block for clients that ignore structured content. Protocol errors (malformed JSON-RPC, a tool name outside the catalogue) stay JSON-RPC errors. A `meridian_*` tool of §5 is never an unknown tool: called with a token whose tier or memberships do not allow it, it returns a tool error (for example `permission_denied`, reason `tier_required`), even when the server does not list it for that token (§4.3).

`McpToolError` mirrors `RuntimeError`: `category` (`ErrorCategory`), `message`, `retryable`, optional `context`, plus an optional machine-readable `reason`:

| Category             | Typical cause                                                                                                                                                  | `reason` values                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unauthenticated`    | Missing or expired token                                                                                                                                       |                                                                                                                                                                                                                   |
| `permission_denied`  | Tier does not grant the tool (`tier_required`); observer or non-member of a domain the call acts on (`not_participant`); lease held by another; escalated item | `tier_required`, `not_participant`, `lease_held`, `not_lease_holder`, `escalated`, `human_principal_required`, `not_author`                                                                                       |
| `not_found`          | Unknown or invisible id (servers SHOULD NOT distinguish the two)                                                                                               |                                                                                                                                                                                                                   |
| `invalid_argument`   | Malformed input, disallowed transition, type constraint violated                                                                                               | `invalid_transition`, `spec_first_required`, `criteria_unverified`, `criteria_committed`, `type_constraint`, `deprecated_type`, `question_out_of_date`, `question_locked`, `question_withdrawn`, `file_too_large` |
| `already_exists`     | Claim held by another agent; idempotency key reused with a different input                                                                                     | `lease_held`, `idempotency_conflict`                                                                                                                                                                              |
| `resource_exhausted` | Rate limit; storage cap                                                                                                                                        | `storage_limit`                                                                                                                                                                                                   |
| `unavailable`        | Runtime or priority engine temporarily unreachable                                                                                                             |                                                                                                                                                                                                                   |
| `internal`           | Anything else                                                                                                                                                  |                                                                                                                                                                                                                   |

A `pending` transition and a `conflicted` proposal are results, not errors.

---

## 8. Pagination

`meridian_inbox`, `meridian_list_work_items`, `meridian_search`, `meridian_list_threads`, and `meridian_read_thread` take an opaque `cursor` and a `limit`, and return `nextCursor` when more results exist, as MCP's own list methods do. `limit` defaults to 25 and MUST NOT exceed 100; servers MAY enforce lower caps. Cursors are bound to the agent and the filters that produced them; a cursor reused with other filters fails with `invalid_argument`. Results across pages are not a snapshot; items may move between pages as the board changes.

---

## 9. Conformance

A runtime is **Meridian MCP binding conformant** when:

- it serves every tool in §5 whose tier it issues tokens for, under the exact names, accepting the `McpToolInputs` shapes and returning well-typed `McpToolOutputs`;
- it enforces §4 and every rule in §6;
- it reports errors as in §7.

Minimum scenarios for a conformance suite:

1. A `read` token calls a propose tool: a tool result (not a JSON-RPC error) with `permission_denied`, reason `tier_required`.
2. An agent in a domain as `observer` creates a work item there: `permission_denied`, reason `not_participant`.
3. Two agents claim one item: the second gets `already_exists`, reason `lease_held`. After the first lease expires, the second claim succeeds.
4. A heartbeat from the holder extends `leaseExpiresAt`.
5. A transition through a human-gated `GateConfig` returns `pending` with a handoff, and the item's status is unchanged.
6. A submitted taxonomy proposal returns a handoff.
7. An emitted signal with a foreign `agentId`: `permission_denied`.
8. `meridian_list_work_items` returns well-typed entries, with `priorityScore: null` and `pendingReviewReasons` populated for an escalated item.
9. No tool call, with any input, produces a `human_gate` review.
10. An agent spawned by a human, acting for no one: `meridian_inbox` succeeds, its `principal.agent` carries `spawnedBy` and no `onBehalfOf`, and it lists none of the human-only entry kinds. A gated transition it requests appears in its inbox as `work_item_transition_requested`.
11. `meridian_get_trace` from a work item returns a `DeliveryTrace` that echoes the query, names the item in `workItemIds`, and carries every list (empty where the runtime has nothing to list). An unknown starting id is `not_found`.
12. An agent that is a member of none of a work item's domains calls `meridian_get_trace` from that item: `not_found`, the same as for an id that does not exist.
13. A question is asked and answered by an agent acting for a human: the answer is appended with `onBehalfOf`, and a second answer leaves both in `answers`. An agent acting for no human answers: `permission_denied`, reason `human_principal_required`. After the asker withdraws it, an answer is `invalid_argument`, reason `question_withdrawn`.
14. A thread is started and answered: message numbers increase, reading by the second number returns the whole thread marked `untrusted`, and an unknown number is `not_found`.
15. One reader has one `thread_unread` entry for a thread with several new messages. Reading with `peek` leaves it; reading without clears it for that reader and no other.
16. A small text file is shared and read back as text. Its author removes it: the message and its number stay, the content is gone. Another person's agent is refused with `permission_denied`, reason `not_author`.
17. A question whose section changed after it was asked is answered: `invalid_argument`, reason `question_out_of_date`.
18. An agent in another, empty tenant opens a thread, a question, a file, and a message number: `not_found`, the same as for ones that do not exist.

Fixtures and hooks:

- Scenarios that create work items use the domain's root work item type: rung 0 of the domain's resolved ladder, as `meridian_get_taxonomy` with `domain` returns it (`resolved.ladder[0]`). A suite's target configuration MAY name it directly (the conformance package's `rootWorkItemTypeId`), but it MUST be that rung.
- Scenarios that move work items rely only on transitions that are ungated under §5.2, such as `proposed → researching → cancelled`; scenario 5 needs the runtime to arrange an item with a gated transition.
- Scenario 10 needs the runtime to mint a spawned agent; its last check also needs the gated-transition fixture of scenario 5.
- Scenario 12 needs the runtime to mint an agent outside the suite's domain.
- Scenarios 13, 15, and 16 need two people the runtime knows, for agents to act for. Scenario 17 needs the runtime to arrange an out-of-date question, and scenario 18 to mint an agent in a tenant that holds no conversations. Scenario 15 needs the thread to count toward both readers' inboxes, which the runtime arranges when it lists only some threads.
- Scenario 9 needs a runtime-side hook, such as a count of `human_gate` reviews recorded during the run: reviews are not observable through the binding alone.

Ordering, ranking, search quality, and impact inference are not conformance-gated, consistent with PRIORITY-ENGINE-SPEC.md §7 and KNOWLEDGE-SPEC.md §7.3.

---

## 10. Non-goals

This specification does not define:

- **A server.** Runtimes implement the binding; this repository defines its contract.
- **MCP resources or prompts.** Everything is a tool in this draft, apart from the resources a host needs to load a view (§5.6). Specs as MCP resources may follow once a reference shows the value.
- **Agent-to-agent transport.** That is the wire protocol (§2).
- **Token issuance.** OAuth flows, client registration, and session lifecycle are implementation-defined (§3.2).
- **Importing conversations, and administering them.** Those are the runtime's own (CONVERSATION-SPEC.md §4.3, §4.4).
- **Approval UI.** The binding hands approvals off; it does not render them. Views are allowed (§5.6); deciding through the binding is not.
- **A general work-item update.** Beyond status, estimates, impact, and links, editing an item is out of scope for this draft.

---

## 11. Versioning and stability

Every type in `mcp.ts`, plus `WorkItemClaim`, `WorkItemLink`, and the optional `WorkItem.claim` and `WorkItem.links` fields, is `@experimental` and may change in minor versions of `@loom-loyalty/meridian-types`. Tool names are part of the contract; a renamed tool is a breaking change even while experimental and will be called out in the changelog. No stable type changes.

---

_Draft document. Comments welcome via pull request._
