---
title: Migrating Portainer Environments from Your Synology NAS to Docker Desktop on Mac
---

# Migrating Portainer Environments from Your Synology NAS to Docker Desktop on Mac

If you've been running containers through Portainer on your Synology NAS and want to move that setup to Docker Desktop on your MacBook, you'll need to export the stacks and volumes, then reimport them on the new machine. Portainer itself doesn't have a one-click "migrate environment" button, but you can recreate everything by copying the underlying stack definitions, environment variables, and volume data.

## Prerequisites

- **Synology NAS**: With Portainer (or Portainer CE) installed and running.
- **MacBook**: With Docker Desktop installed and running.
- **SSH access**: Enabled on your Synology NAS (Control Panel > Terminal & SNMP).
- **Network access**: Both devices reachable from your local network, or an external drive to move files.

## Step 1: Inventory Your Portainer Environments

1. **Log in to Portainer** on your Synology NAS (typically at `https://<nas-ip>:9443`).
2. **List your stacks**:
   - Go to **Stacks** in the left sidebar and note the name of every stack you want to migrate.
3. **Export each stack's compose file**:
   - Open a stack, click **Editor**, and copy the full `docker-compose.yml` contents.
   - Save each one locally, e.g. `plex-stack.yml`, `pihole-stack.yml`.
4. **Note environment variables and secrets**:
   - Under each stack's **Environment variables** section, copy any values that aren't already inline in the compose file.

## Step 2: Copy Volume Data Off the NAS

Portainer stacks on Synology usually bind-mount folders under `/volume1/docker`. You need to copy that data to your Mac (or to a location Docker Desktop can mount).

1. **SSH into your NAS**:
   ```bash
   ssh your-user@<nas-ip>
   ```
2. **Locate your container data**, typically under `/volume1/docker/<container-name>`.
3. **Copy the data to your Mac** using `rsync` (run this from your Mac, not the NAS):
   ```bash
   rsync -avz your-user@<nas-ip>:/volume1/docker/ ~/docker-data/
   ```
4. **Verify permissions**: Docker Desktop on Mac runs containers inside a Linux VM, so ownership/UID mismatches from Synology's DSM users are usually not an issue, but double-check any files that rely on specific UID/GID mappings.

### Optional: Automate Steps 2-3 with a Script

[`scripts/migrate-portainer-to-docker-desktop.sh`](scripts/migrate-portainer-to-docker-desktop.sh) in this repo runs the `rsync` copy and starts Portainer CE on Docker Desktop for you:

```bash
./scripts/migrate-portainer-to-docker-desktop.sh your-user@<nas-ip> /volume1/docker ~/docker-data
```

## Step 3: Install Portainer on Docker Desktop (Optional)

If you didn't use the script above and want to keep managing containers through Portainer's UI on your Mac:

1. **Create a volume for Portainer's data**:
   ```bash
   docker volume create portainer_data
   ```
2. **Run the Portainer CE container**:
   ```bash
   docker run -d -p 8000:8000 -p 9443:9443 \
     --name portainer --restart=always \
     -v /var/run/docker.sock:/var/run/docker.sock \
     -v portainer_data:/data \
     portainer/portainer-ce:latest
   ```
3. **Open Portainer** at `https://localhost:9443` and complete the initial admin setup.

## Step 4: Recreate Your Stacks

1. In Portainer on your Mac, go to **Stacks > Add Stack**.
2. **Name the stack** the same as it was on the NAS.
3. **Paste the compose file** you saved in Step 1.
4. **Update volume paths**: Replace any `/volume1/docker/...` bind-mount paths with the corresponding path under `~/docker-data/...` from Step 2.
5. **Add environment variables** you noted earlier.
6. **Deploy the stack** and confirm the containers start correctly.
7. Repeat for each stack you inventoried.

## Step 5: Verify and Clean Up

1. **Check container logs** in Portainer (or `docker logs <container>`) to confirm each service started without errors.
2. **Test each service** (web UI, ports, data) to make sure it behaves the same as it did on the NAS.
3. **Update any DNS/reverse proxy entries** that pointed at the NAS's IP so they now point at your Mac, if applicable.
4. Once you've confirmed everything works, you can stop or remove the old stacks on the Synology NAS to avoid running duplicate services.

By exporting each stack's compose file, copying the associated volume data, and redeploying through Portainer (or plain `docker compose`) on Docker Desktop, you can fully move your containerized services from a Synology NAS to your MacBook.
