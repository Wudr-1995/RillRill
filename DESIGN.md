# Countdown Timer Desktop Application Design

## Overview
A minimal floating desktop countdown timer that displays remaining time in seconds with intuitive mouse controls and a settings panel.

## UI Design

### Main Timer Window

- The default timer area is 120 × 120 pixels. The surface is translucent with a 14px corner radius and an inset state outline.
- Countdown digits and task times use the system monospace font with tabular numbers. Labels and settings use the system UI font.
- Automatic type sizing fits the digits to the timer area. A manual size is also limited by the available width.
- The running outline is green, the paused outline is amber, and the finished timer briefly flashes red before settling on a red state.
- Matte uses the saved background palette. Fiber paper and brushed metal have independent surface colors and combine their lettering with the lit surface.
- The timer and drawer use the same light position. The renderer caches the paper or metal texture and redraws it when its dimensions, material, or lighting change.

### Task Drawer

- The drawer is positioned below the fixed timer height. Its surface uses a darker shade of the active timer color.
- On collapse, the drawer slides upward and fades out over 170ms. The native window shrinks after the transition. Reopening cancels the pending shrink.
- Task rows update the selected task’s displayed time during the countdown. Time is saved when the countdown pauses or finishes, or when the active task changes.

### Settings Panel

- Open settings by right-clicking the timer. The panel shares the timer’s rounded shapes, palette, and typography.
- Settings are grouped into 计时 (duration and presets), 外观 (size, matte color, opacity, font size, always on top), 材质 (three materials, light preset, intensity, and source position), and 任务 (drawer visibility and startup state).
- The material tab has a local preview. Saving applies the preferences to the timer. The first textured finish starts with a matching light; subsequent material and light choices are independent. The last position for each directional light is saved.
- The native window adjusts to the active tab’s content. The close icon discards edits, and Apply & Close saves them.

## Interaction Design

### Mouse Controls
- **Single Left Click**: Start/Pause countdown
- **Double Left Click**: Reset to original time
- **Right Click**: Open settings panel
- **Drag**: Move window position (entire window as drag handle)

### Keyboard Shortcuts (Optional)
- **Space**: Start/Pause
- **R**: Reset
- **S**: Settings
- **Esc**: Close settings panel

## Technical Architecture

### Technology Stack
- **Framework**: Electron (cross-platform desktop app)
- **Frontend**: HTML5 + CSS3 + JavaScript/TypeScript
- **Styling**: CSS with animations and transitions
- **State Management**: Simple JavaScript state machine

### Core Components

#### 1. Main Timer Component
```javascript
class CountdownTimer {
  constructor() {
    this.timeRemaining = 0;
    this.initialTime = 0;
    this.isRunning = false;
    this.intervalId = null;
  }
  
  start() { /* Start countdown */ }
  pause() { /* Pause countdown */ }
  reset() { /* Reset to initial time */ }
  setTime(seconds) { /* Set new countdown time */ }
}
```

#### 2. Settings Manager
```javascript
class SettingsManager {
  constructor() {
    this.settings = {
      defaultTime: 300, // 5 minutes
      alwaysOnTop: true,
      opacity: 0.9,
      position: { x: 100, y: 100 }
    };
  }
  
  save() { /* Save to local storage */ }
  load() { /* Load from local storage */ }
}
```

#### 3. Window Manager
```javascript
class WindowManager {
  createMainWindow() { /* Create floating timer window */ }
  createSettingsWindow() { /* Create settings popup */ }
  setAlwaysOnTop(enabled) { /* Toggle always on top */ }
  setOpacity(value) { /* Set window opacity */ }
}
```

## File Structure
```
countdown-timer/
├── package.json
├── main.js              # Electron main process
├── src/
│   ├── renderer/
│   │   ├── index.html   # Main timer UI
│   │   ├── settings.html # Settings panel
│   │   ├── style.css    # All styling
│   │   ├── timer.js     # Timer logic
│   │   └── settings.js  # Settings logic
│   └── assets/
│       └── icon.png     # Application icon
└── build/               # Build output
```

## Features

### Core Features
1. **Countdown Display**: Large, clear seconds display
2. **Mouse Controls**: Intuitive click interactions
3. **Settings Panel**: Time configuration and preferences
4. **Floating Window**: Always visible, moveable
5. **State Persistence**: Remember settings between sessions

### Enhanced Features
1. **Visual Notifications**: Screen flash or color change when time's up
2. **Sound Alerts**: Optional audio notification
3. **Multiple Timers**: Support for multiple concurrent timers
4. **Themes**: Light/dark mode options
5. **Hotkeys**: Global keyboard shortcuts

## Implementation Plan

### Phase 1: Core Functionality
1. Set up Electron project structure
2. Create main floating window with basic UI
3. Implement countdown timer logic
4. Add mouse click controls
5. Create basic settings panel

### Phase 2: Polish & Features
1. Add visual states and animations
2. Implement settings persistence
3. Add sound notifications
4. Improve UI styling and responsiveness
5. Add window positioning and sizing options

### Phase 3: Enhancements
1. Multiple timer support
2. Global hotkeys
3. Themes and customization
4. System tray integration
5. Auto-updater

## Technical Considerations

### Performance
- Use requestAnimationFrame for smooth updates
- Minimize CPU usage when paused
- Efficient DOM updates

### Cross-Platform
- Test on Windows, macOS, and Linux
- Handle different window management behaviors
- Consider platform-specific UI guidelines

### User Experience
- Intuitive controls without instructions needed
- Clear visual feedback for all states
- Minimal resource usage
- Quick startup time

## Success Metrics
- App launches in under 2 seconds
- Uses less than 50MB RAM
- Responsive to all mouse interactions
- Settings persist correctly
- Window stays on top when configured
- Accurate timing (within 1 second precision)

---

# Task List Feature Design (Version 2.0)

## 1. Feature Overview

Extending the existing countdown timer with a task management system that allows users to track time spent on different tasks.

## 2. New Requirements

### 2.1 Core Task Features
- **Task Creation**: Add new tasks with names
- **Task Selection**: Choose which task is currently active
- **Time Tracking**: Automatically accumulate countdown time to selected task
- **Task Completion**: Mark tasks as completed/incomplete
- **Task Deletion**: Remove tasks with confirmation dialog
- **Data Persistence**: Save task data between app sessions

### 2.2 UI Enhancements
- **Collapsible Task Bar**: Located below countdown timer, separate rounded rectangle
- **Toggle Control**: Arrow button to expand/collapse task bar
- **Settings Integration**: Option to show/hide task bar entirely
- **Visual Consistency**: Match existing design language

### 2.3 Interaction Design
- **Left Click**: Select task
- **Checkbox**: Toggle completion status
- **Right Click**: Delete task (with confirmation)
- **Double Click**: Edit task name (future feature)

## 3. Technical Implementation

### 3.1 Enhanced Data Structure

```javascript
// Task class
class Task {
  constructor(name) {
    this.id = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.name = name;
    this.totalTime = 0; // Total seconds accumulated
    this.completed = false;
    this.createdAt = new Date().toISOString();
  }
  
  addTime(seconds) {
    this.totalTime += seconds;
  }
  
  getFormattedTime() {
    const hours = Math.floor(this.totalTime / 3600);
    const minutes = Math.floor((this.totalTime % 3600) / 60);
    const seconds = this.totalTime % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}

// Task Manager
class TaskManager {
  constructor() {
    this.tasks = [];
    this.currentTaskId = null;
    this.isVisible = true;
    this.isExpanded = false;
    this.loadData();
  }
  
  createTask(name) { /* Create new task */ }
  selectTask(taskId) { /* Set current active task */ }
  toggleTaskCompletion(taskId) { /* Toggle completed status */ }
  deleteTask(taskId) { /* Remove task after confirmation */ }
  addTimeToCurrentTask(seconds) { /* Add time to selected task */ }
  saveData() { /* Persist to localStorage */ }
  loadData() { /* Load from localStorage */ }
}
```

### 3.2 Enhanced UI Structure

```html
<div id="app-container">
  <!-- Existing timer container -->
  <div id="timer-container">
    <div id="timer-display">300</div>
  </div>
  
  <!-- New toggle button (only visible when task bar is enabled) -->
  <div id="task-toggle" class="task-toggle">
    <span class="toggle-arrow">▼</span>
  </div>
  
  <!-- New task bar container -->
  <div id="task-bar" class="task-bar collapsed">
    <div class="task-header">
      <span class="current-task-label">当前任务</span>
      <button class="add-task-btn" title="添加任务">+</button>
    </div>
    
    <div class="task-list" id="task-list">
      <!-- Task items will be dynamically generated -->
    </div>
    
    <!-- Input for new task (initially hidden) -->
    <div class="add-task-input-container" style="display: none;">
      <input type="text" class="add-task-input" placeholder="输入任务名称..." maxlength="50">
      <button class="confirm-add-task">✓</button>
      <button class="cancel-add-task">✕</button>
    </div>
  </div>
</div>
```

### 3.3 Task Item Template

```html
<div class="task-item" data-task-id="{taskId}">
  <input type="checkbox" class="task-checkbox" {checked}>
  <span class="task-name {completed-class}">{taskName}</span>
  <span class="task-time">{formattedTime}</span>
  <span class="current-indicator" style="display: {selectedDisplay}">●</span>
</div>
```

## 4. Styling Guidelines

### 4.1 Layout Specifications
- **Container Spacing**: 8px gap between timer and toggle button
- **Toggle Button**: 30px height, full width, centered arrow
- **Task Bar**: Max height 200px, scroll if needed
- **Task Items**: 32px height, 8px padding
- **Border Radius**: 12px (consistent with timer)

### 4.2 Color Scheme Extensions
```css
:root {
  /* Existing variables */
  --font-size: clamp(16px, 8vw, 48px);
  --bg-color: rgba(0, 0, 0, 0.8);
  
  /* New task-related colors */
  --task-bg-color: var(--bg-color);
  --task-border-color: rgba(255, 255, 255, 0.1);
  --task-text-color: #ffffff;
  --task-selected-color: #f97316;
  --task-completed-color: #10b981;
  --task-hover-color: rgba(255, 255, 255, 0.05);
}
```

### 4.3 Animation Specifications
```css
/* Task bar expand/collapse */
.task-bar {
  transition: max-height 0.3s ease-in-out, opacity 0.2s ease;
  overflow: hidden;
}

.task-bar.collapsed {
  max-height: 0;
  opacity: 0;
}

.task-bar.expanded {
  max-height: 200px;
  opacity: 1;
}

/* Toggle arrow rotation */
.toggle-arrow {
  transition: transform 0.3s ease;
}

.task-toggle.expanded .toggle-arrow {
  transform: rotate(180deg);
}

/* Task item interactions */
.task-item {
  transition: background-color 0.2s ease, transform 0.1s ease;
}

.task-item:hover {
  background-color: var(--task-hover-color);
  transform: scale(1.01);
}

.task-item.selected {
  border-left: 3px solid var(--task-selected-color);
  background-color: rgba(249, 115, 22, 0.1);
}
```

## 5. Enhanced Settings Integration

### 5.1 New Setting Options
Add to `settings.html`:
```html
<div class="setting-group">
  <div class="checkbox-group">
    <input type="checkbox" id="show-task-bar" checked>
    <label for="show-task-bar">显示任务栏</label>
  </div>
  <div class="checkbox-group">
    <input type="checkbox" id="task-bar-expanded" checked>
    <label for="task-bar-expanded">默认展开任务栏</label>
  </div>
</div>
```

### 5.2 Settings Data Structure Extension
```javascript
// Extended settings object
const enhancedSettings = {
  // Existing settings
  defaultTime: 300,
  windowWidth: 120,
  windowHeight: 120,
  fontSize: 'auto',
  backgroundColor: 'rgba(0, 0, 0, 0.8)',
  alwaysOnTop: true,
  opacity: 0.9,
  
  // New task-related settings
  showTaskBar: true,
  taskBarDefaultExpanded: false,
  maxTasksDisplayed: 10
};
```

## 6. Integration with Existing Timer Logic

### 6.1 Modified CountdownTimer Class
```javascript
class CountdownTimer {
  constructor() {
    // Existing properties...
    this.taskManager = new TaskManager();
    this.timerStartTime = null;
  }
  
  start() {
    // Existing start logic...
    this.timerStartTime = Date.now();
    // ... rest of start method
  }
  
  pause() {
    // Add time to current task when pausing
    if (this.isRunning && this.timerStartTime && this.taskManager.currentTaskId) {
      const elapsedSeconds = Math.floor((Date.now() - this.timerStartTime) / 1000);
      this.taskManager.addTimeToCurrentTask(elapsedSeconds);
      this.timerStartTime = null;
    }
    // Existing pause logic...
  }
  
  finish() {
    // Add remaining time to current task when finishing
    if (this.taskManager.currentTaskId) {
      const totalElapsed = this.initialTime - this.timeRemaining;
      this.taskManager.addTimeToCurrentTask(totalElapsed);
    }
    // Existing finish logic...
  }
  
  reset() {
    // Don't add time when resetting manually
    this.timerStartTime = null;
    // Existing reset logic...
  }
}
```

## 7. Window Size Management

### 7.1 Dynamic Height Calculation
```javascript
function calculateRequiredHeight() {
  const baseHeight = 120; // Timer container
  let additionalHeight = 0;
  
  if (taskManager.isVisible) {
    additionalHeight += 30; // Toggle button
    
    if (taskManager.isExpanded) {
      const taskCount = Math.min(taskManager.tasks.length, 6); // Max 6 visible
      const taskListHeight = Math.max(60, taskCount * 32 + 40); // Header + items
      additionalHeight += Math.min(taskListHeight, 200); // Max height cap
    }
  }
  
  return baseHeight + additionalHeight;
}

function updateWindowSize() {
  const currentWidth = getCurrentWindowWidth();
  const requiredHeight = calculateRequiredHeight();
  
  ipcRenderer.send('set-window-size', currentWidth, requiredHeight);
}
```

## 8. Data Migration Strategy

### 8.1 Version Detection
```javascript
function initializeTaskData() {
  const existingSettings = localStorage.getItem('timerSettings');
  const existingTasks = localStorage.getItem('taskData');
  
  if (!existingTasks) {
    // First time user - create empty task data
    const initialTaskData = {
      version: '2.0',
      tasks: [],
      currentTaskId: null,
      isVisible: true,
      isExpanded: false,
      lastUpdated: new Date().toISOString()
    };
    localStorage.setItem('taskData', JSON.stringify(initialTaskData));
  }
  
  // Ensure settings include new task-related options
  if (existingSettings) {
    const settings = JSON.parse(existingSettings);
    if (settings.showTaskBar === undefined) {
      settings.showTaskBar = true;
      settings.taskBarDefaultExpanded = false;
      localStorage.setItem('timerSettings', JSON.stringify(settings));
    }
  }
}
```

## 9. Error Handling and Edge Cases

### 9.1 Data Corruption Handling
```javascript
function validateTaskData(data) {
  if (!data || typeof data !== 'object') return false;
  if (!Array.isArray(data.tasks)) return false;
  
  // Validate each task
  for (let task of data.tasks) {
    if (!task.id || !task.name || typeof task.totalTime !== 'number') {
      return false;
    }
  }
  
  return true;
}

function recoverFromCorruption() {
  console.warn('Task data corrupted, initializing fresh data');
  localStorage.removeItem('taskData');
  initializeTaskData();
}
```

### 9.2 Performance Considerations
- Limit maximum tasks to 100
- Use virtual scrolling for > 10 tasks
- Debounce time updates to avoid excessive localStorage writes
- Cache DOM elements to minimize queries

## 10. Testing Strategy

### 10.1 Unit Tests
- Task creation, selection, completion, deletion
- Time accumulation accuracy
- Data persistence and recovery
- Settings integration

### 10.2 Integration Tests
- Timer + task interaction workflows
- Window sizing with different task counts
- Settings changes affecting task bar
- Drag functionality with expanded task bar

### 10.3 User Experience Tests
- Task bar expand/collapse smoothness
- Timer accuracy with task switching
- Data persistence across app restarts
- Performance with many tasks

## 11. Implementation Phases

### Phase 1: Core Task Infrastructure (Week 1)
- [ ] Task and TaskManager classes
- [ ] Basic UI structure and styling
- [ ] Data persistence layer
- [ ] Settings integration

### Phase 2: UI Integration (Week 2)
- [ ] Task bar expand/collapse functionality
- [ ] Task item rendering and interactions
- [ ] Timer integration for time tracking
- [ ] Window size adaptation

### Phase 3: Polish and Testing (Week 3)
- [ ] Animations and transitions
- [ ] Error handling and edge cases
- [ ] Performance optimization
- [ ] Comprehensive testing

### Phase 4: Advanced Features (Future)
- [ ] Task editing (double-click to rename)
- [ ] Task reordering (drag & drop)
- [ ] Task categories/tags
- [ ] Time tracking reports