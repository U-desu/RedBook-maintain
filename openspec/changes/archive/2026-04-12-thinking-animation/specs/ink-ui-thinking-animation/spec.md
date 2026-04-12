## ADDED Requirements

### Requirement: Thinking animation during LLM wait

The Ink interactive UI SHALL display a **looping animation** (at least two distinct visual frames cycled in place) while the user is waiting for the interactive Agent to return from a call that requests a language model completion (e.g. `agent.ask` and the inner ReAct loop). The animation SHALL update on a timer with an interval between **80ms and 150ms** inclusive, so that the user can perceive progress without excessive flicker.

#### Scenario: User message triggers LLM

- **WHEN** the user submits a line that is not handled as a Lelouch command and the application invokes the interactive Agent to obtain a reply
- **THEN** the UI SHALL show the thinking animation until the reply is ready or an error is displayed

### Requirement: No thinking animation for Lelouch-only handling

The UI SHALL NOT keep the thinking animation active while processing input that is fully handled as a Lelouch command without invoking the LLM (including `agent-list`, `recovery`, and `help`).

#### Scenario: Lelouch list command

- **WHEN** the user submits a line that is recognized and handled as a Lelouch command that does not call the LLM
- **THEN** the thinking animation SHALL NOT be shown for that submission (or SHALL not be visible for a perceptible duration beyond normal render latency)

### Requirement: Animation stops when work completes

The thinking animation SHALL stop when the LLM wait ends (success or error) and SHALL not continue after the assistant message or error message is shown for that turn.

#### Scenario: Reply received

- **WHEN** the interactive Agent returns a reply string to the UI
- **THEN** the thinking animation SHALL no longer be displayed for that turn
