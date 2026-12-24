# 06e · Explain and repair invalid Markdown

**Phase 5 checkpoint** · [Read](https://github.com/steamfield/relay/blob/research-archive/evidence/021/README.md), [Playground](https://github.com/steamfield/relay/blob/research-archive/evidence/022/README.md) and [VS Code](https://github.com/steamfield/relay/blob/research-archive/evidence/023/README.md) use the [shared report](https://github.com/steamfield/relay/blob/research-archive/evidence/018/README.md#diagnostic-contract). Check the full cross-host matrix and independent human and agent repair trials during assurance. [RFC 018](../../RFCs/018-publish.md) owns the shared validation contract and build reporting. [RFC 020](../../RFCs/020-reader.md) owns live recovery. [Read](../../RFCs/021-read.md), [Playground](../../RFCs/022-playground.md) and [VS Code](../../RFCs/023-vscode.md) use the same results. Verify all surfaces in [025](../../RFCs/025-assurance.md). This is part of [P7](../../Product.md), including the authoring experience for AI agents.

## Where validation begins

Validate the Markdown document before trying to draw. Use the host parser's actual block boundaries and source positions. Markdown permits unfinished text and many literal forms. Explain mistakes that change ownership, prevent parsing or make the requested result impossible. Do not flag arbitrary prose, HTML comments, indented examples, longer enclosing fences or another renderer's diagrams as broken Relay input.

- [ ] Check unreadable input, document and block budgets, selected unclosed fences, wrong closing marker or length, disrupted quote/list prefixes, commands without their marker and a marker in the wrong place. Point to the opening delimiter and the likely closer when both are known. Never invent a closing fence that absorbs the article.
- [ ] In an explicit author validation action, distinguish “No Relay diagrams found” from “All selected diagrams are valid”. For a likely mistyped info word or an indented example, explain how to opt in. Do not rewrite or claim the example automatically.
- [ ] Validate graph syntax, references, ownership, timing, nested destinations and layout after selection. Keep the earliest useful cause per failed dependency and collect independent errors in document order. Link a broken child to its failed parent. Preserve healthy siblings.
- [ ] Distinguish unsupported unmarked Mermaid, malformed selected content and ignored Markdown. Retain fallback warnings. A strict build fails on a selected error. In a preview keep the exact source, mark a prior matching rendering stale and disable stale exports. Clear the diagnostic only after the new revision passes.

## One diagnostic, two audiences

Apply the **ce:handling-errors** guidance. Treat author mistakes as expected results. State what failed, why and what to change. Name the actual token and expected alternatives when safe. Use a short excerpt and keep source, credentials and local paths out of remote logs. Report unexpected failures once at the host boundary with their cause retained locally and an operation ID. A renderer failure must never blame the author or recommend arbitrary source edits.

**Author example**
Line 8, column 11 · Unknown node `jbos`. The graph declares `jobs`. Check the spelling or declare another node.

**Proposed agent record** for the same error in a document whose line 8 begins at UTF-16 offset 100. The source line is `%%@state  jbos running`.

```json
{
  "code": "E_REFERENCE",
  "severity": "error",
  "stage": "story",
  "document": "draft-7",
  "revision": "r42",
  "block": 2,
  "range": {"start": 110, "end": 114, "line": 8, "column": 11, "endColumn": 15},
  "actual": "jbos",
  "expected": ["api", "jobs"],
  "message": "No node named jbos is declared in this graph.",
  "repair": "Check the spelling or declare another node."
}
```

- [x] Expose validation without rendering through the JS document entry. Give build integrations JSON diagnostics with stable codes and structured expected values. Preserve original half-open UTF-16 offsets, one-based display positions, document revision, block, view and related declaration ranges where available. Human wording may change independently. Document the schema version and absent fields. Do not serialize raw exceptions.
- [ ] Show the original line with a caret, accessible source jump, explanation and next action. Duplicate IDs link both declarations. An unclosed fence needs an example of the correct closing delimiter. The error must remain understandable when copied as text or announced without color.
- [ ] Offer a machine-applicable edit only when one repair is unambiguous and verifiable. Include expected text, range and revision. Verify all three, reparse, compare surrounding bytes and return remaining diagnostics. A spelling guess stays a suggestion. Ambiguous ranges or stale input leave source unchanged. Never retry invalid Markdown unchanged.

## Acceptance

Run the same fixture table through both Markdown adapters, the JS validator, strict build, editor and browser. Include CRLF, tabs, an emoji before an error, nested quotes and lists, a stale edit and two independent mistakes in one article. Test real malformed documents and review the entire reported result. Remove the range mapping and let a stale edit through in separate negative controls, then restore both.

Give a person and an AI agent the same unseen broken article and the returned diagnostics. Each must be able to locate the exact problem, propose a minimal correction, rerun validation and produce the intended diagram without changing unrelated Markdown. Record wrong turns, missing context and attempts to edit a healthy block. Keep this check separate from the release pilot.
