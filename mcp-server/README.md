# Synology NAS MCP Server

An MCP ([Model Context Protocol](https://modelcontextprotocol.io)) server that lets an MCP client
(Claude Desktop, Claude Code, etc.) operate a Synology NAS over its DSM Web API: browsing files via
File Station, checking system/storage health, managing Docker/Container Manager containers,
managing Download Station tasks, and reading/updating DSM's email notification settings.

## Prerequisites

- Node.js 18+
- A Synology NAS reachable over the network, with DSM's Web API enabled (default)
- A DSM account with permission for the features you want to use. A dedicated automation account
  (rather than your personal admin account) with only the necessary package permissions is
  recommended - see [Security notes](#security-notes).

## Install & build

```sh
cd mcp-server
npm install
npm run build
```

## Configuration

All configuration is via environment variables, validated at startup (the process exits with a
clear error if anything required is missing or invalid, before any request reaches the NAS).

| Variable | Required | Default | Notes |
|---|---|---|---|
| `SYNOLOGY_HOST` | yes | - | NAS hostname or IP address |
| `SYNOLOGY_USERNAME` | yes | - | DSM account username |
| `SYNOLOGY_PASSWORD` | yes | - | DSM account password (never logged) |
| `SYNOLOGY_PORT` | no | `5001` | DSM Web API port |
| `SYNOLOGY_PROTOCOL` | no | `https` | `http` or `https` |
| `SYNOLOGY_VERIFY_TLS` | no | `true` | Set to `false` only for a self-signed cert you trust - see warning below |
| `SYNOLOGY_SESSION_NAME` | no | `nas-mcp` | DSM login `session` namespace |
| `SYNOLOGY_REQUEST_TIMEOUT_MS` | no | `15000` | Per-request timeout |
| `SYNOLOGY_MAX_INLINE_DOWNLOAD_BYTES` | no | `5000000` | `fs_download_file` refuses to inline files larger than this |
| `SYNOLOGY_OTP_CODE` | no | - | Only for 2FA-enabled accounts - see caveat below |
| `LOG_LEVEL` | no | `info` | Logged to stderr only; stdout is reserved for MCP JSON-RPC framing |

Copy `.env.example` to `.env` and fill in your values as a reference, or set these directly in your
MCP client's server config (see below).

## Smoke-testing standalone

Before wiring this into an MCP client, confirm it runs and registers its tools:

```sh
# Starts the server; it should print "Synology NAS MCP server running on stdio" to stderr
# and then wait for a client - no DSM connection is attempted until a tool is called.
SYNOLOGY_HOST=... SYNOLOGY_USERNAME=... SYNOLOGY_PASSWORD=... npm start

# Interactively list/invoke tools via the official MCP Inspector:
npx @modelcontextprotocol/inspector node dist/index.js
```

## Using with Claude Desktop / Claude Code

Add to your MCP client's config (e.g. `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "synology-nas": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-server/dist/index.js"],
      "env": {
        "SYNOLOGY_HOST": "192.168.1.10",
        "SYNOLOGY_PORT": "5001",
        "SYNOLOGY_PROTOCOL": "https",
        "SYNOLOGY_USERNAME": "your-dsm-user",
        "SYNOLOGY_PASSWORD": "your-dsm-password",
        "SYNOLOGY_VERIFY_TLS": "false"
      }
    }
  }
}
```

Or with the Claude Code CLI:

```sh
claude mcp add synology-nas -- node /absolute/path/to/mcp-server/dist/index.js
```

(then set the required env vars for that server entry via the CLI's own env-passing flags/config).

## Tools

### File Station

| Tool | Description |
|---|---|
| `fs_list_shares` | List top-level shared folders |
| `fs_list_folder` | List the contents of a folder |
| `fs_get_info` | Get metadata for one or more paths |
| `fs_create_folder` | Create a folder |
| `fs_move_or_rename` | Rename in place, or move to another folder |
| `fs_delete` | Delete one or more files/folders |
| `fs_upload_file` | Upload a file (content as base64) |
| `fs_download_file` | Download a file (returned as base64 if within the inline size limit) |

### System

| Tool | Description |
|---|---|
| `sys_get_info` | DSM model/version/uptime info |
| `sys_get_utilization` | CPU/memory/network utilization |
| `sys_get_storage` | Storage pool/volume/disk health |
| `sys_manage_packages` | List installed packages, or start/stop one |

### Docker / Container Manager

| Tool | Description |
|---|---|
| `docker_list_containers` | List containers, or get one by name |
| `docker_container_action` | Start/stop/restart a container |
| `docker_list_images` | List available images |

### Download Station

| Tool | Description |
|---|---|
| `dl_list_tasks` | List download tasks |
| `dl_get_task_info` | Get details for specific task IDs |
| `dl_create_task` | Create a task from a URL/magnet or an uploaded .torrent/.nzb |
| `dl_control_task` | Pause/resume/delete tasks |

### Notification

| Tool | Description |
|---|---|
| `notify_get_email_config` | Read DSM's email notification settings |
| `notify_set_email_config` | Update DSM's email notification settings |
| `notify_send_test_email` | Send a test email via DSM's configured SMTP relay |
| `notify_get_status` | Report whether email notifications are enabled |

## Security notes

- Use a **dedicated DSM automation account** scoped to only the packages/shares this server needs,
  rather than an admin account.
- `SYNOLOGY_VERIFY_TLS=false` disables TLS certificate verification for the NAS connection. Only
  set this if you understand the NAS uses a self-signed certificate you trust on your own network -
  it makes the connection vulnerable to interception on untrusted networks.
- Credentials are only ever read from environment variables and are never logged; API responses
  that echo back a password field (e.g. `notify_get_email_config`) have it redacted before being
  returned to the client.
- **Two-factor authentication**: if the DSM account has 2FA enabled, `SYNOLOGY_OTP_CODE` accepts a
  one-time code, but that code is single-use and expires quickly - it will not survive a server
  restart. For a long-running MCP server, prefer a dedicated automation account with 2FA disabled,
  or an app-specific password if your DSM version supports one.

## Known limitations

- The Docker/Container Manager API namespace (`SYNO.Docker.*` vs `SYNO.Core.Docker.*`) varies by
  DSM version; the client probes both and uses whichever `SYNO.API.Info` confirms, but this hasn't
  been verified against every DSM release.
- Uploads/downloads are handled as whole in-memory buffers (base64 in/out) - there is no chunked or
  streaming transfer, so very large files are impractical over this interface.
- `notify_*` field names (`enable_mail`, `smtp_server`, etc.) follow DSM's general notification API
  conventions but aren't part of Synology's published Web API guide - verify them against your DSM
  version if `notify_set_email_config` doesn't behave as expected.

## Troubleshooting

Tool errors surface the underlying DSM error code and a hint where available. Common ones:

| Code | Meaning |
|---|---|
| 102 | The requested API doesn't exist - the relevant package (e.g. Docker, Download Station) probably isn't installed |
| 105 | The DSM account lacks permission for this action |
| 106 / 107 / 119 | Session expired or invalidated - the server retries once automatically; if it still fails, check credentials |
| 400 | Incorrect DSM username/password |
| 403 / 404 / 406 | Account requires 2FA - see the 2FA caveat above |
| 407 | Too many failed logins - the source IP may be temporarily blocked by DSM |

Connection-level failures (wrong host/port, network unreachable, TLS handshake failure) produce a
message telling you which `SYNOLOGY_*` variables to check.
