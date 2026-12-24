#!/bin/bash
# Dedicated new Ubuntu 24.04 x86_64 instance. Run only after the owner agrees
# to account registration with Let's Encrypt and its subscriber agreement.
set -Eeuo pipefail
umask 022
[[ $EUID == 0 ]] || { echo 'Run with sudo.' >&2; exit 1; }
[[ ${3:-} == --accept-le-terms ]] || { echo 'Owner approval of Let’s Encrypt terms is needed.' >&2; exit 1; }
address=$1
region=$2
cd "$(dirname "$0")/.."
[[ $(uname -m) == x86_64 && -f RELEASE && -e public/index.html && -e server.mjs ]] || exit 1
. /etc/os-release
[[ "$ID:$VERSION_ID" == ubuntu:24.04 ]] || { echo 'Expected Ubuntu 24.04'; exit 1; }
python3 - "$address" "$region" <<'PY'
import sys,ipaddress
ip=ipaddress.IPv4Address(sys.argv[1])
assert ip.is_global and not ip.is_multicast and str(ip)==sys.argv[1]
assert sys.argv[2] in ('CN','HK','JP','SG','EU','US')
PY
build=$(cat RELEASE)
[[ $build =~ ^[ym]07-[a-f0-9]{12}$ ]] || exit 1
app=/opt/foundry07
cert=/etc/letsencrypt/live/foundry07
if [[ ! -f /etc/foundry07/server.env ]]; then
  if ss -H -ltn '( sport = :80 or sport = :443 or sport = :7071 )' | grep -q .; then
    echo 'New host required. An expected port is already in use.' >&2; exit 1
  fi
  if [[ -e "$app" ]] || id foundry07 &>/dev/null; then echo 'Existing installation detected. Inspect it first.' >&2; exit 1; fi
else
  grep -Fxq "F07_ORIGIN=https://$address" /etc/foundry07/server.env
  grep -Fxq "F07_REGION=$region" /etc/foundry07/server.env
fi
# Keep upgrades away from package maintenance and live rooms. Exclude
# overlapping releases, including two launches from separate terminals.
exec 8>/run/lock/foundry07-deploy.lock
flock -n 8 || { echo 'Another release is in progress.' >&2; exit 1; }
idle(){
  local connections
  connections=$(ss -Htn state established '( sport = :7071 )') || return 1
  if [[ -n $connections ]]; then echo 'Active clients. Deferring release.' >&2; return 1; fi
}
if systemctl is-active --quiet foundry07; then
  idle
  # Include the full grace period for a disconnected player to resume.
  for n in {1..36}; do sleep 1; idle; done
else
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y --no-install-recommends ca-certificates curl nginx python3-venv xz-utils openssl
fi
install -d -m 0755 "$app/releases" /etc/foundry07 /var/www/foundry-acme
if [[ ! -e /etc/foundry07/server.env ]]; then
  printf 'F07_ORIGIN=https://%s\nF07_REGION=%s\nF07_DATA=/var/lib/foundry07\nPORT=7071\nF07_ROOMS=3\n' "$address" "$region" >/etc/foundry07/server.env
fi
id foundry07 &>/dev/null || useradd --system --user-group --home-dir /var/lib/foundry07 --shell /usr/sbin/nologin foundry07
install -d -m 0700 -o foundry07 -g foundry07 /var/lib/foundry07
if [[ ! -x $app/node/bin/node ]]; then
  (
   cd "$(mktemp -d "$app/node-setup.XXXXXXXX")"
   base=https://nodejs.org/dist/latest-v24.x
   curl -fsS --retry 3 "$base/SHASUMS256.txt" -o hashes
   grep -E '^[0-9a-f]{64}  node-v24\.[0-9]+\.[0-9]+-linux-x64\.tar\.xz$' hashes > SHA256SUMS
   [[ $(wc -l <SHA256SUMS) == 1 ]]
   pkg=$(awk '{print $2}' SHA256SUMS)
   curl -fsS --retry 3 "$base/$pkg" -o "$pkg"
   sha256sum -c SHA256SUMS
   tar -xJf "$pkg" --no-same-owner
   mv "${pkg%.tar.xz}" "$app/node"
  )
fi
"$app/node/bin/node" --check server.mjs
"$app/node/bin/node" --check arena-host.mjs
if [[ ! -x $app/acme/bin/certbot ]]; then
  python3 -m venv "$app/acme"
  "$app/acme/bin/python" -m pip install --no-cache-dir 'certbot>=5.4,<7'
fi
dest="$app/releases/$build"
if [[ ! -e "$dest" ]]; then
  incoming=$(mktemp -d "$app/releases/.incoming.XXXXXXXX")
  cp -R --no-preserve=ownership,mode public cloud linux ws server.mjs arena-host.mjs navigation.mjs package.json LICENSE RELEASE "$incoming/"
  if find "$incoming" -type l | grep -q .; then echo 'Unexpected symbolic link.' >&2; exit 1; fi
  find "$incoming/public" -type f \( -name '*.glb' -o -name '*.wav' -o -name '*.js' -o -name '*.mjs' -o -name '*.html' -o -name '*.css' \) -exec gzip -3 -k -n {} +
  chmod -R u=rwX,go=rX "$incoming"
  mv -T "$incoming" "$dest"
fi
runuser -u foundry07 -- test -r "$dest/server.mjs"
runuser -u foundry07 -- test -x "$app/node/bin/node"
cat >/etc/nginx/conf.d/foundry07-http.conf <<EOF
server {
  listen 80;
  server_name $address;
  access_log off;
  error_log /var/log/nginx/foundry07-error.log crit;
  location ^~ /.well-known/acme-challenge/ {root /var/www/foundry-acme;}
  location / {return 308 https://$address\$request_uri;}
}
EOF
nginx -t
systemctl enable --now nginx
systemctl reload nginx
if [[ ! -f "$cert/fullchain.pem" ]]; then
  "$app/acme/bin/certbot" certonly --non-interactive --agree-tos --cert-name foundry07 \
    --preferred-profile shortlived --webroot --webroot-path /var/www/foundry-acme --ip-address "$address"
fi
openssl x509 -checkip "$address" -noout -in "$cert/fullchain.pem"
sed "s/__HOST__/$address/g" linux/server.conf >/etc/nginx/conf.d/foundry07.conf
nginx -t
install -m 0644 linux/foundry07.service linux/foundry07-renew.{service,timer} /etc/systemd/system/
systemctl daemon-reload
prior=$(readlink -f "$app/live" || true)
activate(){
  ln -sfnT "$1" "$app/.next"
  mv -Tf "$app/.next" "$app/live"
  systemctl restart foundry07
}
rollback(){
  if [[ -n $prior && -d $prior && $prior != "$dest" ]]; then activate "$prior"; fi
}
# No new handshakes during the final check. A graceful nginx reload
# preserves existing sockets. Give in-flight upgrades time to reach Node.
marker=/run/foundry07-updating
trap 'unlink "$marker" 2>/dev/null || true' EXIT
touch "$marker"
systemctl reload nginx
sleep 1
idle
trap rollback ERR
activate "$dest"
curl -fs --retry 8 --retry-connrefused --retry-delay 1 --noproxy '*' -H "Host: $address" http://127.0.0.1:7071/healthz >/dev/null
curl -fsS --retry 6 --retry-connrefused --retry-delay 1 --noproxy '*' --connect-to "$address:443:127.0.0.1:443" "https://$address/healthz" >/dev/null
unlink "$marker"
trap - EXIT
systemctl enable foundry07
systemctl enable --now foundry07-renew.timer
systemctl start foundry07-renew.service
trap - ERR
echo "Published $build at https://$address/"
