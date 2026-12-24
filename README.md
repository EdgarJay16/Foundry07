# 熔铸 07 · Foundry 07

一款可以在桌面浏览器里玩的多人第一人称射击游戏。从清晨的货场出发，在四层教学楼里争夺最后的安全楼层，或登上跨海列车打一场双人对决。

**[运行游戏](#运行游戏) · [房间与操作](#房间与操作) · [开发与测试](#开发与测试) · [English](#english) · [MIT](LICENSE)**

![清晨的集装箱货场，玩家持刀寻找第一把武器](docs/foundry.jpg)

| 战区 | 人数 | 玩法 |
| --- | ---: | --- |
| 铸造厂 07 | 7 | 地面潜入或跳伞，持刀开局。穿过钢桥或地下管廊，在三次缩圈中生存。 |
| 白桦教学楼 | 4 | 每层一人。楼层随机封锁，利用教室和楼梯转移。 |
| 海峡特快 | 2 | 从车厢或车顶对攻。每轮重新分配满配枪械，支持一命决胜、先到 10 分或 30 分。 |

| 白桦教学楼 | 海峡特快 |
| --- | --- |
| ![教学楼教室](docs/school.jpg) | ![列车车厢内选枪](docs/train.jpg) |

## 运行游戏

安装 [Node.js](https://nodejs.org/) 22.15 或更新版本。项目自带运行库和素材，运行游戏无需安装 npm 依赖、Blender 或 Python。

```sh
git clone https://github.com/EdgarJay16/Foundry07.git
cd Foundry07
node server.mjs
```

在桌面版 Chrome 或 Edge 打开 [http://localhost:7071](http://localhost:7071)。按 Ctrl+C 关闭服务。Windows 用户也可以解压源码后双击 [Start.cmd](Start.cmd)，它会尝试用独立的浏览器配置打开本机游戏。

可以在设置中调整画质、视角摇晃和按键保护。按 F1 查看性能。需要单独测试 WebGL 2 时，打开 [WebGL 2 模式](http://localhost:7071/?gl=1)。

## 房间与操作

1. 选择地图，输入代号，创建房间。可以直接开始，空位由电脑补齐。
2. 想与朋友在同一局域网玩，先停止本机服务，然后在可信网络上用下面的命令重新启动。请把终端显示的 LAN 地址和六位房间码发给朋友。
3. 所有人访问同一台服务器。加入房间后由房主开局，结算后可原房再战。

```powershell
# Windows PowerShell
$env:HOST = '0.0.0.0'
node server.mjs
```

```sh
# Linux / macOS
HOST=0.0.0.0 node server.mjs
```

默认服务只监听本机。局域网 HTTP 环境可能限制 WebGPU 和某些浏览器功能。独立服务器与 HTTPS 部署见 [云服说明](cloud/README.md)。

| 按键 | 动作 |
| --- | --- |
| WASD / Shift / 空格 | 移动、冲刺、跳跃或攀爬 |
| C / Q / E | 蹲下、向左或向右探身 |
| 鼠标左键 / 右键 / R | 攻击、瞄准、换弹 |
| F / G | 拾取、切换附近物资 |
| B 或 Tab / 按住 V | 背包、补给轮盘 |
| H / J | 医疗包、护甲板 |
| 按住 M / 淘汰后按 Tab | 地图、切换观战对象 |

## 开发与测试

| 路径 | 内容 |
| --- | --- |
| [public](public) | Three.js 场景、材质、角色、输入、空间音效与中英文界面 |
| [server.mjs](server.mjs) · [arena-host.mjs](arena-host.mjs) | 权威房间模拟、战斗判定、重连和不同地图的工作线程 |
| [public/assets](public/assets) | GLB 模型、纹理和 WAV 音效 |
| [tools](tools) | 原创资产生成脚本、离线打包和自动化测试 |
| [cloud](cloud) | 独立部署、可选诊断、私有报表和联机测试 |

在仓库根目录执行 `npm test` 运行游戏逻辑回归。也可单独运行以下检查。

```sh
node tools/wire-check.mjs
node tools/performance-check.mjs
python tools/verify_portable.py --source
```

可选打包工具使用 Python 3.11 或更新版本。运行 `python tools/portable.py` 在仓库的上一级生成单文件 HTML。加上 `--site` 会构建静态客户端到 `.site/dist`。静态版和单文件版使用独立的联机方式，可能连接外部信令与 STUN 服务。使用 WebRTC 时对端可能看到你的网络地址。Windows 下的 Host.cmd、WebHost.cmd 是实验性隧道入口，会联系第三方隧道服务。普通本机游戏无需执行这些脚本。

## English

Foundry 07 is a desktop browser FPS with three arenas, bot fill, room codes, spectator mode and rematches. The renderer supports WebGPU and WebGL 2. Switch to English from the lobby.

Use Node.js 22.15 or newer. Clone the repository, run `node server.mjs` in its root and open [localhost:7071](http://localhost:7071) in Chrome or Edge. No dependency installation is required to play. For LAN games, set `HOST=0.0.0.0` on a trusted network and share the server's LAN address and room code. Run `npm test` for the gameplay regression suite.

## License

原创代码、模型、贴图、音效及项目截图均以 [MIT](LICENSE) 许可发布。第三方库保留各自的版权和许可声明。

The [MIT License](LICENSE) covers the original code and game assets, including models, textures, sound effects and screenshots. Bundled libraries retain their own notices — [Three.js](public/vendor/LICENSE-three), [PeerJS](public/vendor/LICENSE-peerjs) and [ws](ws/LICENSE).
