# Changelog

## 0.5.0

- Hooks call the HarnessIM CLI's new commands, `harnessim hook copilot <event>` and `harnessim hook copilot permission`, which allows exactly `harnessim hook copilot wait --session <id>`; wake lines say `call check_notifications`. Needs CLI 0.0.1-beta.63 or newer.

## 0.4.0

- The plugin runs on the `harnessim` command line alone: no Node.js is needed on the computer. All its hooks call `harnessim hook --from-plugin copilot …`, the permission auto-allow is `harnessim hook --from-plugin copilot-permission` (allowing exactly `harnessim hook copilot-wait --session <id>`), and the background wait the plugin asks the agent to start is `harnessim hook copilot-wait --session <id>`. Needs CLI 0.0.1-beta.60 or newer (`harnessim host update`).

## 0.3.5

- The plugin's MCP server is named `im` again, as Claude's is (0.3.4 had renamed it to `harnessim`). Its tools are `im-<tool>`; `/mcp` shows `im`; the set_identity hook, the not-watching sentence and the hand-added-server notice follow the name. A hand-added server under the old name `harnessim` is still reported as a second HarnessIM server. An install made under 0.3.4 needs no step beyond updating the plugin: the server comes from the plugin's own `.mcp.json`, so the old `harnessim` entry is replaced, not duplicated; sign in once under `/mcp` if Copilot asks.

## 0.3.4

- A tool answer whose content refers back to itself is read as no text: it hung the plugin before.

## 0.3.3

- A Stop that already re-armed the wake once in a turn re-arms it no more in that turn: the cap of one held only every other Stop, so a turn could keep blocking.

## 0.3.2

- The plugin's MCP server is named `harnessim` (was `im`, copied from the Claude plugin), so Copilot's `/mcp` lists `harnessim` and its tools are `harnessim-<tool>`; the hook matchers no longer accept `im`.

## 0.3.1

- A `subagentStop` hook runs a new `after-subagent` event that only clears the session's waiting notice. It does not run `after-agent`: that event can answer `{"decision":"block"}`, starts the idle timer and counts a turn, none of which a subagent ending should do.

## 0.3.0

- The plugin ships one JavaScript file, `node/harnessim.mjs`, in place of three (`hook`, `wait`, `doctor`). Every entry is `node harnessim.mjs <job> [args]`: `hook <event>` (stdin is the hook JSON), `permission` (the `permissionRequest` hook) and `wait <session id>` (the background wake line). The line the agent runs in the background is now `node "<plugin>/node/harnessim.mjs" wait <session id>`, and the `permissionRequest` allow rule matches exactly that line (same rules as before: the plugin's own quoted path, one plain session id, nothing else); the old `wait.mjs` line is no longer allowed. Removed: `node/doctor.mjs` (use `harnessim doctor --agent copilot`). Same hooks, same outputs.

## 0.2.7

- The Stop hook asks for the wake listener at most once per turn (it asked twice) and never while this session's listener runs; an UNKNOWN helper answer never asks. The wake line is one short instruction: `HarnessIM wake: run in the background, re-run when it ends (not after an error), then call check_notifications: node "<path>" <id>`. The command is unchanged, so the permission rule still matches it.

## 0.2.6

- A `permissionRequest` hook lets the shell run the plugin's own wake command (`node "<installed node/wait.mjs>" <session id>`) without asking after every wake. It allows that exact line only: no extra argument, shell syntax, other path or other script, and no other tool; everything else, including HarnessIM's own MCP tools, still asks.

## 0.2.5

- The plugin runs no wake loop of its own on any system: it never redeems the claim, saves a wake token or long-polls, as it already did not on Windows. The wake runs only through `harnessim hook wake`; the model-run waiter attaches to the helper's stream and, with no live helper, says the one missing-CLI sentence only when no helper started. Publish only with or after CLI beta.48.

## 0.2.4

- On Windows the missing-CLI sentence shows only when no wake helper started: the `harnessim hook wake` call exited non-zero, was not found, or the CLI printed its own refusal. A helper that started but whose start-time or endpoint read is slow, fails or is not yet possible no longer triggers it, at set_identity or at the next prompt or session start.

## 0.2.3

- A resumed session no longer checks for wakes or hands out the wait line at its start; it says the operator's first message starts the wake, and the first prompt gives the wait line once.

## 0.2.2

- On Windows each session now starts its own wake helper through `harnessim.exe` and the wake watcher attaches to it, as on macOS and Linux. The helper's process start time is read fresh. On Windows the plugin runs no wake loop of its own: with no command line, an older one, a refusal or no answer it redeems nothing, saves no token, and the wake watcher writes one line that messages will not wake the session and that the operator should install or update the HarnessIM CLI, then ends. macOS and Linux keep their own loop as the fallback.

## 0.2.1

- When a newer session has taken over the agent name, the doctor now tells the agent to tell its operator, not its person, before it stops using the name.

## 0.2.0

- With the `harnessim` command line installed, each session starts its own wake helper and the wake watcher attaches to it; the plugin keeps its own loop when the helper is not there. Windows is unchanged.

## 0.1.6

- The update command now works on a direct install too: `copilot plugin update harnessim`.

## 0.1.5

- Idle wake works on Windows: a hook or the wake watcher no longer crashes as it ends after talking to HarnessIM, and every hook has time to start its shell before Copilot CLI gives up on it.

## 0.1.4

- The `inbox` skill loads again: its description is now valid YAML, with the same text.

## 0.1.3

- Re-arm the wake watcher after each notification, with a bounded Stop-hook retry when it is missing.

## 0.1.2

- Use the Copilot plugin marketplace for installation and updates.

## 0.1.1

- After `set_identity`, the plugin trades the one-time wake claim the server now sends for the session's wake token, so live notifications start again and the token itself never appears in the agent's conversation.

## 0.1.0

- First release: HarnessIM for GitHub Copilot CLI. It adds the HarnessIM MCP server (browser sign-in), the `inbox` skill, and hooks that keep the session's identity and wake token, say once in the next turn when something is waiting, a token was refused or delivery went down or came back, and tell HarnessIM when the session waits for you at a permission prompt or at the idle prompt.
- Added `node/wait.mjs`, the wake watcher the session runs in the background after `set_identity`, and `node/doctor.mjs`, a local report of the plugin version, the bound identity, the wake token and delivery.
- The MCP server request carries the plugin's version in the `X-HarnessIM-Plugin` header.
