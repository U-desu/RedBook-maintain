## MODIFIED Requirements

### Requirement: Lelouch commands do not invoke the LLM

The system SHALL treat user input as a **Lelouch command** when, after trimming leading and trailing whitespace, the first whitespace-separated token identifies the `lelouch` command per the rules below. Identification SHALL NOT call `ChatOpenAI.invoke`, `runReactInnerLoop`, or any code path that requests a language model completion for that input.

The first token SHALL be interpreted as follows: let `raw` be that token. Let `core` be `raw` with a single leading `/` removed if present, otherwise `raw`. Let `coreLower` be `core` converted to ASCII lowercase.

- **Exact match**: If `coreLower` is exactly `lelouch`, the line SHALL be treated as a Lelouch command.
- **Fuzzy match (limited)**: If `coreLower` is not exactly `lelouch` but has **Levenshtein distance 1** from the string `lelouch`, AND a second whitespace-separated token exists AND that token is case-insensitively one of `help`, `agent-list`, or `recovery`, the line SHALL be treated as a Lelouch command. Subcommand names used for routing SHALL be the canonical lowercase forms (`help`, `agent-list`, `recovery`).

Processing of Lelouch commands SHALL NOT call `ChatOpenAI.invoke`, `runReactInnerLoop`, or any code path that requests a language model completion for that input.

#### Scenario: User sends agent-list

- **WHEN** the user submits a line that is a Lelouch command whose subcommand is `agent-list` (ignoring extra whitespace; including forms such as `lelouch agent-list` without a leading `/` on the first token)
- **THEN** the system SHALL list checkpoint namespaces from the SQLite database using read-only access and SHALL NOT invoke the LLM

#### Scenario: User sends recovery

- **WHEN** the user submits a Lelouch command whose subcommand is `recovery` with a `checkpoint_ns` argument and optionally `thread_id`
- **THEN** the system SHALL update in-session binding for subsequent interactive dialogue and SHALL NOT invoke the LLM for that line

#### Scenario: Fuzzy first token with known subcommand

- **WHEN** the user submits a line whose first token has Levenshtein distance 1 from `lelouch` and whose second token is `agent-list`, `help`, or `recovery`
- **THEN** the system SHALL treat the line as a Lelouch command and SHALL NOT invoke the LLM for that line

### Requirement: No new checkpoint records before first real dialogue

Until the first user submission that is **not** handled as a Lelouch command, the system SHALL NOT persist new checkpoint rows that belong to a **new** interactive session run. Specifically, the system SHALL NOT call `SqliteShortTermMemory.saveMessages` and SHALL NOT instantiate `createInteractiveAgent` in a way that generates a new default `checkpoint_ns` for the session.

#### Scenario: User only uses Lelouch commands at startup

- **WHEN** the user sends one or more Lelouch commands before any normal dialogue line
- **THEN** the system SHALL NOT create a new interactive agent that writes a new `checkpoint_ns` for that session (except read-only queries for `agent-list`)

#### Scenario: First line is normal dialogue

- **WHEN** the user sends a line that is **not** a Lelouch command per the identification rules above
- **THEN** the system MAY create the interactive agent and MAY write checkpoints as part of normal dialogue behavior

### Requirement: agent-list enumerates checkpoint namespaces

The system SHALL provide the `agent-list` subcommand of the Lelouch command set, which queries the local checkpoints database and returns every distinct `checkpoint_ns` (scoped with `thread_id` when required to disambiguate). For each distinct session, the system SHALL present **at least** the following information: the current system time formatted as `yyyy-MM-dd HH:mm:ss` at the time the list is generated (may appear once per run or per entry), the `checkpoint_ns`, the `thread_id`, and the conversation summary string derived from checkpoint data. The literal segment `-对话概要-id-` SHALL appear in association with each `checkpoint_ns` in the rendered output (for example on the same line as the id or in an unambiguous labeled block). The presentation SHALL use the Ink UI to apply **distinct foreground colors** to: (1) the `checkpoint_ns`, (2) the summary text, and (3) the `thread_id` (and date stamp if shown separately), so that a human reader can distinguish id, summary, and metadata at a glance. Summary text MAY span multiple visual lines (line breaks) when needed for readability.

#### Scenario: Database has sessions

- **WHEN** `agent-list` runs and the database contains at least one non-empty `checkpoint_ns`
- **THEN** the output SHALL contain one rendered block per distinct session key, each block SHALL include `date-` (or equivalent labeled timestamp), `-对话概要-id-`, and the `checkpoint_ns`, and SHALL apply distinct colors to `checkpoint_ns`, summary, and `thread_id` as specified above

### Requirement: recovery binds memory without polluting other sessions

The system SHALL provide `recovery` as a subcommand of the Lelouch command set, accepting `checkpoint_ns` with an optional second argument `thread_id`. After recovery, subsequent interactive dialogue SHALL load and save message history only under the bound `(thread_id, checkpoint_ns)` pair. The system SHALL NOT write message history to a different `checkpoint_ns` than the one bound for that interactive agent instance unless the user performs another recovery or starts a new process with different bindings.

#### Scenario: Recovery then chat

- **WHEN** the user runs a Lelouch command equivalent to `recovery ui-example-abc` (including forms accepted by identification rules, such as without a leading `/` on the first token) and then sends a normal dialogue message
- **THEN** the interactive agent SHALL use `checkpoint_ns` equivalent to `ui-example-abc` (and default or specified `thread_id`) for load and save operations for that session
