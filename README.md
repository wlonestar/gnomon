# 圭表 · Gnomon

一个采用 Apple 液态玻璃（Liquid Glass）视觉语言的 3D 交互式日照仪（Architectural Heliodon），用于直观观察地球任意纬度与日期下的白天太阳光线角度、阴影长度与四季太阳轨迹变化。

**在线体验**：https://gnomon.wangjialei.xyz

![圭表 · Gnomon 桌面端主界面（北京 · 夏至 10:30 真太阳时 / 10:46 当地时间）](docs/screenshots/desktop-overview.png)

## 界面预览

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/desktop-calendar.png" alt="冬至低角度阴影与液态玻璃日历弹窗" />
      <p align="center"><sub>南京 · 冬至（2026/12/22）与液态玻璃日历（标注节气色点、支持年月滚轮跨年）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/desktop-time-wheel.png" alt="苹果闹钟风格液态玻璃时间滚轮" />
      <p align="center"><sub>北京 · 正午与双列液态玻璃时间滚轮（支持真太阳时 / 当地时间双向换算）</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-overview.png" alt="移动端响应式布局" width="320" />
  <br />
  <sub>移动端响应式布局：宽比锁定的 3D 画布、悬浮液态玻璃胶囊与圆角底抽屉</sub>
</p>

## 核心特性

- **全屏 3D 天球与实时大气光影**：完整呈现天球仰角环、当年夏至 / 春秋分 / 冬至参考轨道、全年日照扫掠带、8 字日行迹（Analemma），以及实时更新的 **高度角 α 垂直量角扇面** 与 **方位角 A 水平扇弧**；天空渐变随太阳高度角在晴空、黄金时刻与暮色之间平滑过渡，并透过右侧悬浮液态玻璃面板产生折射层次。
- **物理阴影与影端轨迹**：2048px 光学陶瓷罗盘与 `L/H` 影长比同心环底盘，内置中心测影立杆（绘制全天影端轨迹线）与可切换的建筑采光亭实时软阴影。
- **精确年份天文算法**：
  - 采用 Meeus 第 27 章周期项算法按所选年份与目标时区实时计算精确二分二至（支持 `1900–2100` 年平/闰年 `365 / 366` 天），不再写死固定节气日。
  - 采用 NOAA / Meeus 儒略日历表计算太阳赤纬与均时差，并通过局部东-北-天（ENU）向量无奇异点地支持 `90°S` 至 `90°N`、极昼、极夜与南半球镜像。
- **自动定位与全球城市搜索**：
  - 打开即按当前时区即时呈现当地日期与实时时间，并通过 Cloudflare Pages 边缘函数 `/api/geo`（本地回退至 GeoJS）无感匹配当前所在城市；搜索栏右侧提供一键 GPS 定位按钮。
  - 纬度滑块支持 7 条天文特征纬线磁性吸附（`南极 / 南极圈 / 南回归线 / 赤道 / 北回归线 / 北极圈 / 北极`），内置 168 座全球城市（含精确 IANA 时区，支持中文、英文、拼音首字母与国家检索）并接入 Open-Meteo 全球地理编码补全。
- **真太阳时与当地时间双向换算**：
  - 综合城市经度、当日均时差与 IANA 时区夏令时规则（含半小时/刻钟时区与跨零点 `+1日 / -1日`），真太阳时与当地时间均可通过双列滚轮实时双向联动。
  - 拖动日期或播放「年播放」时锁定平太阳时（地面参照系），使 8 字日行迹相对地面保持静止、太阳沿轨迹移动。
- **日 / 年双模式动画与多视角切换**：支持「透视 3D / 正侧剖面 / 天顶俯视」三种视角、「采光亭 / 立杆」两种受影模型，提供日播放（默认循环白天时段）与年播放，底部附带可拖拽调时的 2D 日内太阳高度角剖面图。

## 快速开始

```bash
pnpm install
pnpm dev
```

常用脚本：

- `pnpm dev`：启动 Vite 本地开发服务器
- `pnpm test`：运行天文几何、节气、时区与城市检索单元测试（Vitest）
- `pnpm typecheck`：运行 TypeScript 类型检查
- `pnpm build`：类型检查并构建生产包
- `pnpm preview`：本地预览生产构建

## 键盘快捷键

- `Space`：暂停 / 继续播放
- `←` / `→`：时刻微调 ±15 分钟
- `↑` / `↓`：日期微调 ±7 天
- `1` / `2` / `3`：切换 `透视 3D` / `正侧剖面` / `天顶俯视`
- `Esc`：关闭城市下拉列表、日历或时间滚轮弹窗

## 部署说明（Cloudflare Pages）

项目直接连接 Cloudflare Pages 自动构建部署：

- **构建命令**：`pnpm run build`
- **输出目录**：`dist`
- **Node 版本**：`22`
- **边缘函数**：仓库根目录下的 `functions/api/geo.ts` 会自动部署为同源 `GET /api/geo` 接口，读取 `request.cf` 提供无权限弹窗的初始城市与时区识别。

## 目录结构

```text
functions/
└── api/
    └── geo.ts                  # Cloudflare Pages 边缘地理定位接口 (request.cf)
docs/
└── screenshots/                # README 桌面端与移动端运行截图
src/
├── main.ts                     # 应用入口、状态管理、自动定位与日/年动画循环
├── solar/
│   ├── astronomy.ts            # Meeus 节气、NOAA 赤纬/均时差、ENU 向量与时区双向换算
│   ├── astronomy.test.ts       # 天文几何、节气与时区换算单元测试
│   ├── cities.ts               # 168 座全球城市与 IANA 时区数据 + Open-Meteo 远程检索
│   ├── cities.test.ts          # 吸附刻度、城市检索与定位匹配单元测试
│   ├── geolocation.ts          # 时区回退、边缘/IP 自动识别与浏览器 GPS 定位
│   └── presets.ts              # 7 条特征纬线、动态年份节气刻度与磁性吸附工具
├── scene/
│   ├── HeliodonScene.ts        # Three.js 全屏大气天空、天球、光路、量角扇面与软阴影
│   └── dialTexture.ts          # 2048px 光学陶瓷罗盘底盘与 HiDPI 液态玻璃 3D 浮标
├── ui/
│   ├── ControlPanel.ts         # 悬浮液态玻璃控制面板、实时读数与城市搜索（桌面/移动抽屉）
│   ├── DateCalendarPopover.ts  # 液态玻璃日历弹窗（节气色点 + 年月双列滚轮）
│   ├── TimeWheelPopover.ts     # 苹果闹钟风格液态玻璃双列时间滚轮弹窗
│   └── AltitudeChart.ts        # 可拖拽 2D 日内太阳高度角剖面图
└── styles/
    ├── tokens.css              # OKLCH 液态玻璃色彩、高光阴影、同心圆角与统一字体变量
    └── layout.css              # 全屏悬浮桌面端与防闪烁移动端响应式布局
```
