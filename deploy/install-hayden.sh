#!/bin/bash
# 只在 hayden-max.cn 对应的阿里云 Ubuntu 主机安装。保留 Nginx、证书与 DHGT。
set -euo pipefail
umask 022
live=/var/www/personal
save=/var/www/.hayden-personal-before-sync
state=/var/www/.hayden-sync
program=/usr/local/lib/hayden-site-sync
unit=/etc/systemd/system/hayden-site-sync
first=0ea4b714fe80793e9f890a25c4d87e3b4b25621909a65cef9be8556fdeabb49c
fail() { echo "$*" >&2; exit 1; }
[[ "$(id -u)" == 0 && "$(uname -s)" == Linux ]] || fail "请在目标 Ubuntu 服务器使用 sudo"
for tool in python3 curl nginx systemctl runuser flock sha256sum; do
    command -v "$tool" >/dev/null || fail "缺少 $tool"
done
id webdeploy >/dev/null
[[ -d /var/www && ! -L /var/www && "$(stat -c %u /var/www)" == 0 ]] || fail "站点上级目录需人工确认"
[[ -z "$(find /var/www -maxdepth 0 -perm /022 -print)" ]] || fail "站点上级目录权限需人工确认"
exec 8>/run/hayden-site-install.lock
flock -n 8 || fail "另一个安装任务正在运行"
exchange() {
    /usr/bin/python3 -I - "$live" "$save" <<'PY'
import ctypes, os, sys
libc = ctypes.CDLL(None, use_errno=True)
if libc.renameat2(-100, os.fsencode(sys.argv[1]), -100, os.fsencode(sys.argv[2]), 2):
    err = ctypes.get_errno()
    raise OSError(err, os.strerror(err))
PY
}
as_webdeploy() {
    runuser -u webdeploy -- /usr/bin/python3 -I "$program/hayden_sync.py" "$1"
}
if [[ "$#" == 1 && "$1" == restore ]]; then
    [[ -L "$live" && "$(readlink "$live")" == "$state/current" && -d "$save" && ! -L "$save" ]] || fail "备份或当前链接不符，未切换"
    systemctl disable --now hayden-site-sync.timer
    exec 9<"$state/sync.lock"
    flock -w 180 9 || fail "等待同步结束超时"
    exchange
    echo "已恢复首次切换前的目录，定时同步已暂停"
    exit 0
fi
[[ "$#" == 0 ]] || fail "用法 install-hayden.sh [restore]"
cd "$(dirname "$0")"
[[ -d "$live" && ! -L "$live" && -f "$live/index.html" && ! -L "$live/index.html" ]] || fail "请核对站点目录"
[[ "$(stat -c %U "$live")" == webdeploy ]] || fail "请核对个人站归属"
[[ "$(sha256sum "$live/index.html" | cut -d' ' -f1)" == "$first" ]] || fail "个人站内容已经变化，未覆盖，请核对新版本"
[[ ! -L "$live/.well-known" && ! -L "$live/assets" && ! -L "$live/_astro" ]] || fail "旧站有自定义链接，请先检查"
for entry in "$save" "$state" "$program" "$unit.timer" "$unit.service"; do
    [[ ! -e "$entry" && ! -L "$entry" ]] || fail "已存在 $entry ，停止重复安装"
done
nginx -t
# 下载、解压和本机 HTTP 验收均在非特权账户下运行。
[[ -f hayden_sync.py && ! -L hayden_sync.py ]] || fail "同级目录缺少 hayden_sync.py"
# 首次安装中断时恢复原目录并隔离未完成的文件，下一次安装可以直接重试。
recover_install() {
    local code=$? failed item
    trap - EXIT
    if (( code == 0 )); then return; fi
    if [[ -L "$live" && "$(readlink "$live")" == "$state/current" && -d "$save" && ! -L "$save" ]]; then
        systemctl disable --now hayden-site-sync.timer || true
        exchange || fail "恢复失败，保留全部文件供检查"
    fi
    [[ -d "$live" && ! -L "$live" && ! ( -d "$save" && ! -L "$save" ) ]] || fail "目录状态变化，停止自动处理"
    failed=$(mktemp -d /var/www/.hayden-setup-failed.XXXXXXXX)
    for item in "$unit.timer" "$unit.service" "$save" "$state" "$program"; do
        if [[ -e "$item" || -L "$item" ]]; then mv -T "$item" "$failed/$(basename "$item")"; fi
    done
    systemctl daemon-reload || true
    echo "旧站未更改。未完成的安装保存在 $failed" >&2
    exit "$code"
}
trap recover_install EXIT
install -d -m 0755 "$program"
install -m 0644 hayden_sync.py "$program/hayden_sync.py"
install -m 0755 install-hayden.sh "$program/install-hayden.sh"
as_webdeploy verify
install -d -m 0755 -o webdeploy "$state"
as_webdeploy stage
cat > "$unit.service" <<'SERVICE'
[Unit]
Description=Sync verified Hayden static pages
Wants=network-online.target
After=network-online.target nginx.service

[Service]
Type=oneshot
User=webdeploy
ExecStart=/usr/bin/python3 -I /usr/local/lib/hayden-site-sync/hayden_sync.py sync
TimeoutStartSec=4min
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/var/www/.hayden-sync
NoNewPrivileges=yes
PrivateTmp=yes
PrivateDevices=yes
SERVICE
cat > "$unit.timer" <<'TIMER'
[Unit]
Description=Check Hayden's published website for updates

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
AccuracySec=15s

[Install]
WantedBy=timers.target
TIMER
systemctl daemon-reload
ln -s "$state/current" "$save"
exchange
if as_webdeploy verify && systemctl enable --now hayden-site-sync.timer && systemctl is-active --quiet hayden-site-sync.timer; then
    echo "已启用自动同步。首次发布前的目录保留在 $save"
else
    fail "新版验收失败，准备恢复首次发布前的目录"
fi
