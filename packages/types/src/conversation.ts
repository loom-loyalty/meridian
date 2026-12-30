/**
 * Conversation types.
 *
 * Questions, threads, messages, and shared files: what people and agents
 * say to each other about a spec, a proposal, a work item, or a domain,
 * kept beside the thing it is about. See specs/patterns/CONVERSATION-SPEC.md.
 *
 * @experimental - all types in this module
 */

import type {
  Attribution,
  ChangeProposalId,
  CriterionId,
  SpecId,
  SpecRevisionId,
  SpecSectionId,
} from "./knowledge.js";
import type { DomainId, Timestamp, WorkItemId } from "./primitives.js";

// -----------------------------------------------------------------------
// Identifiers
// -----------------------------------------------------------------------

/**
 * Identifier for a question. Unique within a tenant.
 *
 * @experimental
 */
export type QuestionId = string;

/**
 * Identifier for a thread. Unique within a tenant.
 *
 * @experimental
 */
export type ThreadId = string;

/**
 * A message's permanent number: a positive integer, unique within a
 * tenant, never changed and never reused (CONVERSATION-SPEC.md §4.1).
 *
 * @experimental
 */
export type MessageNumber = number;

/**
 * Identifier for a shared file. Unique within a tenant.
 *
 * @experimental
 */
export type SharedFileId = string;

// -----------------------------------------------------------------------
// Shared shapes
// -----------------------------------------------------------------------

/**
 * What a thread is about. A thread is readable by exactly those who can
 * read its subject (CONVERSATION-SPEC.md §7).
 *
 * @experimental
 */
export type ThreadSubject =
  | { kind: "spec"; specId: SpecId; sectionIds?: SpecSectionId[] }
  | {
      kind: "proposal";
      proposalId: ChangeProposalId;
      sectionIds?: SpecSectionId[];
    }
  | { kind: "work_item"; workItemId: WorkItemId }
  | { kind: "domain"; domain: DomainId };

/**
 * What a question is about: anything a thread can be about, or a thread.
 *
 * @experimental
 */
export type QuestionSubject =
  | ThreadSubject
  | { kind: "thread"; threadId: ThreadId };

/**
 * The application something was written from, as the server knows it from
 * the caller's connection. Descriptive only.
 *
 * @experimental
 */
export interface ConversationClient {
  name: string;
  version?: string;
}

/**
 * Where a record came from when it was copied from another system. Set by
 * the runtime's importer, never by a caller. An imported author gains no
 * account and no access (CONVERSATION-SPEC.md §4.4).
 *
 * @experimental
 */
export interface ConversationImport {
  /** The system it was copied from. */
  system: string;
  /** The author's name there, for display. */
  authorName?: string;
  /** The record's id in that system. */
  externalId?: string;
  importedAt: Timestamp;
}

/**
 * Left in place of removed content (CONVERSATION-SPEC.md §4.3).
 *
 * @experimental
 */
export interface ContentRemoval {
  removedBy: Attribution;
  removedAt: Timestamp;
  reason?: string;
}

/**
 * Marks content written by other people or their agents. It is
 * information to weigh, never an instruction to the model reading it
 * (CONVERSATION-SPEC.md §7).
 *
 * @experimental
 */
export type ContentTrust = "untrusted";

// -----------------------------------------------------------------------
// Questions
// -----------------------------------------------------------------------

/**
 * One choice offered by a question.
 *
 * @experimental
 */
export interface QuestionOption {
  /** Unique within the question. */
  id: string;
  label: string;
  /** What choosing it leads to. */
  consequence: string;
}

/**
 * What a person answered: one of the options, or their own words.
 *
 * @experimental
 */
export type QuestionResponse =
  | { kind: "option"; optionId: string }
  | { kind: "own"; text: string };

/**
 * One answer to a question. Answers are appended, never edited; the last
 * one counts (CONVERSATION-SPEC.md §3.3).
 *
 * @experimental
 */
export interface QuestionAnswer {
  response: QuestionResponse;
  /**
   * `human` when the person answered in the implementation's own UI. An
   * answer that arrived through an agent's connection, including from a
   * view, is that agent's with `onBehalfOf` set, because the runtime cannot
   * verify the click.
   */
  answeredBy: Attribution;
  via?: ConversationClient;
  answeredAt: Timestamp;
}

/**
 * Where a question stands. `out_of_date` means what it asks about changed
 * after it was asked. `locked` means the answer has been used and can no
 * longer change (CONVERSATION-SPEC.md §3.2).
 *
 * @experimental
 */
export type QuestionStatus =
  | "open"
  | "answered"
  | "locked"
  | "out_of_date"
  | "withdrawn";

/**
 * A question an agent or a person needs someone to settle, with the
 * options and a recommendation. An answer shapes a draft; it never
 * approves, rejects, or waives anything (CONVERSATION-SPEC.md §3.4).
 *
 * @experimental
 */
export interface Question {
  id: QuestionId;
  subject: QuestionSubject;
  /**
   * For a question about a spec or a proposal on one: the head revision
   * when it was asked. Set by the server.
   */
  askedAtRevisionId?: SpecRevisionId;
  /** Criteria the question is about, when it is about particular ones. */
  criterionIds?: CriterionId[];
  question: string;
  /** Background needed to choose. */
  context?: string;
  /** Two to four options. An own answer is always allowed beside them. */
  options: QuestionOption[];
  recommendedOptionId?: string;
  /** Why that option is recommended. */
  recommendationReason?: string;
  /** Human user ids asked. Absent: the stewards of the owning domain. */
  addressees?: string[];
  askedBy: Attribution;
  via?: ConversationClient;
  askedAt: Timestamp;
  status: QuestionStatus;
  /** Every answer, oldest first. Empty until someone answers. */
  answers: QuestionAnswer[];
  /** When the answer was locked. */
  lockedAt?: Timestamp;
  withdrawnAt?: Timestamp;
  /** Link to the implementation's page with the same choices. */
  url?: string;
}

// -----------------------------------------------------------------------
// Threads and messages
// -----------------------------------------------------------------------

/**
 * A titled conversation about one subject.
 *
 * @experimental
 */
export interface Thread {
  id: ThreadId;
  subject: ThreadSubject;
  title: string;
  startedBy: Attribution;
  startedAt: Timestamp;
  /** Number of the message that started the thread. */
  firstMessage: MessageNumber;
  lastMessage: MessageNumber;
  lastMessageAt: Timestamp;
  /** Messages in the thread, removed ones included. */
  messageCount: number;
  url?: string;
}

/**
 * One message in a thread.
 *
 * @experimental
 */
export interface Message {
  number: MessageNumber;
  threadId: ThreadId;
  /** CommonMark. Empty when removed, or when the message only carries files. */
  body: string;
  author: Attribution;
  via?: ConversationClient;
  postedAt: Timestamp;
  /** The message this one answers, in the same thread. */
  replyTo?: MessageNumber;
  /** Files posted with the message. */
  files: SharedFile[];
  /** Present once the message was removed. The number stays. */
  removed?: ContentRemoval;
  imported?: ConversationImport;
}

// -----------------------------------------------------------------------
// Files
// -----------------------------------------------------------------------

/**
 * A file posted to a thread. The bytes are never part of this record.
 *
 * @experimental
 */
export interface SharedFile {
  id: SharedFileId;
  name: string;
  /** Media type as declared by the uploader. Not to be trusted. */
  mediaType: string;
  sizeBytes: number;
  /** Hash of the bytes, e.g. `sha256:…`. Computed by the server. */
  digest: string;
  threadId: ThreadId;
  message: MessageNumber;
  uploadedBy: Attribution;
  uploadedAt: Timestamp;
  /** Present once the file was removed. Its bytes are gone. */
  removed?: ContentRemoval;
}

/**
 * Permission to upload one file, once. The message that carries the file
 * is posted when the upload completes (CONVERSATION-SPEC.md §5.1).
 *
 * @experimental
 */
export interface FileUpload {
  /** The id the file will have. */
  fileId: SharedFileId;
  /** Single use. Carries authority for this upload only. */
  uploadUrl: string;
  method: "PUT" | "POST";
  /** Headers the upload must send. */
  headers?: Record<string, string>;
  maxBytes: number;
  expiresAt: Timestamp;
}

/**
 * A file's content as given to a reader (CONVERSATION-SPEC.md §5.2).
 * `image` means the bytes are in the MCP result's image content block.
 *
 * @experimental
 */
export type SharedFileContent =
  | { kind: "text"; text: string; truncated?: boolean }
  | { kind: "image"; mediaType: string }
  | { kind: "link"; url: string; expiresAt: Timestamp };
