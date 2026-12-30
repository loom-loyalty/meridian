---
"@loom-loyalty/meridian-types": minor
"@loom-loyalty/meridian-conformance": minor
---

Conversation records (new CONVERSATION-SPEC 1.0.0-draft.1, MCP binding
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
