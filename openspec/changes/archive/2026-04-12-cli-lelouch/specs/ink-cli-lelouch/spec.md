## ADDED Requirements

### Requirement: Lelouch commands do not invoke the LLM

The system SHALL treat user input whose trimmed text starts with the prefix `/lelouch` as a **Lelouch command**. Processing of Lelouch commands SHALL NOT call `ChatOpenAI.invoke`, `runReactInnerLoop`, or any code path that requests a language model completion for that input.

#### Scenario: User sends agent-list

- **WHEN** the user submits a line that matches `/lelouch agent-list` (ignoring extra whitespace)
- **THEN** the system SHALL list checkpoint namespaces from the SQLite database using read-only access and SHALL NOT invoke the LLM

#### Scenario: User sends recovery

- **WHEN** the user submits `/lelouch recovery <checkpoint_ns>` optionally followed by `thread_id`
- **THEN** the system SHALL update in-session binding for subsequent interactive dialogue and SHALL NOT invoke the LLM for that line

### Requirement: No new checkpoint records before first real dialogue

Until the first user submission that is **not** handled as a Lelouch command, the system SHALL NOT persist new checkpoint rows that belong to a **new** interactive session run. Specifically, the system SHALL NOT call `SqliteShortTermMemory.saveMessages` and SHALL NOT instantiate `createInteractiveAgent` in a way that generates a new default `checkpoint_ns` for the session.

#### Scenario: User only uses Lelouch commands at startup

- **WHEN** the user sends one or more Lelouch commands before any normal dialogue line
- **THEN** the system SHALL NOT create a new interactive agent that writes a new `checkpoint_ns` for that session (except read-only queries for `agent-list`)

#### Scenario: First line is normal dialogue

- **WHEN** the user sends a line that does not start with `/lelouch`
- **THEN** the system MAY create the interactive agent and MAY write checkpoints as part of normal dialogue behavior

### Requirement: agent-list enumerates checkpoint namespaces

The system SHALL provide `/lelouch agent-list` which queries the local checkpoints database and returns every distinct `checkpoint_ns` (scoped with `thread_id` when required to disambiguate). Each output line SHALL include the literal segment `-对话概要-id-` and the `checkpoint_ns`, and SHALL prefix with `date-` followed by the current system time formatted as `yyyy-MM-dd HH:mm:ss` at the time the list is generated.

#### Scenario: Database has sessions

- **WHEN** `agent-list` runs and the database contains at least one non-empty `checkpoint_ns`
- **THEN** the output SHALL contain one line per distinct session key and each line SHALL match the agreed format including `date-` and `-对话概要-id-` and the `checkpoint_ns`

### Requirement: recovery binds memory without polluting other sessions

The system SHALL provide `/lelouch recovery <checkpoint_ns>` with an optional second argument `thread_id`. After recovery, subsequent interactive dialogue SHALL load and save message history only under the bound `(thread_id, checkpoint_ns)` pair. The system SHALL NOT write message history to a different `checkpoint_ns` than the one bound for that interactive agent instance unless the user performs another recovery or starts a new process with different bindings.

#### Scenario: Recovery then chat

- **WHEN** the user runs `/lelouch recovery ui-example-abc` and then sends a normal dialogue message
- **THEN** the interactive agent SHALL use `checkpoint_ns` equivalent to `ui-example-abc` (and default or specified `thread_id`) for load and save operations for that session
