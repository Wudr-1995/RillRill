# 倒计时器任务栏抽屉式布局解决方案

## 项目概述
这是一个基于Electron的桌面倒计时器应用，具有可折叠的任务栏功能。任务栏采用**抽屉式展开**设计，从计时器区域下方滑出，不影响计时器区域的尺寸。

## 核心挑战与踩坑记录

### ❌ 失败的布局方案历史

#### 1. 固定尺寸方案
- **实现**: `timer-section: 120px×120px`, `task-bar: 120px width`
- **问题**: 无法响应用户窗口尺寸调整设置
- **结果**: 放弃 ❌

#### 2. Flexbox响应式方案
- **实现**: `display: flex; flex-direction: column`, `timer-section: flex: 1`, `task-bar: width: 100%`
- **问题**: 任务栏展开时必然挤压计时器区域（flexbox正常行为）
- **根本矛盾**: 在固定总高度容器中，子元素展开必然压缩其他flex元素
- **结果**: 放弃 ❌

#### 3. CSS Transform缩放方案
- **实现**: `transform: scale()` 对整个容器缩放
- **问题**: 只是视觉缩放，不是真实的窗口尺寸调整
- **结果**: 放弃 ❌

#### 4. 各种混合尝试
- CSS/JS高度控制冲突
- `updateWindowSize()` 调用时机混乱
- 一直在flexbox框架内打转，无法解决根本问题
- **结果**: 全部失败 ❌

## ✅ 最终解决方案：真正的抽屉式布局

### 核心设计思想
**脱离flexbox束缚，使用绝对定位实现真正独立的区域控制**

- 计时器区域：固定占据窗口顶部的基础高度，不受任务栏影响
- 任务栏区域：绝对定位在计时器下方，展开时向下扩展
- 窗口管理：任务栏展开时动态扩展窗口高度

### ⚠️ 关键陷阱：百分比是相对于「已扩展后的窗口」解析的

这是本项目最难缠的坑，曾让"抽屉展开后任务栏完全看不见"：

```css
#app-container { height: 100vh; }        /* 100vh = 当前窗口高度 */
#timer-section { height: 100%; }         /* → 展开后 = 整个窗口高度 */
.task-bar      { top: 100%; }            /* → 展开后 = 整个窗口高度 */
```

展开时窗口高度变成 `baseHeight + drawerHeight`，于是：

- `#timer-section` 的 `height: 100%` 撑满**整个更高的窗口** → 计时器反而被撑大
- `.task-bar` 的 `top: 100%` 落在**窗口底部之外** → 被 `#app-container` 的 `overflow: hidden` 裁掉
- 结果：窗口变高了、箭头翻转了，但任务栏**一个像素都看不见**（实测 visiblePx = 0）

**正确做法**：用一个 CSS 变量把"基础高度"显式传进去，不要用百分比推导。

```css
:root {
    --base-height: 120px;   /* 由 JS 同步 settings.windowHeight */
}

/* 计时器区域 - 只占基础高度 */
#timer-section {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: var(--base-height);
    display: flex;
    align-items: center;
    justify-content: center;
}

/* 任务栏 - 紧贴计时器下方 */
.task-bar {
    position: absolute;
    top: var(--base-height);
    left: 0;
    width: 100%;
    opacity: 0;
    transform: translateY(-16px);
}

.task-bar.expanded {
    opacity: 1;
    transform: translateY(0);
}
```

JS 侧在 `TaskManager.updateWindowSize()` 里同步这个变量：

```javascript
document.documentElement.style.setProperty('--base-height', `${baseHeight}px`);
```

这样展开后：计时器恒为 `baseHeight`，任务栏正好占据 `baseHeight → baseHeight + drawerHeight`，
既不会被裁剪，也不会挤压计时器。

### 技术实现细节

#### JavaScript窗口管理逻辑
```javascript
updateWindowSize() {
    const settings = JSON.parse(localStorage.getItem('timerSettings')) || {};
    const baseWidth = settings.windowWidth || 120;
    const baseHeight = settings.windowHeight || 120;
    const drawerVisible = this.isVisible && (this.isExpanded || this.drawerClosing);
    const drawerHeight = drawerVisible ? this.customHeight : 0;

    document.documentElement.style.setProperty('--base-height', `${baseHeight}px`);
    ipcRenderer.send('set-window-size', baseWidth, baseHeight, drawerHeight);
}
```

#### 关键控制流程
1. **任务栏展开**: `updateExpansion()` → `updateTaskBarHeight()` → `updateWindowSize()`
2. **任务栏收缩**: CSS 过渡结束后，窗口高度回到基础尺寸
3. **任务栏拖拽调整**: 实时更新窗口高度以匹配新的任务栏尺寸
4. **设置更新**: 通过 `TaskManager.updateWindowSize()` 确保考虑当前任务栏状态
5. **拖动窗口边缘**: 主进程从原生窗口高度减去抽屉高度，将计时区尺寸同步到界面和设置

### 实现效果
- ✅ **真正的抽屉式效果**: 计时器区域尺寸不变，任务栏从下方滑出
- ✅ **响应式窗口调整**: 支持用户通过设置调整窗口大小
- ✅ **宽度一致性**: 任务栏宽度始终匹配计时器区域宽度
- ✅ **流畅动画**: CSS transition实现平滑的展开/收缩效果

## 核心教训总结

### 布局架构选择
- **Flexbox适合**: 内容大小未知的流式布局
- **Flexbox不适合**: 需要某个区域尺寸完全不受其他区域影响的场景
- **绝对定位适合**: 需要精确控制各区域位置和尺寸关系的场景

### 抽屉式设计原则
1. **基础区域固定**: 主要内容区域尺寸不应受抽屉状态影响
2. **抽屉独立扩展**: 抽屉区域应该向容器外部扩展，而不是挤压内部空间
3. **容器动态适应**: 容器（窗口）尺寸应该适应抽屉的展开/收缩

### 调试要点
- 使用开发者工具验证元素的实际尺寸变化
- 区分"视觉效果"与"实际布局行为"
- 抽屉式效果的本质是"additive"而非"redistributive"
- **别信"看起来对"**：必须量 `getBoundingClientRect()` 的**可见像素数**。
  早期版本 `top: 100%` 的写法肉眼看窗口变高了、箭头也翻转了，
  但实测任务栏可见像素 = 0（整个被裁在窗口外）

## ⚠️ 数字输入框的坑（设置面板）

`input[type="number"]` **不要在 `input` 事件里回写 `input.value`**，否则会和用户抢输入：

```javascript
// ❌ 错误写法
input.addEventListener('input', () => {
    const time = parseInt(input.value) || 300;   // 空串 → NaN → 回退 300
    input.value = Math.max(1, Math.min(3600, time));  // 每次按键都回写
});
```

问题：
- 清空输入框想重新输 → `parseInt('')` = NaN → 字段被强行弹回 `300`
- 中间插入修改 → `"300"` 中间插 `8` = `"3800"` → 被 clamp 成 `3600`，用户意图被改写
- `|| 300` 还会吞掉 `0`（0 是 falsy）
- 硬上限 3600 秒让"任意时长"设不了

正确做法见 `settings.js` 的 `bindNumberInput()`：**输入时不回写，失焦/回车时才 clamp 并归一化**。

## ⚠️ "默认展开任务栏"只在启动时生效

这个偏好在**每次**应用设置时都会被重新执行，会把用户正在用的抽屉直接折叠掉。
现在只在首次加载设置时应用（`applySettings(settings, isInitialLoad)`），
改这个勾选框在**下次启动**才生效。

## 文件结构说明

### 关键文件
- `src/renderer/style.css`: CSS布局定义
- `src/renderer/timer.js`:
  - `TaskManager`类: 任务栏控制和窗口管理
  - `CountdownTimer`类: 主计时器和设置管理
- `src/renderer/index.html`: DOM结构

### 重要方法
- `TaskManager.updateWindowSize()`: 智能窗口尺寸计算
- `TaskManager.updateExpansion()`: 抽屉展开/收缩控制
- `TaskManager.updateTaskBarHeight()`: 任务栏高度设置

---
**记住**: 抽屉式布局的核心是"独立扩展"，而不是"空间重分配"！
