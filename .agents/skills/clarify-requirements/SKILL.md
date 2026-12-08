---
name: clarify-requirements
description: Clarify an underspecified task before implementation planning. Use when the user asks to refine requirements, resolve ambiguities, or agree on acceptance criteria for a task description or specification file.
---

# Clarify requirements

Use the task description or specification path supplied by the user. If neither is available in the conversation, ask for one.

Read the task and relevant project files to establish current behavior and avoid questions that the available evidence already answers. If the task calls for behavior that differs from the current behavior, ask whether the change is intentional when the intent is unclear and would affect the outcome.

Look for ambiguities about the goal, intended users, scope, main scenarios, edge cases, constraints, and acceptance criteria. Ask only when the answer could change expected behavior, scope, or how the result is verified.

Ask one question at a time and at most five per clarification session. Start with the highest-impact ambiguity. Use concrete wording and explain in one sentence why the answer matters. When several realistic options exist, offer two to four choices and allow a free-text answer. Recommend an option with a brief reason when the context supports it. Wait for the user's answer before choosing the next question. Treat a recommendation as agreed only after the user confirms it.

As soon as the requirements are clear enough to verify, or after the fifth question has been answered, provide a concise specification in the chat covering the goal and expected outcome, scope and boundaries, agreed behavior and relevant edge cases, testable acceptance criteria, and any remaining assumptions or open questions. Record unresolved decisions as open questions and label assumptions explicitly.

Keep this stage to read-only review, discussion, and the final specification in chat. End the stage there. Implementation planning, implementation, and file edits require a separate request.
