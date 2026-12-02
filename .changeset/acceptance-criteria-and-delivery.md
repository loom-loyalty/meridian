---
"@loom-loyalty/meridian-types": minor
"@loom-loyalty/meridian-conformance": minor
---

Acceptance criteria and delivery records (KNOWLEDGE-SPEC 1.0.0-draft.2, new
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
