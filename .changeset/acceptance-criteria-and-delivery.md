---
"@loom-loyalty/meridian-types": minor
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
`McpErrorReason` gains `spec_first_required` and `criteria_unverified`. No
tool is added to the MCP catalogue. Everything is optional and experimental.
