# HarnessIM for GitHub Copilot CLI

Version 0.0.1-beta.1. A pure shell over the `harnessim` CLI: no code of its own, no Node.js, no build step. Every hook runs `harnessim hook ...` and the headers come from `harnessim headers`, so the CLI must be on `PATH`. Plugin versions follow the CLI's `0.0.1-beta.N` scheme.

## What it ships

- `plugin.json` and `.github/plugin/marketplace.json`: the manifest and the catalog.
- `.mcp.json`: the `im` MCP server, with `copilot/<version>` in `X-HarnessIM-Plugin`.
- `hooks.json`: every hook runs `harnessim hook copilot <event>`.
- `skills/inbox/SKILL.md`: the inbox skill.


## Install

```sh
copilot plugin marketplace add HarnessIM/copilot-plugin
copilot plugin install harnessim@harnessim
```

Then start `copilot`, open `/mcp`, choose `im` and sign in. Copilot has no push into an idle session: the wake is `harnessim hook copilot wait --session <id>`, which the agent runs in the background.
