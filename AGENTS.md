## Agent Skills & Operational Rules

The rules below are self-contained project instructions. Apply them directly; a separately installed skill is not a prerequisite for starting work.

1. **Coding & Refactoring (local adaptation of `karpathy-guidelines`):**
   - Before editing, briefly state material assumptions and an observable success criterion.
   - Choose the simplest implementation that meets the request. Avoid speculative features and unnecessary abstractions.
   - Change only files and lines needed for the task; follow existing conventions and preserve unrelated work.
   - Remove only unused code introduced by your own changes. Do not refactor unrelated code.
   - Verify the result with checks appropriate to the change and report any remaining limitations.

2. **Planning & Feature Design:**
   - For new features or architectural changes, inspect the existing implementation, consider edge cases, and give a brief plan before coding. Continue with implementation when the request authorizes it.
   - Resolve routine choices using repository context and reasonable, stated assumptions. Ask only when a missing answer materially affects the outcome and cannot be discovered locally.
   - Run a `grill-me` interview only when the user explicitly requests it. It is not a mandatory planning or approval gate.

3. **Session Continuation (`handoff`):**
   - Only when the user explicitly requests a handoff or types `@handoff`, summarize the session for a fresh session. Use the skill if available; otherwise write the handoff directly.

4. **Skill Discovery & Missing Skills:**
   - Use available specialized skills when relevant. Discover additional skills only when needed to complete the task or when requested.
   - If a skill named in these project rules is unavailable, follow the self-contained rules here and continue with available tools. Do not ask for permission to work without it or repeatedly display a missing-skill warning.
   - If an essential capability is actually missing, explain the concrete blocker and ask only for the information or access needed to resolve it.
   - These instructions do not bypass tool permissions or required approvals for destructive or external actions.

5. **React Quality (`react-best-practices`):**
   - Use the available `build-web-apps:react-best-practices` skill (or an equivalent installed `react-best-practices`) for React code creation, review, refactoring, and performance work.
   - If unavailable, follow existing React conventions, keep state minimal, preserve hook correctness, avoid unnecessary effects and render work, and run relevant checks. Its absence alone must not block the task.

Sources reviewed on 2026-10-26 (the project adaptations above govern local workflow):
- [Karpathy Guidelines](https://github.com/forrestchang/andrej-karpathy-skills/blob/main/skills/karpathy-guidelines/SKILL.md)
- [Matt Pocock's grill-me](https://github.com/mattpocock/skills/blob/main/skills/productivity/grill-me/SKILL.md) marks the interview as user-invoked (`disable-model-invocation: true`).
- [OpenAI: Custom instructions with AGENTS.md](https://developers.openai.com/codex/guides/agents-md)

## Product detail viewport and gallery rules

- On desktop (width >= 1024px), the complete product detail must fit inside the viewport: site header, product heading, gallery/illustration, all configuration fields, prices, and action buttons. Neither the page nor the configuration panel may require vertical scrolling. Do not achieve this by clipping controls or hiding required information; use compact responsive layout. Keep normal document scrolling on mobile.
- Verify every product category at 1366x768 and 1024x600, including the additional plank modes and unavailable variants. Account for the site header and maintain visible space above the product heading.
- Desktop product details use a focused viewport layout without the site footer; other pages and mobile details retain the footer.
- The gallery and visualization must retain matching container dimensions. Illustrations use bounded height and contain sizing.
- The lightbox is a centered white window, approximately 65% of the desktop viewport, with blurred surroundings, brown controls with strong hover feedback, and no visible image counter. Closing it preserves the last viewed image in the gallery.
