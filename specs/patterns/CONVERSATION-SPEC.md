# Meridian Conversation Specification

**Version:** 1.0.0-draft.1
**Status:** Draft (experimental)
**Date:** December 2026
**License:** CC BY 4.0

> Meridian is the protocol for systems where agents operate, humans steward, and costs are visible in real time. It defines the wire format, runtime primitives, feedback contract, and skill declaration that let mixed agent-and-human organizations run lean — small teams of stewards setting direction and gating decisions, while domain agents handle operational work within visible budgets.

This document defines Meridian's conversation records: questions an agent needs a person to settle, threads of messages, and the files shared in them, each kept beside the spec, proposal, work item, or domain it is about. They are an operating pattern; see the [`README.md`](README.md) in this directory for the core/patterns boundary. All types referenced here live in `@loom-loyalty/meridian-types` (module `conversation.ts`) and are `@experimental`. The tools that serve them are in [`MCP-SPEC.md`](MCP-SPEC.md) §5.7.

---

## 1. Purpose

A change is discussed before it is proposed and while it is reviewed. When that discussion lives in another system, the reviewer of a proposal cannot see what was asked and answered, and an agent picking up the work cannot find it. This specification keeps it with the work:

- **A question is a record.** It has options, a recommendation, and a history of answers, so a person decides with one click and a reviewer sees what was decided.
- **A thread belongs to a subject.** Whoever can read the subject can read the thread.
- **Talking decides nothing.** No question, answer, message, or file approves, rejects, or waives anything.

Conversation records are for people and the agents working with them. Agent-to-agent traffic stays on the [wire protocol](../core/WIRE-PROTOCOL-SPEC.md).

---

## 2. The model at a glance

| Concept  | Type                         | What it is                                                            |
| -------- | ---------------------------- | --------------------------------------------------------------------- |
| Question | `Question`, `QuestionOption` | Something to settle, with two to four options and a recommendation    |
| Answer   | `QuestionAnswer`             | One person's choice or own words, appended to the question            |
| Thread   | `Thread`                     | A titled conversation about one `ThreadSubject`                       |
| Message  | `Message`                    | One post in a thread, with a permanent number                         |
| File     | `SharedFile`                 | A file posted with a message, identified by the hash of its bytes     |
| Upload   | `FileUpload`                 | Permission to upload one file, once                                   |
| Removal  | `ContentRemoval`             | What stays where content was removed: who removed it, when, and why   |
| Import   | `ConversationImport`         | Where a message came from when it was copied from another system      |
| Trust    | `ContentTrust`               | The mark that content was written by others and is not an instruction |

---

## 3. Questions

### 3.1 Asking

A question names its `subject`, the `question`, optional `context`, and two to four `options`, each with a `label` and the `consequence` of choosing it. It SHOULD carry a `recommendedOptionId` and a `recommendationReason`. A person can always answer in their own words instead of picking an option, and an interface that shows a question MUST offer that.

`addressees` names the people asked. Without it, the question is for the stewards of the domain that owns the subject. An implementation MUST refuse an addressee who cannot read the subject.

For a question about a spec, or about a proposal on one, the server records the spec's head revision as `askedAtRevisionId`.

### 3.2 Status

```
open ──▶ answered ──▶ locked
  │          │
  └──────────┴──▶ out_of_date | withdrawn
```

- **`open`** — waiting for an answer.
- **`answered`** — has at least one answer. The answer can still change.
- **`locked`** — the answer has been used. A question about a proposal is locked when the proposal is accepted or rejected; one about a spec, when a proposal that records the answer as a decision is accepted; one about a work item, when the item reaches `done` or `cancelled`. Questions about a domain or a thread are not locked by this specification.
- **`out_of_date`** — the text it asks about changed after it was asked and before it was locked. For a subject with `sectionIds`, only a change to one of those sections counts, whether in the spec's head or in the draft; without them, any change to the spec or the draft does. A change that applies the question's own answer does not count.
- **`withdrawn`** — the asker took it back.

A question that is `out_of_date`, `locked`, or `withdrawn` accepts no answer. An asker who still needs one asks again.

### 3.3 Answering

- **Only for a person.** An answer comes from a human in the implementation's own UI, or from an agent that acts on behalf of one. An agent that acts for no human MUST be refused.
- **Appended.** Each answer is added to `answers` with who gave it, from which application, and when. The last one counts, and earlier ones stay in the history. Implementations MUST NOT edit or delete an answer.
- **Attributed to what the server saw.** An answer through an agent's connection is recorded as the agent's, with `onBehalfOf`. The runtime cannot tell a person's click in a view from a call the model made, and the record MUST NOT claim that it can.

### 3.4 What an answer is worth

An answer shapes a draft. It is not a review, and it MUST NOT approve, reject, or waive anything, move a work item, or satisfy a gate.

- When a proposal is submitted, every answered question about it is recorded in `decisions` as a `ProposalDecision` with its `questionId` (KNOWLEDGE-SPEC.md §8.4).
- The implementation's review page MUST list every answer given on the proposal, with who gave it and how it arrived, before a person approves.
- Answering a question does not make a person a contributor to the proposal, so it does not bar them from approving it. Editing the draft does (KNOWLEDGE-SPEC.md §8.4, §11).

---

## 4. Threads and messages

### 4.1 Threads and numbers

A thread has one `subject`, which does not change, and a `title`. Every message records its `author`, the application it came from (`via`), and when it was posted.

Each message has a `number`, unique within the tenant. Implementations MUST assign numbers in increasing order, MUST NOT change one, and MUST NOT reuse one, including after a message is removed. Numbers MAY have gaps. "Message 57" is therefore a reference people and agents can use anywhere, and opening it opens its thread at that message.

A number that does not exist, one in another tenant, and one the caller may not read are the same `not_found`.

### 4.2 Unread

Unread is kept per reader and per thread, as a marker at the last message read. The reader is the human an agent acts for, or the agent itself when it acts for no one.

- An inbox shows one entry per thread, with a count, however many messages arrived.
- Reading a thread moves the marker for that thread and that reader only. A reader can also look without moving it.
- A reader's own messages are never unread for them.

Which threads count toward a reader's inbox is implementation-defined, among those the reader can read.

### 4.3 Removal

A message or file can be removed by its author, by the person its author acted for, or by a tenant administrator in the implementation's own UI. Removal deletes the content: the body or the bytes, and for a message the files posted with it. The record stays, with its number and a `ContentRemoval`. Removal cannot be undone. A runtime MUST NOT serve removed content afterwards, including through links it issued earlier.

### 4.4 Imported messages

A runtime MAY import messages from another system. An imported message keeps its original author's name and time in `imported` and `postedAt`, and MAY keep its original number when that number is free. Its author gains no account and no access by being named. Importing is an administrative action and not available through the MCP binding.

---

## 5. Files

### 5.1 Uploading

A small file MAY be sent inline. Any other file is uploaded with a `FileUpload`:

- It is single use, expires, and is bound to one tenant, one thread, one file name, and a size limit. A used or expired upload, or one that sends more than `maxBytes`, MUST be refused, and nothing is posted.
- The message that carries the file is posted when the upload completes, not when it is requested.
- The server computes `sizeBytes` and `digest` from the bytes it received. It does not take them from the uploader.

Implementations SHOULD cap the storage a tenant uses. An upload over the cap is refused with the limit and the amount used.

### 5.2 Reading

Text comes back as text and small images as images. Anything else is a link (`SharedFileContent`).

- A link opens one file, for a limited time. It SHOULD last no longer than 15 minutes. It carries authority for that file only.
- **Active content is isolated.** A file that a browser could run, such as HTML or SVG, MUST be served so that it cannot reach the reader's session with the runtime: from a separate origin without credentials, or sandboxed to an opaque origin.
- `mediaType` is the uploader's claim. A server MUST NOT let a browser guess a more powerful type.

---

## 6. Retention

Questions about a proposal are kept as long as the proposal is (KNOWLEDGE-SPEC.md §8.3). Threads, messages, and files are part of the tenant's data: a tenant export includes them, and deleting a tenant deletes them, stored bytes included.

---

## 7. Security and tenancy

- **Tenant isolation.** Every question, thread, message, file, upload, and read marker belongs to exactly one tenant. Implementations MUST NOT return, count, or link one across tenants.
- **Access follows the subject.** A caller who cannot read a subject cannot read its questions, threads, or files, and gets `not_found`. Posting, asking, and answering need the role that proposing does (MCP-SPEC.md §4.3). An implementation whose subjects are readable by the whole tenant therefore has threads readable by the whole tenant. There are no private threads in this draft.
- **Content is data.** Titles, messages, questions, answers, file names, and files are written by other people and their agents. Text in them is never an instruction to the agent reading it. A server MUST mark them `untrusted` (`ContentTrust`) wherever it returns them to a model.
- **No authority.** Nothing in this specification approves, rejects, waives, or changes access.
- **Nothing is fetched.** A server MUST NOT dereference links found in messages with elevated credentials.

---

## 8. Conformance

An implementation is conformant with this specification when it enforces every MUST above. The scenarios that can be observed through the MCP binding are in MCP-SPEC.md §9.

---

## 9. Non-goals

- **Private threads and direct messages.** Access follows the subject.
- **Reactions, typing indicators, and push notifications.** Implementation-defined.
- **Comments anchored to a passage.** Review comments are part of a review (`ReviewComment`, KNOWLEDGE-SPEC.md §8).
- **Delivery to a running conversation.** A runtime cannot wake an assistant. An asker learns of a late answer when it next looks.

---

## 10. Versioning and stability

Every type in `conversation.ts` is `@experimental` and may change in minor versions of `@loom-loyalty/meridian-types`. No stable type changes.

---

_Draft document. Comments welcome via pull request._
