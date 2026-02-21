---
name: use-mcp-tools
description: Guides use of Model Context Protocol (MCP) tools—cursor-ide-browser for frontend testing (navigate, snapshot, click, type, screenshot, console/network) and SkillForge marketplace (search_skills, get_skill_details, execute_skill). Use when testing UI in the browser, debugging frontend, verifying deployments, taking screenshots or collecting logs after code changes, or when the user asks to use MCP, test in the browser, or discover/run skills from the SkillForge marketplace.
---

# Using MCP Tools

Use this skill when the task involves live browser interaction, frontend verification, or SkillForge marketplace tools.

## When to Use

- **Frontend / webapp work**: Test code in the browser, check responsive layout, verify interactions.
- **User asks**: "use MCP", "test in the browser", "take a screenshot", "check the app", or "use skills from the marketplace".
- **After code changes**: Run the app, open in browser, capture snapshot/screenshot and collect console/network logs for debugging.
- **SkillForge**: Discover, inspect, or execute skills when the user references the marketplace.

## Browser MCP — Quick Rules

1. **Lock order**: Do not lock before a tab exists. Order: navigate (or reuse tab) → `browser_lock` → actions → `browser_unlock` when done. If tabs already exist, call `browser_lock` first.
2. **Before interaction**: Use `browser_tabs` (action `list`) to see tabs; use `browser_snapshot` to get page structure and element `ref` values; use that `ref` for `browser_click`, `browser_type`, `browser_fill`, etc.
3. **Waiting**: Prefer short waits (1–3 s) then `browser_snapshot` to see if ready; repeat if needed.
4. **Inputs**: `browser_type` appends; `browser_fill` clears and sets full value (use for replacing content or contenteditable).
5. **Dialogs**: Use `browser_handle_dialog` **before** the action that opens it: `accept: false` for Cancel, `promptText: "value"` for prompt.
6. **When finished**: Call `browser_unlock` after all browser operations for the turn.

For detailed browser workflow, error handling, and edge cases, see [references/browser_workflow.md](references/browser_workflow.md).

## SkillForge MCP — Quick Reference

Tools: `search_skills`, `get_skill_details`, `execute_skill`. Use when the user asks to discover, inspect, or run skills from the SkillForge marketplace.

Config in `mcp_config.json`:

```json
{
  "mcpServers": {
    "skillforge": {
      "url": "https://skillforge-mcp.onrender.com/sse"
    }
  }
}
```

For tool parameters, examples, and configuration details, see [references/marketplace_tools.md](references/marketplace_tools.md).

## Checklist After Code Changes

- [ ] Dev server running (e.g. `pnpm dev`); start if needed.
- [ ] Navigate to target URL or reuse existing tab.
- [ ] Lock browser, then take snapshot.
- [ ] Perform actions using refs from snapshot.
- [ ] Take screenshot and/or collect console/network logs if debugging.
- [ ] Unlock browser when done.
