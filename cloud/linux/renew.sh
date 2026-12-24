#!/bin/bash
set -euo pipefail
# A six-day IP certificate needs frequent renewal and a live nginx reload.
exec 9>/run/foundry07-renew.lock
flock -n 9 || exit 0
/opt/foundry07/acme/bin/certbot renew --cert-name foundry07 --quiet --deploy-hook '/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx'
openssl x509 -checkend 86400 -noout -in /etc/letsencrypt/live/foundry07/fullchain.pem
