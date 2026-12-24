# 独立房间服务器

本机游玩只需在仓库根目录运行 `node server.mjs`。本目录用于自建带 HTTPS 的独立游戏服务。网页和房间 WebSocket 使用同一个站点，地图由独立工作线程模拟。

## 本地构建和验证

使用 Node.js 22.15+、Python 3.11+ 和 Pillow。在仓库根目录依次运行以下命令。

```sh
python -m pip install Pillow
python cloud/build.py --stage
node cloud/check.mjs
```

临时运行目录在仓库旁的 `<仓库名>-cloud/runtime`。测试使用本机回环地址和临时数据库，覆盖七席联机、房主移交、断线重连、确认延迟和诊断数据校验。去掉 `--stage` 会额外生成 `Foundry07-cloud.tar.gz`。

## 自建服务

运行目录内的 `server.mjs` 读取以下环境变量。请在部署环境中设置，勿提交真实配置。

| 变量 | 含义 |
| --- | --- |
| F07_ORIGIN | 本站的 HTTPS 来源，包含协议，不带路径或尾部斜杠 |
| F07_REGION | 数据实际所在区域，可选 HK、CN、SG、JP、US、EU，TEST 仅供本机测试 |
| F07_DATA | 私有可写的数据目录，默认 `/var/lib/foundry07`，需放在网站目录之外 |
| PORT | 游戏进程的本机端口，默认 7071 |
| F07_ROOMS | 同时开放的房间数，默认 3 |

请在反向代理上配置 TLS 和 WebSocket 升级，可以参照 [Nginx 模板](linux/server.conf) 和 [systemd 服务文件](linux/foundry07.service)。部署完整运行目录，直接暴露的静态资源仅限 public 目录。更新前先确认房间已清空。

[Linux 安装脚本](linux/install.sh) 面向全新 Ubuntu 24.04 x86_64 主机和独立公网 IPv4。它会以管理员权限安装系统软件、配置服务和申请证书，包含同意证书订户协议的参数。操作前请先审阅脚本、协议和环境适用性。本地运行和测试不需要执行它。

## 诊断

云服客户端提供可选的性能和故障诊断。部署者负责配置数据位置、告知玩家并管理访问权限。字段定义见 [schema.mjs](schema.mjs)，报表代码见 [report.mjs](report.mjs)。请勿将数据库、报表、访问日志或玩家邀请链接公开。
