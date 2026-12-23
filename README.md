<div align="center">

  <img width="100" height="100" alt="GhostVoid_Icon" src="https://github.com/user-attachments/assets/d5a2f52e-38e5-47b9-ab7c-97cbc848fddc" />
  
  # GhostVoid
  **Minecraft Server Management**
</div>

## About

Ghostvoid is a self-hosted Minecraft server platform with a web-based dashboard for managing an on-demand Minecraft server hosted on Hetzner Cloud.

The project combines a Vue.js frontend, a Cloudflare Worker backend and a separate API running on the Minecraft VM. It supports on-demand server provisioning, server management, persistent world storage and remote administration.

## Features

- PIN-based authentication with separate user and admin access.
- On-demand VM creation and deletion.
- Persistent Minecraft storage using a Hetzner Volume.
- Server monitoring, startup progress and online player list.
- Server type selection and cost-based provisioning.
- Whitelist and server presentation management.
- Configurable automatic server shutdown.
- Java and Bedrock support through Geyser and Floodgate.
- Remote VM administration and independent VM API updates.

## Architecture

Ghostvoid consists of three main components:

| Component | Technology | Responsibility |
|---|---|---|
| Frontend | Vue 3, TypeScript, Vite | Web dashboard |
| Backend | Cloudflare Workers, Hono | Authentication, API and infrastructure management |
| VM API | Node.js, Hono | Local Minecraft and VM administration |

The frontend communicates with the Cloudflare Worker through shared API contracts. The Worker manages the Hetzner infrastructure and forwards administrative requests to the VM Admin Hook.

The Minecraft server runs in Docker on the VM.

### Persistent storage

Minecraft data is stored on a separate Hetzner Volume mounted at `/mnt/minecraft`.

The VM is disposable infrastructure; the Volume is persistent.

- **Start:** A new VM is created when necessary and the existing Volume is attached.
- **Stop:** Minecraft is shut down gracefully and the VM is deleted.
- **Start again:** A new VM is created and the existing Volume is attached again.

The Volume must be retained when deleting a VM. Deleting it also deletes the persistent Minecraft data.

Ghostvoid is currently designed to manage one Minecraft server and its associated persistent Volume per environment.

### User and Admin access

Ghostvoid has two access levels:

**User**
- Log in using `APP_PIN`.
- View the server status and connected players.
- Start the Minecraft server using the configured default server type.

**Admin**
- Log in using `ADMIN_PIN`.
- Access all user functionality.
- Select the Hetzner server type.
- View Volume storage usage.
- Configure automatic shutdown behaviour.
- Stop the server, including graceful Minecraft shutdown and VM deletion.
- Manage the whitelist and server presentation.
- Update the VM Admin Hook through the dashboard.

Administrative operations are validated by the Worker and, where applicable, the VM API.

## Project Structure

The main project directories are organized as follows:

- `contracts/` – Shared API routes and validation schemas for the Worker and VM API.
- `frontend/` – Dashboard, components, composables and API client.
- `worker/` – Cloudflare Worker, API routes, infrastructure services and VM provisioning.
- `vm/` – VM administration API, scripts and systemd services.
- `scripts/` – Build and release scripts.

## Setup

A complete installation requires Cloudflare and Hetzner Cloud accounts, a configured domain, API credentials and persistent storage.

### 1. Prepare Hetzner Cloud

Create **two separate Hetzner Cloud projects**:

- Production
- Testing

This separation is essential. Both environments can create and delete VMs. Using the same Hetzner project could allow one environment to interfere with the infrastructure of the other.

Each project needs its own:

- Hetzner API token.
- Persistent Hetzner Volume.
- Volume ID.

The Volume must be created before using Ghostvoid.

For the initial Volume setup, create a temporary server with the Volume attached. Once the Volume has been created, delete the temporary server while explicitly retaining the Volume.

Repeat this process independently for Production and Testing.

Also configure the SSH public keys that should be available on newly provisioned VMs.

### 2. Prepare Cloudflare and DNS

Add your domain to Cloudflare and configure DNS.

Two different addresses are involved:

**Minecraft server domain**

This is the address players enter in their Minecraft clients to join the server, for example:

`mc.example.com`

It points to the public IP of the Minecraft VM. The VM updates its DNS record through the configured Cloudflare API credentials when its IP changes.

**Dashboard / Worker domain**

This is the address used to open the Ghostvoid dashboard and access the Worker API.

It can be a separate custom domain or the default Cloudflare `workers.dev` address. It must not be confused with the Minecraft server domain.

Create a Cloudflare API token with permission to manage the required DNS records.

### 3. Configure environment variables

The local development configuration uses two separate files:

| File | Environment |
|---|---|
| `.dev.vars` | Production |
| `.dev.vars.testing` | Testing |

Both files contain their respective credentials and infrastructure configuration. They must not be committed to Git.

Important variables include:

| Variable | Purpose |
|---|---|
| `APP_PIN` | Regular user authentication |
| `ADMIN_PIN` | Administrator authentication |
| `HCLOUD_TOKEN` | Hetzner API access for the respective project |
| `VOLUME_ID` | Persistent Volume ID for the respective project |
| `CF_*` | Cloudflare API and DNS configuration |
| `SSH_KEYS` | SSH keys for VM provisioning |
| `LOCATION` | Hetzner Cloud location |
| `MC_*` | Minecraft server configuration |

The exact variable names are defined in the project configuration.

Make sure that Production and Testing use their corresponding Hetzner tokens and Volume IDs. Never use the Production Volume in Testing.

For actual Cloudflare deployments, configure the corresponding variables and secrets in the Cloudflare Worker environment as well. The local `.dev.vars` files do not replace the deployed Worker secrets.

### 4. Install dependencies

Clone the repository and install dependencies:

```bash
pnpm install
```

### 5. Build and deploy

Ghostvoid uses one Cloudflare Worker project for Production and Testing. Production is deployed normally, while Testing uses Cloudflare's Preview functionality.

**Production**

Build the project:

```bash
pnpm run build
```

Deploy the Worker and its assets:

```bash
pnpm exec wrangler deploy --config frontend/dist/ghostvoid/wrangler.json
```

**Testing**

Build with the Testing environment:

```bash
CLOUDFLARE_ENV=testing VITE_APP_ENV=testing pnpm run build
```

Start the Cloudflare Preview:

```bash
pnpm exec wrangler preview --config frontend/dist/ghostvoid/wrangler.json
```

The Testing build uses `.dev.vars.testing` and the separate Testing infrastructure configuration.

The Production build uses `.dev.vars` and the Production configuration.

### 6. Start the Minecraft server

After the Cloudflare Worker is configured and deployed:

1. Open the dashboard using its Worker address.
2. Log in using the configured administrator PIN.
3. Select an available server type.
4. Start the server.

The Worker creates a new Hetzner VM, attaches the existing Volume and initializes the instance using cloud-init.

During initialization, the VM downloads the published VM release archive and installs the Admin Hook. The Minecraft server is then started.

The initial VM release is provided through Cloudflare Assets at:

`/_vm/ghostvoid-vm.tar.gz`

Therefore, the release archive must be included in the Cloudflare build and deployment before the first VM is provisioned.

## Local Development

Local development is primarily intended for frontend and application development. It does not automatically provide the infrastructure required for actual VM provisioning.

Start the Testing environment:

```bash
pnpm run dev
```

Explicitly select an environment:

```bash
pnpm run dev:testing
pnpm run dev:production
```

The default `dev` command starts Testing.

A complete provisioning test requires the corresponding Cloudflare configuration, a publicly accessible VM release archive, DNS access, Cloudflare API credentials and the appropriate Hetzner project with its persistent Volume.

## Build Commands

Run the TypeScript checks:

```bash
pnpm run type-check
```

Build the VM API:

```bash
pnpm run build:vm-api
```

Build the VM release archive:

```bash
pnpm run build:vm-release
```

Build the complete project:

```bash
pnpm run build
```

The complete build runs the type checks, generates the VM release archive and builds the frontend.

The archive is generated at:

`frontend/public/_vm/ghostvoid-vm.tar.gz`

## VM Updates

New VMs automatically receive the currently published release during provisioning. Existing VMs can be updated through the dashboard that displays the Worker and VM commit versions to administrators. When both versions are available, the VM is online and the commits differ, an `UPDATE VM` button is displayed.

The update process downloads the current VM release, installs the updated API and supporting scripts, and restarts only `minecraft-admin-hook.service`. The VM itself, Minecraft server and persistent Volume are not restarted.

## License

MIT
