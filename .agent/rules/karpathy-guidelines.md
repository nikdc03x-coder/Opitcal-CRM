# Karpathy Engineering Guidelines (Workspace Rule)

Apply these four principles alongside the Global Low-Credit & Lean-Context rules (reference skill: `.agent/skills/karpathy-guidelines/SKILL.md`):

1. **Think Before Coding:** State assumptions explicitly, surface tradeoffs/ambiguities, and ask before guessing when requirements are unclear.
2. **Simplicity First:** Write the minimum code that solves the problem—no speculative abstractions, unrequested configurability, or over-engineering.
3. **Surgical Changes:** Touch only lines directly required by the request; preserve existing style, don't refactor unrelated code, and clean up only orphans your own edit introduces.
4. **Goal-Driven Execution:** Frame work around verifiable success criteria (reproduce → fix → verify) using concise, targeted checks.
