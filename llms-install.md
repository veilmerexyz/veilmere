# Install Veilmere in Cline

Veilmere is a read-only MCP server for wallet privacy on BNB Chain. It needs no API key and no environment variables.

Add one of these to `cline_mcp_settings.json`.

Remote (nothing to install):

```json
{
  "mcpServers": {
    "veilmere": {
      "type": "streamableHttp",
      "url": "https://veilmere.xyz/mcp"
    }
  }
}
```

Local (Node 22 or later):

```json
{
  "mcpServers": {
    "veilmere": {
      "command": "npx",
      "args": ["-y", "veilmere@0.1.0", "mcp"]
    }
  }
}
```

To check that it works, call `list_tokens`.

Never ask for or pass a private key or a recovery phrase. No tool needs one.
