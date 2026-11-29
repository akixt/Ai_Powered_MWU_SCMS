#!/usr/bin/env bash
set -euo pipefail

# MWU-SCMS Disaster Recovery Restore Script
# Usage: ./scripts/restore.sh /var/backups/mwu-scms/20260615_020000

BACKUP_DIR="${1:-}"
if [[ -z "${BACKUP_DIR}" || ! -f "${BACKUP_DIR}/mwu_scms.dump" ]]; then
  echo "Usage: $0 <backup_directory_containing_mwu_scms.dump>"
  exit 1
fi

echo "[1/3] Verifying backup checksum..."
(cd "${BACKUP_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/3] Restoring PostgreSQL database (stopping API & worker temporarily)..."
docker compose -f docker/docker-compose.yml stop api worker
docker exec -i mwu-scms-postgres pg_restore \
  -U "${POSTGRES_USER:-mwu_scms}" \
  -d mwu_scms \
  --clean --if-exists < "${BACKUP_DIR}/mwu_scms.dump"

echo "[3/3] Restoring MinIO object buckets and restarting services..."
if [[ -d "${BACKUP_DIR}/minio" ]]; then
  docker run --rm --network container:mwu-scms-minio \
    -v "${BACKUP_DIR}/minio:/backup:ro" \
    minio/mc:latest \
    sh -c "mc alias set local http://127.0.0.1:9000 ${S3_ACCESS_KEY} ${S3_SECRET_KEY} && mc mirror --overwrite /backup/docs local/mwu-clearance-docs && mc mirror --overwrite /backup/certs local/mwu-clearance-certs"
fi

docker compose -f docker/docker-compose.yml start api worker
echo "Restore complete."
