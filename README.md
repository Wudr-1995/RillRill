<p align="center">
  <img src="./docs/media/rillrill-cover.png" alt="RillRill 的浮窗实拍，左侧是暖光下的纤维纸，右侧是冷光下的拉丝金属" width="1120">
</p>

<h1 align="center">RillRill</h1>

<p align="center"><strong>把专注时段放在桌面一角。</strong></p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#浮窗操作">浮窗操作</a> ·
  <a href="#打包-macos">打包 macOS</a>
</p>

RillRill 是一款可置顶的桌面倒计时。你可以一边工作一边看剩余秒数，展开任务抽屉查看当前任务的累计时间。浮窗可以随手移动，数字会随窗口缩放。

## 一眼看清剩余时间

- **浮窗计时** — 大号等宽数字、可调透明度和置顶开关。运行、暂停和结束各有独立的颜色提示。
- **任务抽屉** — 点击箭头展开或收起，展开时计时区保持原来的尺寸。选中任务后启动倒计时，累计时间会在任务行实时更新。
- **本地保存** — 任务、累计时间和外观设置保存在当前设备上。

## 材质与光照

从磨砂、纤维纸或拉丝金属中选择表面，再搭配环境光、暖聚光或冷侧光。光照强度和方向光位置可单独调整，设置里可以先看预览再应用。

<details>
<summary>查看材质与光照设置</summary>
<br>
<img src="./docs/media/material-settings.png" alt="材质设置界面，包含纤维纸预览、光照模式、光照强度和光源位置" width="350">
</details>

## 快速开始

准备 Node.js 和 npm，然后在项目目录运行以下命令。

~~~sh
git clone https://github.com/Wudr-1995/RillRill.git
cd RillRill
npm ci
npm start
~~~

从已有的本地项目目录启动时，从 `npm ci` 开始。需要打开 Electron 开发者工具时，运行 `npm run dev`。

运行 `npm test` 可检查计时、任务切换、数据恢复和窗口尺寸保存。这些测试使用模拟时钟和独立存储，不会读取桌面应用里的任务。

## 浮窗操作

| 操作 | 效果 |
| --- | --- |
| 单击数字 | 开始或暂停倒计时 |
| 双击数字 | 重置倒计时 |
| 右键计时区 | 打开设置 |
| 拖动计时区 | 移动浮窗 |
| 拖动窗口边缘 | 调整浮窗尺寸 |
| 悬停浮窗后点击数字下方的箭头 | 展开或收起任务抽屉 |

在 macOS 上，RillRill 启动时会隐藏 Dock 图标。要退出应用，右键计时区打开设置，再点击「退出应用」。

暂停、切换任务、倒计时结束或正常退出时，应用会保存当前任务的累计用时。运行期间约每 15 秒保存一次进度。双击重置会丢弃当前任务自上次开始或切换以来尚未结算的用时，已经结算的部分会保留。

## 打包 macOS

在 Apple Silicon Mac 上运行以下命令，生成 `dist/RillRill-1.0.0-arm64.dmg`。打开镜像后，将 RillRill 拖入「应用程序」。

~~~sh
npm run build:mac-dmg
~~~

<sub>Electron · 原生 JavaScript · HTML/CSS</sub>
