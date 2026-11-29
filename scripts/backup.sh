#!/usr/bin/env bash
set -euo pipefail

# MWU-SCMS Automated Daily Backup (PostgreSQL + MinIO) with 14-day retention
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/mwu-scms}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DEST_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
RETENTION_DAYS=14

mkdir -p "${DEST_DIR}"

echo "[1/3] Dumping PostgreSQL database..."
docker exec mwu-scms-postgres pg_dump \
  -U "${POSTGRES_USER:-mwu_scms}" \
  -Fc mwu_scms > "${DEST_DIR}/mwu_scms.dump"

echo "[2/3] Mirroring MinIO buckets..."
docker run --rm --network container:mwu-scms-minio \
  -v "${DEST_DIR}/minio:/backup" \
  minio/mc:latest \
  sh -c "mc alias set local http://127.0.0.1:9000 ${S3_ACCESS_KEY} ${S3_SECRET_KEY} && mc mirror --overwrite local/mwu-clearance-docs /backup/docs && mc mirror --overwrite local/mwu-clearance-certs /backup/certs"

echo "[3/3] Generating SHA-256 manifest & pruning backups older than ${RETENTION_DAYS} days..."
(cd "${DEST_DIR}" && sha256sum mwu_scms.dump > SHA256SUMS)
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "Backup completed successfully at ${DEST_DIR}"
