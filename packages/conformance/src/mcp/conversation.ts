/**
 * Conformance scenarios for questions, threads, and files
 * (CONVERSATION-SPEC.md, MCP-SPEC.md §5.7 and §9 scenarios 13 to 18).
 *
 * @experimental
 */

import type {
  McpInboxThreadUnread,
  McpMessageOutput,
  McpReadThreadInput,
  McpReadThreadOutput,
  Question,
} from "@loom-loyalty/meridian-types";
import { callError, callOk, check, isRecord, show } from "./helpers.js";
import type {
  McpAgentClient,
  McpConformanceScenario,
  McpConformanceTarget,
} from "./types.js";

let counter = 0;

/** Text unique to this process and run. */
function unique(label: string): string {
  counter += 1;
  return `conformance ${label} #${counter} ${Date.now()}`;
}

/** Check that a result carrying conversation content is marked (§6). */
function checkMarked(tool: string, out: { trust?: unknown }): void {
  check(
    out.trust === "untrusted",
    `${tool}: trust must be "untrusted", got ${show(out.trust)}`,
  );
}

function actingFor(
  target: McpConformanceTarget,
  human: string,
): Promise<McpAgentClient> {
  return target.agent({ tier: "propose", actsFor: human });
}

/** Ask a two-option question about the domain and check what comes back. */
async function ask(
  target: McpConformanceTarget,
  agent: McpAgentClient,
  addressees?: string[],
): Promise<Question> {
  const text = unique("question");
  const out = await callOk(agent, "meridian_ask_question", {
    subject: { kind: "domain", domain: target.domain },
    question: text,
    options: [
      { id: "a", label: "First", consequence: "The first thing happens" },
      { id: "b", label: "Second", consequence: "The second thing happens" },
    ],
    recommendedOptionId: "a",
    recommendationReason: "conformance fixture",
    ...(addressees ? { addressees } : {}),
  });
  checkMarked("ask_question", out);
  const q = out.question;
  check(
    isRecord(q) && typeof q.id === "string" && q.question === text,
    `ask_question: output.question must echo the question, got ${show(q)}`,
  );
  check(
    q.status === "open" && Array.isArray(q.answers) && q.answers.length === 0,
    `ask_question: a new question is open with no answers, got ${show(q)}`,
  );
  check(
    q.askedBy?.kind === "agent" && q.askedBy.id === agent.agentId,
    `ask_question: askedBy must be the caller, got ${show(q.askedBy)}`,
  );
  return q;
}

/** Start a thread about the domain and check its first message. */
async function startThread(
  target: McpConformanceTarget,
  agent: McpAgentClient,
): Promise<McpMessageOutput & { body: string }> {
  const body = unique("first message");
  const out = await callOk(agent, "meridian_start_thread", {
    subject: { kind: "domain", domain: target.domain },
    title: unique("thread"),
    body,
  });
  checkMarked("start_thread", out);
  check(
    isRecord(out.thread) && typeof out.thread.id === "string",
    `start_thread: output.thread missing: ${show(out)}`,
  );
  check(
    Number.isInteger(out.message?.number) && out.message.number > 0,
    `start_thread: message.number must be a positive integer, got ${show(out.message?.number)}`,
  );
  check(
    out.message.author?.kind === "agent" &&
      out.message.author.id === agent.agentId,
    `start_thread: message.author must be the caller, got ${show(out.message.author)}`,
  );
  return { ...out, body };
}

/**
 * Read a thread to both ends. Servers may cap pages below `limit`
 * (MCP-SPEC.md §8), so one page need not hold every message.
 */
async function readWhole(
  agent: McpAgentClient,
  input: McpReadThreadInput,
): Promise<{
  /** The page the call opened on. */
  opened: McpReadThreadOutput;
  messages: McpReadThreadOutput["messages"];
}> {
  const opened = await callOk(agent, "meridian_read_thread", input);
  const messages = [...opened.messages];
  let cursor = opened.previousCursor;
  for (let i = 0; cursor !== undefined && i < 50; i++) {
    const page = await callOk(agent, "meridian_read_thread", {
      ...input,
      cursor,
    });
    messages.unshift(...page.messages);
    cursor = page.previousCursor;
  }
  cursor = opened.nextCursor;
  for (let i = 0; cursor !== undefined && i < 50; i++) {
    const page = await callOk(agent, "meridian_read_thread", {
      ...input,
      cursor,
    });
    messages.push(...page.messages);
    cursor = page.nextCursor;
  }
  return { opened, messages };
}

/** The caller's `thread_unread` entries for one thread, over all pages. */
async function unreadEntries(
  target: McpConformanceTarget,
  agent: McpAgentClient,
  threadId: string,
): Promise<McpInboxThreadUnread[]> {
  const found: McpInboxThreadUnread[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page++) {
    const out = await callOk(agent, "meridian_inbox", {
      kinds: ["thread_unread"],
      domain: target.domain,
      limit: 100,
      ...(cursor !== undefined ? { cursor } : {}),
    });
    for (const e of out.entries) {
      if (e.kind === "thread_unread" && e.thread.id === threadId) found.push(e);
    }
    if (out.nextCursor === undefined) break;
    cursor = out.nextCursor;
  }
  return found;
}

const questionAnswered: McpConformanceScenario = {
  name: "question-answered",
  description:
    "§9.13: answers are appended with onBehalfOf and earlier ones stay; an agent acting for no human is refused with human_principal_required; a withdrawn question takes no answer",
  specRef: "§9.13, §5.7, CONVERSATION-SPEC.md §3",
  requires: "people",
  async run(target) {
    const [person] = await target.people!();
    const asker = await actingFor(target, person);
    const nobody = await target.agent({ tier: "propose" });
    const q = await ask(target, asker);

    await callError(
      nobody,
      "meridian_answer_question",
      { questionId: q.id, response: { kind: "option", optionId: "a" } },
      { category: "permission_denied", reason: "human_principal_required" },
    );
    await callError(
      asker,
      "meridian_answer_question",
      { questionId: q.id, response: { kind: "option", optionId: "missing" } },
      { category: "invalid_argument" },
    );
    await callOk(asker, "meridian_answer_question", {
      questionId: q.id,
      response: { kind: "option", optionId: "a" },
    });
    await callOk(asker, "meridian_answer_question", {
      questionId: q.id,
      response: { kind: "own", text: "conformance: something else" },
    });
    const read = await callOk(asker, "meridian_get_question", {
      questionId: q.id,
    });
    checkMarked("get_question", read);
    const { answers, status } = read.question;
    check(
      status === "answered" && answers.length === 2,
      `get_question: refused answers are not recorded and both given ones stay, got ${show({ status, answers })}`,
    );
    check(
      answers[0]!.response.kind === "option" &&
        answers[1]!.response.kind === "own",
      `get_question: answers must be oldest first, got ${show(answers)}`,
    );
    for (const a of answers) {
      check(
        a.answeredBy.kind === "agent" &&
          a.answeredBy.id === asker.agentId &&
          a.answeredBy.onBehalfOf === person,
        `get_question: an answer through the binding is the agent's, on behalf of ${person}, got ${show(a.answeredBy)}`,
      );
    }

    await callOk(asker, "meridian_withdraw_question", { questionId: q.id });
    await callError(
      asker,
      "meridian_answer_question",
      { questionId: q.id, response: { kind: "option", optionId: "b" } },
      { category: "invalid_argument", reason: "question_withdrawn" },
    );
  },
};

const threadByNumber: McpConformanceScenario = {
  name: "thread-by-message-number",
  description:
    "§9.14: message numbers increase, any number opens its whole thread marked untrusted behind a notice, and an unknown number is not_found",
  specRef: "§9.14, §5.7, §6, CONVERSATION-SPEC.md §4.1",
  async run(target) {
    const a = await target.agent({ tier: "propose" });
    const b = await target.agent({ tier: "propose" });
    const first = await startThread(target, a);
    const body = unique("reply");
    const second = await callOk(b, "meridian_post_message", {
      threadId: first.thread.id,
      body,
      replyTo: first.message.number,
    });
    checkMarked("post_message", second);
    check(
      second.message.number > first.message.number,
      `post_message: numbers must increase, got ${first.message.number} then ${second.message.number}`,
    );
    const { opened: read, messages } = await readWhole(a, {
      message: second.message.number,
      peek: true,
    });
    check(
      read.messages.some((m) => m.number === second.message.number),
      `read_thread: the first page must show message ${second.message.number}, got ${show(read.messages.map((m) => m.number))}`,
    );
    check(
      read.thread.id === first.thread.id,
      `read_thread: message ${second.message.number} must open thread ${first.thread.id}, got ${show(read.thread)}`,
    );
    const numbers = messages.map((m) => m.number);
    check(
      numbers.length === 2 &&
        numbers[0] === first.message.number &&
        numbers[1] === second.message.number,
      `read_thread: expected both messages, oldest first, got ${show(numbers)}`,
    );
    checkMarked("read_thread", read);

    const raw = await a.callTool("meridian_read_thread", {
      threadId: first.thread.id,
      peek: true,
    });
    const block = (raw.content ?? []).find(
      (c): c is { type: string; text: string } =>
        isRecord(c) && c.type === "text" && typeof c.text === "string",
    );
    check(block, "read_thread: the result must carry a text block (§6)");
    const at = block.text.indexOf(first.body);
    check(
      !block.text.trimStart().startsWith("{") && (at === -1 || at >= 20),
      `read_thread: the text block must put a fixed notice before what others wrote (§6), got ${show(block.text)}`,
    );

    await callError(
      a,
      "meridian_read_thread",
      { message: Number.MAX_SAFE_INTEGER },
      { category: "not_found" },
    );
  },
};

const unreadPerReader: McpConformanceScenario = {
  name: "thread-unread-per-reader",
  description:
    "§9.15: several new messages are one thread_unread entry with a count; peek leaves it, reading clears it for that reader only",
  specRef: "§9.15, §5.1, §5.7, CONVERSATION-SPEC.md §4.2",
  requires: "people",
  async run(target) {
    const [p1, p2] = await target.people!();
    const author = await target.agent({ tier: "propose" });
    const one = await actingFor(target, p1);
    const two = await actingFor(target, p2);
    const { thread } = await startThread(target, author);
    for (let i = 0; i < 2; i++) {
      await callOk(author, "meridian_post_message", {
        threadId: thread.id,
        body: unique("message"),
      });
    }

    await target.followThread?.(one, thread.id);
    await target.followThread?.(two, thread.id);

    const expectCount = async (
      who: McpAgentClient,
      label: string,
      count: number,
    ) => {
      const entries = await unreadEntries(target, who, thread.id);
      check(
        entries.length === (count === 0 ? 0 : 1),
        `inbox (${label}): expected ${count === 0 ? "no entry" : "one entry"} for the thread, got ${entries.length}`,
      );
      if (count > 0) {
        check(
          entries[0]!.unreadCount === count,
          `inbox (${label}): expected unreadCount ${count}, got ${show(entries[0]!.unreadCount)}`,
        );
      }
    };

    await expectCount(one, "before reading", 3);
    await readWhole(one, { threadId: thread.id, peek: true });
    await expectCount(one, "after peek", 3);
    await readWhole(one, { threadId: thread.id });
    await expectCount(one, "after reading", 0);
    await expectCount(two, "another reader", 3);
  },
};

const fileSharedAndRemoved: McpConformanceScenario = {
  name: "file-shared-and-removed",
  description:
    "§9.16: a small text file reads back as text; another person's agent cannot remove it (not_author); its author can, and the message number stays",
  specRef: "§9.16, §5.7, CONVERSATION-SPEC.md §4.3, §5",
  requires: "people",
  async run(target) {
    const [p1, p2] = await target.people!();
    const author = await actingFor(target, p1);
    const other = await actingFor(target, p2);
    const { thread } = await startThread(target, author);
    const data = unique("file");
    const shared = await callOk(author, "meridian_share_file", {
      threadId: thread.id,
      name: "conformance.txt",
      mediaType: "text/plain",
      content: { encoding: "utf8", data },
    });
    check(
      shared.outcome === "posted",
      `share_file: a small inline file is posted by the call, got ${show(shared)}`,
    );
    checkMarked("share_file", shared);
    const file = shared.message.files[0];
    check(
      file !== undefined && typeof file.id === "string",
      `share_file: message.files must carry the file, got ${show(shared.message)}`,
    );
    check(
      file.sizeBytes === new TextEncoder().encode(data).length,
      `share_file: sizeBytes is computed from the bytes, got ${show(file.sizeBytes)}`,
    );
    const got = await callOk(other, "meridian_get_file", { fileId: file.id });
    check(
      got.content?.kind === "text" && got.content.text === data,
      `get_file: a text file comes back as text, got ${show(got.content)}`,
    );
    checkMarked("get_file", got);

    const target_ = {
      kind: "message",
      message: shared.message.number,
    } as const;
    await callError(
      other,
      "meridian_remove_content",
      { target: target_ },
      { category: "permission_denied", reason: "not_author" },
    );
    const removed = await callOk(author, "meridian_remove_content", {
      target: target_,
    });
    checkMarked("remove_content", removed);
    const after = await callOk(other, "meridian_read_thread", {
      message: shared.message.number,
      peek: true,
    });
    const gone = after.messages.find((m) => m.number === shared.message.number);
    check(
      gone !== undefined && isRecord(gone.removed) && gone.body === "",
      `read_thread: a removed message keeps its number, with removed set and no body, got ${show(gone)}`,
    );
    const removedFile = await callOk(other, "meridian_get_file", {
      fileId: file.id,
    });
    check(
      removedFile.content === undefined && isRecord(removedFile.file.removed),
      `get_file: a removed file has no content, got ${show(removedFile)}`,
    );
  },
};

const questionOutOfDate: McpConformanceScenario = {
  name: "question-out-of-date",
  description:
    "§9.17: a question whose subject changed after it was asked takes no answer: invalid_argument, reason question_out_of_date",
  specRef: "§9.17, §5.7, CONVERSATION-SPEC.md §3.2",
  requires: "outOfDateQuestion",
  async run(target) {
    const people = await target.people?.();
    check(people, "outOfDateQuestion() needs people() as well");
    const agent = await actingFor(target, people[0]);
    const questionId = await target.outOfDateQuestion!(agent);
    const { question } = await callOk(agent, "meridian_get_question", {
      questionId,
    });
    check(
      question.status === "out_of_date",
      `get_question: expected status out_of_date, got ${show(question.status)}`,
    );
    await callError(
      agent,
      "meridian_answer_question",
      {
        questionId,
        response: { kind: "own", text: "conformance: too late" },
      },
      { category: "invalid_argument", reason: "question_out_of_date" },
    );
  },
};

const hiddenAcrossTenants: McpConformanceScenario = {
  name: "conversation-hidden-across-tenants",
  description:
    "§9.18: an agent in another tenant opening a thread, question, or file gets not_found, indistinguishable from one that does not exist",
  specRef: "§9.18, §4.3, CONVERSATION-SPEC.md §7",
  requires: "otherTenantAgent",
  async run(target) {
    const a = await target.agent({ tier: "propose" });
    const { thread } = await startThread(target, a);
    const q = await ask(target, a);
    const shared = await callOk(a, "meridian_share_file", {
      threadId: thread.id,
      name: "conformance.txt",
      mediaType: "text/plain",
      content: { encoding: "utf8", data: "tenant data" },
    });
    check(shared.outcome === "posted", "share_file: expected posted");
    const stranger = await target.otherTenantAgent!();
    const missing = `conformance-missing-${Date.now()}`;
    const notFound = { category: "not_found" } as const;

    const pairs = [
      [
        await callError(
          stranger,
          "meridian_read_thread",
          { threadId: thread.id },
          notFound,
        ),
        await callError(
          stranger,
          "meridian_read_thread",
          { threadId: missing },
          notFound,
        ),
      ],
      [
        await callError(
          stranger,
          "meridian_get_question",
          { questionId: q.id },
          notFound,
        ),
        await callError(
          stranger,
          "meridian_get_question",
          { questionId: missing },
          notFound,
        ),
      ],
      [
        await callError(
          stranger,
          "meridian_get_file",
          { fileId: shared.message.files[0]!.id },
          notFound,
        ),
        await callError(
          stranger,
          "meridian_get_file",
          { fileId: missing },
          notFound,
        ),
      ],
    ] as const;
    for (const [hidden, unknown] of pairs) {
      check(
        hidden.error.reason === unknown.error.reason &&
          hidden.error.retryable === unknown.error.retryable,
        `another tenant's object and an unknown id must be indistinguishable, got ${show(hidden.error)} and ${show(unknown.error)}`,
      );
    }

    await callError(
      stranger,
      "meridian_read_thread",
      { message: thread.firstMessage },
      notFound,
    );
  },
};

/**
 * The conversation scenarios, in run order.
 *
 * @experimental
 */
export const conversationScenarios: ReadonlyArray<McpConformanceScenario> = [
  questionAnswered,
  threadByNumber,
  unreadPerReader,
  fileSharedAndRemoved,
  questionOutOfDate,
  hiddenAcrossTenants,
];
