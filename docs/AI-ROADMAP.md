# AI and agentic extension roadmap

The assessment requires model-agnostic provider configuration, versioned prompts, authorized retrieval, embeddings, evaluations, and human approval for consequential actions. These are not falsely marked complete in this starter.

Recommended safe implementation sequence:
1. Add `AI_ENABLED=false` feature flag and a provider interface with deterministic fake provider for tests.
2. Add role/tenant-scoped source records and pgvector embeddings with source IDs, version, retention and access metadata.
3. Retrieve only records the authenticated principal may access; cite source references in responses.
4. Define a bounded state graph: classify request → retrieve permitted context → propose action → validate → request human approval → execute idempotently → audit.
5. Never expose arbitrary SQL, shell, URL fetch, or unrestricted API tools to the model. Validate every tool argument server-side.
6. Add a golden evaluation set covering groundedness, tool permissions, prompt injection, provider outage, repeated tool calls, and refusal/escalation.
7. Keep core wallet and transfer actions available when AI is disabled or unavailable.
