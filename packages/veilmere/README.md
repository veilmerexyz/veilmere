# veilmere

Privacy control for BNB Chain from the terminal or from an AI agent. A thin client for [veilmere.xyz](https://veilmere.xyz), with no dependencies.

```
npx veilmere reveal 0xYourAddress
```

Shows what anyone can read about that wallet from public data, with an exposure score and the reasons behind it. Add `--json` for the full result.

## MCP

Add it to Claude, Cursor or any MCP client:

```json
{
  "mcpServers": {
    "veilmere": { "command": "npx", "args": ["-y", "veilmere", "mcp"] }
  }
}
```

Clients that speak HTTP can use `https://veilmere.xyz/mcp` directly.

## What is sent

Addresses, handles and public meta-addresses you pass go to veilmere.xyz. The package never asks for a private key or a recovery phrase, and no tool can move funds or revoke an approval.

## Limits

Public chain history cannot be erased. A score is not a risk rating or a judgment of the owner. Each result states what it did not read.
