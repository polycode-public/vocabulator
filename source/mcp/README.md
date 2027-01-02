# Vocabulator for AI assistants

A server for the Model Context Protocol. With it, an AI assistant teaches the lessons of [Polycode Vocabulator](https://vocabulator.polycode.co.uk), a free Dutch course for speakers of British English: {{course}}, and {{short}} short lists.

It is a preview. AI wrote and checked the Dutch, and no native speaker has read it.

## Add it

It needs Node.js 22 or later. In the settings of your assistant for MCP servers:

```json
{ "mcpServers": { "vocabulator": { "command": "npx", "args": ["-y", "vocabulator-mcp"] } } }
```

In Claude Code:

```bash
claude mcp add vocabulator -- npx -y vocabulator-mcp
```

Then ask: “Teach me some Dutch with Vocabulator.”

## What goes where

- The lessons come with the package. The server sends nothing, and it works with no connection.
- Your chat goes to the company of your AI assistant, and not to us. Its rules apply to what you write.
- At the end you get a link that holds how well you know each step. It opens in the app, and it holds no name and nothing that you typed.
- With `VOCABULATOR_ONLINE=on` in its environment, the server takes the newest lessons from vocabulator.polycode.co.uk. It asks for files alone. When the site does not answer, it teaches the lessons of the package and says so.

## Licences

The code is AGPL-3.0-only. The exercises and the definitions are CC BY-SA 4.0. The word levels and the word lists {{numbers}} are CC BY-NC-SA 4.0: you can use them for non-commercial purposes only, so not in paid teaching. `LICENSES.md` names each source. Each lesson ends with its credits.
