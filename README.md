# 熔铸 07 · Foundry 07

一款可以在桌面浏览器里玩的多人第一人称射击游戏。从清晨的货场出发，在四层教学楼里争夺最后的安全楼层，或登上跨海列车打一场双人对决。

**[运行游戏](#运行游戏) · [房间与操作](#房间与操作) · [开发与测试](#开发与测试) · [English](#english) · [MIT](LICENSE)**

![清晨的集装箱货场，玩家持刀寻找第一把武器](docs/foundry.jpg)

| 战区 | 人数 | 玩法 |
| --- | ---: | --- |
| 铸造厂 07 | 8 | 地面潜入或跳伞，持刀开局。穿过钢桥或地下管廊，在三次缩圈中生存。 |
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

可以在设置中调整画质、视角摇晃和按键保护。按 F1 打开设置与指南。需要单独测试 WebGL 2 时，打开 [WebGL 2 模式](http://localhost:7071/?gl=1)。

## 单人靶场

从大厅点「单人靶场」，或直接打开[本地靶场](http://127.0.0.1:7071/?range=1)，选枪后点击「点击试射」即可控制视角。靶场在本机运行，无需创建房间，也不会改变对局背包。

| 操作 | 功能 |
| --- | --- |
| 数字键 1–5 | V-21、AR-68、SR-7、K-39、CX-5 |
| 数字键 6–0 | LM-42、SG-8、TW-2、BR-9、P-12 |
| 减号键 / 等号键 / 滚轮 | 近战武器 / R-6 左轮 / 循环切换 |
| 左键 / 右键 / R | 射击 / 按住瞄准 / 换弹，备弹无限 |
| Tab 或 Esc | 放开鼠标，选择枪械、配件、移动靶、靶子护甲或无限弹匣 |
| F | 回到射击线，重置靶子、弹孔和当前武器的统计，保留配件 |
| F1 | 调整灵敏度和其他设置 |

正前方是 10 米靶，左右另有 5、15、20、40 米靶，击倒后约 1 秒复位。在右侧 10 米靶板上对比点射和连射的弹着分布，每格 10 厘米。换枪会装满弹匣并清掉旧弹孔，配件与统计按武器分开保留到退出靶场。命中率按开火次数计算，打中人形靶或靶板都算命中，同一发霰弹最多记一次。

## 房间与操作

1. 在基地选择地图。游客输入代号，已登录玩家使用角色名。创建房间后可以直接开始，空位由电脑补齐。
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

**和好友一起玩**　注册后首次取名免费，此后每次改名花费 100 铸币，次数不限。用角色名或固定的好友编号添加好友。队长邀请好友组队并创建房间，队员进入同一房间。开局后各自为战，胜负和战绩分开计算。账号和好友关系保存在所选服务器上。

**装备与护甲**　开局自带两格护甲，最多四格。按 F 拾取护甲板存入背包，满甲也能拾取。小板最多携带 4 块，2 秒恢复 1 格。大板最多携带 2 块，3.2 秒恢复 2 格。左键或再按补给键可取消，使用完成才扣除。铸币可在个性化界面兑换武士刀、平底锅和玩具充气锤，三种外观沿用战术刀的攻击判定。购买前可预览武器或手持姿态，拖动旋转、滚轮缩放。

默认服务只监听本机。局域网 HTTP 环境可能限制 WebGPU 和某些浏览器功能。独立服务器与 HTTPS 部署见 [云服说明](cloud/README.md)。

| 按键 | 动作 |
| --- | --- |
| WASD / Shift / 空格 | 移动、冲刺、跳跃或攀爬 |
| C 或按住 Ctrl / Q / E | 蹲下、向左或向右探身。建议开启键位保护，防止浏览器截获 Ctrl + W |
| 鼠标左键 / 右键 / R | 攻击、瞄准、换弹 |
| F / G | 拾取、切换附近物资 |
| B 或 Tab / 按住 V | 背包、补给轮盘 |
| 5 / 6 | 使用小护甲板、大护甲板，也可从背包或 V 轮盘选择 |
| H / J | 医疗包、绷带，再按取消 |
| 按住 X / I | 备用瞄准、检视武器。浏览器右键手势有冲突时可用 X 瞄准 |
| 按住 M / 淘汰后按 Tab | 地图、切换观战对象 |

## 开发与测试

| 路径 | 内容 |
| --- | --- |
| [public](public) | Three.js 场景、材质、角色、输入、空间音效与中英文界面 |
| [server.mjs](server.mjs) · [arena-host.mjs](arena-host.mjs) | 权威房间模拟、战斗判定、重连和不同地图的工作线程 |
| [public/assets](public/assets) | GLB 模型、纹理、WAV 音效与 MP3 基地音乐 |
| [tools](tools) | 原创资产生成脚本、离线打包和自动化测试 |
| [cloud](cloud) | 独立部署、可选诊断、私有报表和联机测试 |

### 武器手感与调参

[后坐力参数](public/recoil.mjs)按武器 ID 设置，`climb` 和 `side` 用角度，`stroke` 用米，`peak`、`delay` 和 `settle` 用秒，射速、伤害、弹容量仍在 [world.mjs](public/world.mjs) 中维护。

| 动作基准 | 武器 | 试玩观察点 |
| --- | --- | --- |
| AK | V-21、AR-68、SR-7 | 对墙点射，长按观察枪托压缩和持续上跳，再压枪松手检查回正 |
| UMP45 | K-39、CX-5 | 按住 Shift 前冲后直接腰射，观察枪口持续抬回，横移急停时准星较快收拢 |
| M249 | LM-42 | 连射观察供弹振动，松开移动键对比微冲的收稳时间 |
| M3 | SG-8、TW-2 | SG-8 拉泵复进时抛壳，TW-2 折开后只退出已经击发的弹壳 |
| 独立动作 | BR-9、P-12、R-6 | 检查拉栓、套筒、弹巢和开镜回弹 |

[瞄具位置](public/sight-fit.mjs)分别定义腰射时的外形尺寸、开镜后的眼距与可视窗口。用 V-21 按顺序装上反射瞄具、2 倍镜和 3 倍镜，瞄住同一个靶，交替按住 Q 和 E。检验准线与枪械的联动时，也要观察开火、松开右键和换枪后的视野恢复。

[射击镜头](public/shot-motion.mjs)在实际瞄准方向上叠加视觉震动，额外偏转不会写回下一发弹道。SG-8 的腰射与开镜各有三组冲击变化，保留最初 110 毫秒的冲击时长，后续动作适配 680 毫秒的射击周期。TW-2 在第二管可以击发前结束第一次镜头震动。系统启用「减少动态效果」时会关闭额外镜头震动。

使用机械瞄具开火时，步枪、微冲和机枪分别按各自的节奏横摆再回正。每把枪的 `ironYaw` 以度为单位，控制视场角换算前的镜头横摆幅度。反射瞄具、2 倍棱镜瞄具和 3 倍中距瞄准镜分别保留机械瞄具额外横摆的 60%、50% 和 40%。腰射或开启「减少动态效果」会关闭这段额外横摆。横摆不改变实际瞄准方向和弹道。

靶场配件栏和背包显示相对裸枪的垂直、水平后坐比例。战术握把减少 12% 垂直后坐，保留最高 20% 的移动散布减免。斜角握把减少 18% 水平后坐，保留 17% 的开镜提速。两款握把共用一个槽位。制退器同时减少 16% 垂直和水平后坐，与握把相乘，界面四舍五入到整数百分比。

[霰弹抛壳](public/shot-shell.mjs)使用红筒、黄铜底和开口的空壳。SG-8 在周期的 70% 抛出，TW-2 在折开后按剩余弹数退出一枚或两枚。可在靶场关闭「无限弹匣」，用数字键 7、8 分别检查单发、连续射击及提前换弹。

[移动动作](public/gun-motion.mjs)根据碰撞后的移动、转向、落地和开镜状态驱动枪身，客户端按每次输入发送包含后坐偏移的视线，服务端按该方向计算散布、弹道和实际伤害。

[命中标记](public/hit-marker.mjs)和[弹着效果](public/contacts.mjs)使用服务端确认结果，同一发霰弹对每个目标只结算一次，伤害数字包含实际扣除的生命与护甲，爆头、破甲和击杀分别显示。

在仓库根目录执行 `npm run test:weapons` 可复跑射击、跑动、伤害、粒子和持枪骨骼测试，执行 `npm run test:range` 可复跑靶场的换枪、命中、配件和移动测试，两组测试均无需打开浏览器。

在仓库根目录执行 `npm test` 运行游戏逻辑回归。也可单独运行以下检查。

```sh
node tools/social-check.mjs
node tools/wire-check.mjs
node tools/performance-check.mjs
python tools/verify_portable.py --source
```

可选打包工具使用 Python 3.11 或更新版本。运行 `python tools/portable.py` 在仓库的上一级生成单文件 HTML。加上 `--site` 会构建静态客户端到 `.site/dist`。静态版和单文件版使用独立的联机方式，可能连接外部信令与 STUN 服务。使用 WebRTC 时对端可能看到你的网络地址。Windows 下的 Host.cmd、WebHost.cmd 是实验性隧道入口，会联系第三方隧道服务。普通本机游戏无需执行这些脚本。

## English

Foundry 07 is a desktop browser FPS with three arenas, bot fill, room codes, spectator mode and rematches. The renderer supports WebGPU and WebGL 2. Switch to English from the lobby.

Use Node.js 22.15 or newer. Clone the repository, run `node server.mjs` in its root and open [localhost:7071](http://localhost:7071) in Chrome or Edge. No dependency installation is required to play. For LAN games, set `HOST=0.0.0.0` on a trusted network and share the server's LAN address and room code. Run `npm test` for the gameplay regression suite.

Open the [solo range](http://127.0.0.1:7071/?range=1) from the lobby to practice with all eleven firearms and your equipped melee weapon. Use number keys or the wheel to switch, Tab for attachments and targets, R to reload, and F to restart the current weapon at the firing line.

On a server with accounts, pick your first name for free. Renaming costs 100 coins each time. Add friends by name or ID and invite them to a party to enter the same room. Everyone still plays solo. Players start with two of four armor segments. Press F to store up to four light plates and two heavy plates. Use 5 or 6 to fit one, or choose from the V wheel. Cancel with the left mouse button without spending a plate. Hold Ctrl or C to crouch. Keyboard lock is recommended to protect Ctrl + W. Use H or J to heal, X to aim and I to inspect your weapon.

## License

基地音乐、胜利配乐和新增音效通过 Beatra 生成并在本地剪辑、混音。无需登录音频平台即可运行游戏。

原创代码、模型、贴图、音效及项目截图均以 [MIT](LICENSE) 许可发布。第三方库保留各自的版权和许可声明。

The [MIT License](LICENSE) covers the original code and game assets, including models, textures, sound effects and screenshots. Bundled libraries retain their own notices — [Three.js](public/vendor/LICENSE-three), [PeerJS](public/vendor/LICENSE-peerjs) and [ws](ws/LICENSE).
