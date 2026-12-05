# Matt Pocock Skills for Antigravity (`agy`)

An auto-synced native [Google Antigravity (`agy`)](https://antigravity.google) plugin packaging the promoted engineering and productivity skills from [Matt Pocock's `mattpocock/skills`](https://github.com/mattpocock/skills).

> **Upstream Credit**: All skills are authored by [Matt Pocock](https://www.aihero.dev) in [`mattpocock/skills`](https://github.com/mattpocock/skills) under the MIT License. This repository automatically flattens the promoted skills listed in upstream `.claude-plugin/plugin.json` into Antigravity's native `skills/<name>/SKILL.md` plugin layout.

## Install

```bash
agy plugin install https://github.com/hinson0/matt-pocock-skills-for-agy
```

Verify installation:

```bash
agy plugin list
```

After installing, run `/setup-matt-pocock-skills` inside a project to configure your issue tracker, triage labels, and documentation conventions.

## Update

Because third-party GitHub plugins in Antigravity are installed as local snapshots, re-run the install command when you want to pull the latest synced version:

```bash
agy plugin install https://github.com/hinson0/matt-pocock-skills-for-agy
```

If needed, uninstall first and reinstall:

```bash
agy plugin uninstall matt-pocock-skills-for-agy
agy plugin install https://github.com/hinson0/matt-pocock-skills-for-agy
```

## Sync Mechanism

A GitHub Actions workflow (`.github/workflows/sync.yml`) runs daily at `02:00 UTC` (and can be triggered manually via `workflow_dispatch`):

1. Checks out `mattpocock/skills` and reads `.claude-plugin/plugin.json` to take only promoted production skills (skipping `in-progress`, `personal`, and `misc` drafts).
2. Flattens them into `skills/<skill-name>/` and validates each `SKILL.md` frontmatter (`name` and `description`) for Antigravity compatibility.
3. Copies the upstream manifest version into `plugin.json`, records the upstream version and commit in `scripts/sync-state.json`, and updates the table below. The workflow pushes changes directly to `main`. The upstream `main` branch can change skill content between version bumps.

## Included Skills

<!-- SKILLS:START -->
| Skill | Bucket | Description |
| :--- | :--- | :--- |
| `ask-matt` | `engineering` | Ask which skill or flow fits your situation. A router over the skills in this repo. |
| `code-review` | `engineering` | Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to "review since X". |
| `codebase-design` | `engineering` | Shared vocabulary for designing deep modules. Use when the user wants to design or improve a module's interface, find deepening opportunities, decide where a seam goes, make code more testable or AI-navigable, or when another skill needs the deep-module vocabulary. |
| `diagnosing-bugs` | `engineering` | Diagnosis loop for hard bugs and performance regressions. Use when the user says "diagnose"/"debug this", or reports something broken/throwing/failing/slow. |
| `domain-modeling` | `engineering` | Build and sharpen a project's domain model. Use when discussing codebase terminology, writing or editing a GLOSSARY.md, or recording or editing an ADR. |
| `grill-me` | `productivity` | A relentless interview to sharpen a plan or design. |
| `grill-with-docs` | `engineering` | A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go. |
| `grilling` | `productivity` | Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases. |
| `handoff` | `productivity` | Compact the current conversation into a handoff document for another agent to pick up. |
| `implement` | `engineering` | Implement a piece of work based on a spec or set of tickets. |
| `implement-spec` | `engineering` | Implement the result of /to-spec and /to-tickets in code. |
| `improve-codebase-architecture` | `engineering` | Scan a codebase for deepening opportunities, present them as a visual HTML report, then grill through whichever one you pick. |
| `pr` | `engineering` | Use when writing a PR body. |
| `prototype` | `engineering` | Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, or explore what a UI should look like. |
| `research` | `engineering` | Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent. |
| `retro` | `engineering` | Conduct a retrospective on a coding session. |
| `setup-matt-pocock-skills` | `engineering` | Configure this repo for the engineering skills: set up its issue tracker, triage label vocabulary, and domain doc layout. Run once before first use of the other engineering skills. |
| `tdd` | `engineering` | Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", or wants integration tests. |
| `teach` | `productivity` | Teach the user a new skill or concept, within this workspace. |
| `to-questionnaire` | `productivity` | Turn a decision you can't fully answer into a questionnaire for someone else to fill in. |
| `to-spec` | `engineering` | Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed. |
| `to-tickets` | `engineering` | Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker). |
| `triage` | `engineering` | Move issues and external PRs through a state machine of triage roles, categorise, verify, grill if needed, and write agent-ready briefs. |
| `wait-what` | `productivity` | Stop. That last message did not land: re-pitch it. |
| `wayfinder` | `engineering` | Plan a huge chunk of work (more than one agent session can hold) as a shared map of decision tickets on your issue tracker, and resolve them one at a time until the way to the destination is clear. |
| `wizard` | `engineering` | Generate an interactive bash wizard that walks a human through steps only they can perform. Use when provisioning infrastructure, setting up credentials or CI secrets, walking an unfamiliar third-party dashboard, or running a one-off migration or cutover. Don't invoke this for steps the agent can perform itself. |
| `writing-for-agents` | `productivity` | Writing documents for agents. Use when creating or editing skills, or modifying AGENTS.md or CLAUDE.md. |
<!-- SKILLS:END -->
