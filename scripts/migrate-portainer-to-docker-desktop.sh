#!/usr/bin/env bash
#
# Copies Docker/Portainer volume data from a Synology NAS to the local
# machine over SSH, then starts Portainer CE via Docker Desktop so the
# stacks documented in MigratingPortainerEnvironmentsFromSynologyToDockerDesktop.md
# can be recreated locally.
#
# Usage:
#   ./migrate-portainer-to-docker-desktop.sh <nas-user@nas-host> [remote-docker-dir] [local-dest-dir]
#
# Example:
#   ./migrate-portainer-to-docker-desktop.sh admin@192.168.1.50 /volume1/docker ~/docker-data

set -euo pipefail

NAS_HOST="${1:?Usage: $0 <nas-user@nas-host> [remote-docker-dir] [local-dest-dir]}"
REMOTE_DIR="${2:-/volume1/docker}"
LOCAL_DIR="${3:-$HOME/docker-data}"

command -v docker >/dev/null 2>&1 || { echo "docker is not installed or not on PATH (install/start Docker Desktop first)"; exit 1; }
command -v rsync >/dev/null 2>&1 || { echo "rsync is not installed"; exit 1; }

echo "==> Copying ${NAS_HOST}:${REMOTE_DIR}/ to ${LOCAL_DIR}/"
mkdir -p "${LOCAL_DIR}"
rsync -avz --progress "${NAS_HOST}:${REMOTE_DIR}/" "${LOCAL_DIR}/"

echo "==> Ensuring Portainer CE is running on Docker Desktop"
docker volume create portainer_data >/dev/null

if docker ps -a --format '{{.Names}}' | grep -qx portainer; then
  echo "Portainer container already exists, leaving it as-is."
else
  docker run -d -p 8000:8000 -p 9443:9443 \
    --name portainer --restart=always \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v portainer_data:/data \
    portainer/portainer-ce:latest
  echo "Portainer started. Open https://localhost:9443 to finish admin setup."
fi

echo "==> Done. Volume data is under ${LOCAL_DIR}."
echo "    Recreate each stack in Portainer, pointing bind mounts at ${LOCAL_DIR}/<name>"
echo "    instead of ${REMOTE_DIR}/<name>."
