# On-Premise Deployment Guide (Ubuntu 22.04 / 24.04 LTS)

Target Hardware Minimum: **4 vCPU, 8 GB RAM, 80 GB SSD** (supports 10,000+ students and 500+ concurrent peak users).

---

## 1. Fresh Server Hardening & Firewall (UFW)
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ufw curl git ca-certificates gnupg

sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

## 2. Install Docker Engine & Compose Plugin
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
docker compose version
```

## 3. Clone Repository & Configure Environment
```bash
sudo mkdir -p /opt/mwu-scms && sudo chown "$USER":"$USER" /opt/mwu-scms
git clone https://github.com/mwu-ict/mwu-scms.git /opt/mwu-scms
cd /opt/mwu-scms

cp .env.example .env
# Generate 64-char hex secrets:
openssl rand -hex 32
```
Populate `DATABASE_URL`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CERT_HMAC_SECRET`, `FIELD_ENCRYPTION_KEY`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `SMTP_*` in `.env` (`chmod 600 .env`).

## 4. TLS Certificates (Let's Encrypt or Internal Campus Fallback)
- **Public Domain (`clearance.mwu.edu.et`)**:
  ```bash
  sudo apt install -y certbot
  sudo certbot certonly --standalone -d clearance.mwu.edu.et
  sudo mkdir -p docker/certs
  sudo ln -sf /etc/letsencrypt/live/clearance.mwu.edu.et/fullchain.pem docker/certs/fullchain.pem
  sudo ln -sf /etc/letsencrypt/live/clearance.mwu.edu.et/privkey.pem docker/certs/privkey.pem
  ```
- **Internal Campus Network Only (Self-Signed Fallback)**:
  ```bash
  mkdir -p docker/certs
  openssl req -x509 -nodes -days 825 -newkey rsa:2048 \
    -keyout docker/certs/privkey.pem \
    -out docker/certs/fullchain.pem \
    -subj "/C=ET/ST=Oromia/L=Bale Robe/O=Madda Walabu University/CN=clearance.mwu.edu.et"
  ```

## 5. First Run, Migrations, Seed & Admin Bootstrap
```bash
docker compose -f docker/docker-compose.yml up -d --build
docker exec mwu-scms-api npx prisma migrate deploy
docker exec mwu-scms-api npx prisma db seed
```
Verify health endpoints:
```bash
curl -k https://localhost/healthz
curl -k https://localhost/api/health
```
After initial seed, immediately log in as `ADMIN-001`, rotate the password, and enroll TOTP 2FA.

## 6. Automated Daily Backups (Cron)
```bash
sudo chmod +x /opt/mwu-scms/scripts/backup.sh /opt/mwu-scms/scripts/restore.sh
(crontab -l 2>/dev/null; echo "0 2 * * * set -a && . /opt/mwu-scms/.env && set +a && /opt/mwu-scms/scripts/backup.sh >> /var/log/mwu-backup.log 2>&1") | crontab -
```

## 7. Updates, Rollbacks & Monitoring
- **Update**: `git pull --ff-only && docker compose -f docker/docker-compose.yml up -d --build`
- **Rollback**: `git checkout <previous-tag> && docker compose -f docker/docker-compose.yml up -d`
- **Optional Monitoring**: `docker compose -f docker/docker-compose.yml -f docker/docker-compose.monitoring.yml up -d`

## 8. Resource Tuning (4 vCPU / 8 GB RAM)
- PostgreSQL capped at `1.5 GB` (`shared_buffers=512MB`, `effective_cache_size=1536MB`, `max_connections=150`).
- ClamAV capped at `1.28 GB`; if RAM is constrained (< 6 GB), swap ClamAV to on-demand cron scanning or upgrade host to 16 GB RAM before peak graduation week.
- Scale horizontally when concurrent users exceed 1,500 by adding a second `api` + `worker` replica behind Nginx upstream load balancing.
