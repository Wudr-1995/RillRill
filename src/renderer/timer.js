const { ipcRenderer } = require('electron');
const { SurfaceAppearance, applySurfaceColor } = require('./materials/renderer');
const { readData, writeData, normalizeTasks, normalizeSettings } = require('./storage');

const CHECKPOINT_MS = 15000;

function nowMs() {
    return Math.round(performance.now());
}

class Task {
    constructor(name) {
        this.id = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        this.name = name;
        this.totalTime = 0;
        this.remainderMs = 0;
        this.completed = false;
        this.createdAt = new Date().toISOString();
    }
    
    static formatTime(totalTime) {
        const hours = Math.floor(totalTime / 3600);
        const minutes = Math.floor((totalTime % 3600) / 60);
        const seconds = totalTime % 60;
        
        if (hours > 0) {
            return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
}

// Task Manager class
class TaskManager {
    constructor(settings, surfaceAppearance) {
        this.surfaceAppearance = surfaceAppearance;
        this.settings = settings;
        this.trackingStartedAt = null;
        this.drawerClosing = null;
        this.resizeFrame = null;
        this.resizeSave = null;
        const data = readData('taskData', normalizeTasks);
        const { tasks } = data;
        this.currentTaskId = data.currentTaskId;
        this.isVisible = data.isVisible;
        this.isExpanded = data.isExpanded;
        this.customHeight = data.customHeight;
        this.tasks = new Map(tasks.map(task => [task.id, task]));
        this.rows = new Map();
        this.initializeUI();
    }

    // A snapshot includes the live segment without committing it in memory.
    // Manual reset can still discard that segment after a checkpoint.
    saveData() {
        const current = this.getCurrentTask();
        const elapsed = this.getElapsedTaskTime();
        const tasks = Array.from(this.tasks.values(), task =>
            task === current && elapsed ? { ...task, ...this.accumulated(task, elapsed) } : task
        );
        return writeData('taskData', {
            version: '2.0',
            tasks,
            currentTaskId: this.currentTaskId,
            isVisible: this.isVisible,
            isExpanded: this.isExpanded,
            customHeight: this.customHeight,
            lastUpdated: new Date().toISOString()
        });
    }

    createTask(name) {
        if (!name?.trim()) return null;
        const task = new Task(name.trim());
        this.tasks.set(task.id, task);
        this.appendTask(task);
        this.selectTask(task.id);
        return task;
    }

    selectTask(taskId) {
        const task = this.tasks.get(taskId);
        if (!task || task.completed) return false;
        if (this.currentTaskId === taskId) return true;

        this.settleCurrentTaskTime();
        this.rows.get(this.currentTaskId)?.classList.remove('selected');
        this.currentTaskId = taskId;
        this.rows.get(taskId).classList.add('selected');
        this.saveData();
        return true;
    }

    toggleTaskCompletion(taskId) {
        const task = this.tasks.get(taskId);
        if (!task) return false;
        const row = this.rows.get(taskId);
        if (this.currentTaskId === taskId) {
            this.settleCurrentTaskTime();
            this.currentTaskId = null;
            row.classList.remove('selected');
        }
        task.completed = !task.completed;
        row.classList.toggle('completed', task.completed);
        row.querySelector('.task-checkbox').checked = task.completed;
        this.saveData();
        return true;
    }

    deleteTask(taskId) {
        if (!this.tasks.delete(taskId)) return false;
        if (this.currentTaskId === taskId) this.currentTaskId = null;
        this.rows.get(taskId).remove();
        this.rows.delete(taskId);
        this.saveData();
        return true;
    }

    startTrackingTime(now, deadline) {
        this.trackingStartedAt = now;
        this.deadline = deadline;
    }

    stopTrackingTime(saveElapsed = true, now = nowMs()) {
        if (this.trackingStartedAt === null) return;
        if (saveElapsed) this.settleCurrentTaskTime(now);
        this.trackingStartedAt = null;
        this.updateCurrentTaskTime();
        if (this.currentTaskId) this.saveData();
    }

    getElapsedTaskTime(now = nowMs()) {
        if (this.trackingStartedAt === null) return 0;
        return Math.max(0, Math.min(now, this.deadline) - this.trackingStartedAt);
    }

    accumulated(task, elapsed) {
        const ms = task.remainderMs + elapsed;
        return { totalTime: task.totalTime + Math.floor(ms / 1000), remainderMs: ms % 1000 };
    }

    settleCurrentTaskTime(now = nowMs()) {
        if (this.trackingStartedAt === null) return;
        const task = this.getCurrentTask();
        const elapsed = this.getElapsedTaskTime(now);
        this.trackingStartedAt = now;
        if (task && elapsed) {
            Object.assign(task, this.accumulated(task, elapsed));
            this.rows.get(task.id).querySelector('.task-time').textContent = Task.formatTime(task.totalTime);
        }
    }

    getFormattedTaskTime(task) {
        const elapsed = task.id === this.currentTaskId ? this.getElapsedTaskTime() : 0;
        return Task.formatTime(this.accumulated(task, elapsed).totalTime);
    }

    updateCurrentTaskTime() {
        const task = this.getCurrentTask();
        if (task) {
            this.rows.get(task.id).querySelector('.task-time').textContent = this.getFormattedTaskTime(task);
        }
    }

    getCurrentTask() {
        return this.tasks.get(this.currentTaskId) ?? null;
    }

    // UI methods
    initializeUI() {
        this.taskToggle = document.getElementById('task-toggle');
        this.taskBar = document.getElementById('task-bar');
        this.taskList = document.getElementById('task-list');
        this.addTaskBtn = document.querySelector('.add-task-btn');
        this.addTaskInputContainer = document.querySelector('.add-task-input-container');
        this.addTaskInput = document.querySelector('.add-task-input');
        this.confirmAddBtn = document.querySelector('.confirm-add-task');
        this.cancelAddBtn = document.querySelector('.cancel-add-task');
        this.resizeHandle = document.querySelector('.task-bar-resize-handle');
        this.setupEventListeners();
        this.updateTaskBarHeight();
        this.updateVisibility();
        for (const task of this.tasks.values()) this.appendTask(task);
    }
    
    setupEventListeners() {
        ipcRenderer.on('timer-window-resized', (_event, width, baseHeight) => {
            this.saveResizedWindowSize(width, baseHeight);
        });
        ipcRenderer.on('timer-resize-ended', () => this.flushWindowSize());

        // Toggle button click
        if (this.taskToggle) {
            this.taskToggle.addEventListener('click', () => {
                this.toggleExpanded();
            });
        }
        
        // Add task button
        if (this.addTaskBtn) {
            this.addTaskBtn.addEventListener('click', () => {
                this.showAddTaskInput();
            });
        }
        
        // Confirm add task
        if (this.confirmAddBtn) {
            this.confirmAddBtn.addEventListener('click', () => {
                this.confirmAddTask();
            });
        }
        
        // Cancel add task
        if (this.cancelAddBtn) {
            this.cancelAddBtn.addEventListener('click', () => {
                this.hideAddTaskInput();
            });
        }
        
        // Add task input
        if (this.addTaskInput) {
            this.addTaskInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    this.confirmAddTask();
                } else if (e.key === 'Escape') {
                    this.hideAddTaskInput();
                }
            });
        }
        
        // Resize handle drag functionality
        if (this.resizeHandle) {
            this.setupResizeHandle();
        }
    }
    
    setupResizeHandle() {
        let isResizing = false;
        let startY = 0;
        let startHeight = 0;
        
        this.resizeHandle.addEventListener('mousedown', (e) => {
            isResizing = true;
            startY = e.screenY;
            startHeight = this.customHeight;
            e.preventDefault();
            
            const handleMouseMove = (e) => {
                if (!isResizing) return;
                
                const deltaY = e.screenY - startY;
                const newHeight = Math.max(90, Math.min(300, startHeight + deltaY));
                
                if (newHeight === this.customHeight) return;
                this.customHeight = newHeight;
                if (this.resizeFrame === null) {
                    this.resizeFrame = requestAnimationFrame(() => {
                        this.resizeFrame = null;
                        this.updateTaskBarHeight();
                        this.updateWindowSize();
                    });
                }
            };
            
            const handleMouseUp = () => {
                isResizing = false;
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
                if (this.resizeFrame !== null) {
                    cancelAnimationFrame(this.resizeFrame);
                    this.resizeFrame = null;
                    this.updateTaskBarHeight();
                    this.updateWindowSize();
                }
                this.saveData();
            };
            
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
    }
    
    updateTaskBarHeight() {
        this.taskBar.style.height = `${this.customHeight}px`;
    }

    toggleExpanded() {
        this.isExpanded = !this.isExpanded;
        this.saveData();
        this.updateExpansion(true);
    }

    updateVisibility() {
        this.taskToggle.classList.toggle('hidden', !this.isVisible);
        this.taskBar.classList.toggle('hidden', !this.isVisible);
        this.updateExpansion();
    }

    updateExpansion(animate = false) {
        const expanded = this.isExpanded && this.isVisible;
        const wasExpanded = this.taskBar.classList.contains('expanded');
        this.drawerClosing = null;
        if (!expanded && this.taskBar.contains(document.activeElement) && this.isVisible) {
            this.taskToggle.focus();
        }
        this.taskToggle.setAttribute('aria-expanded', String(expanded));
        this.taskToggle.setAttribute('aria-label', expanded ? '收起任务抽屉' : '展开任务抽屉');
        this.taskBar.inert = !expanded;
        this.taskBar.classList.toggle('expanded', expanded);
        this.surfaceAppearance.setDrawerVisible(expanded);

        if (animate && wasExpanded && !expanded) {
            const transitions = this.taskBar.getAnimations();
            if (transitions.length > 0) {
                // Keep the native window tall until the drawer has slid away.
                const closing = Promise.allSettled(transitions.map(transition => transition.finished));
                this.drawerClosing = closing;
                closing.then(() => {
                    if (this.drawerClosing === closing) {
                        this.drawerClosing = null;
                        this.updateWindowSize();
                    }
                });
                return;
            }
        }

        this.updateWindowSize();
    }

    setVisibility(visible) {
        if (this.isVisible === visible) return;

        this.isVisible = visible;
        this.saveData();
        this.updateVisibility();
    }

    updateWindowSize() {
        const { windowWidth = 120, windowHeight = 120 } = this.settings;
        const visible = this.isVisible && (this.isExpanded || this.drawerClosing);
        document.documentElement.style.setProperty('--base-height', `${windowHeight}px`);
        ipcRenderer.send('set-window-size', windowWidth, windowHeight, visible ? this.customHeight : 0);
    }

    saveResizedWindowSize(width, baseHeight) {
        document.documentElement.style.setProperty('--base-height', `${baseHeight}px`);
        this.settings.windowWidth = width;
        this.settings.windowHeight = baseHeight;
        clearTimeout(this.resizeSave);
        this.resizeSave = setTimeout(() => this.flushWindowSize(), 200);
    }

    flushWindowSize() {
        if (this.resizeSave === null) return;
        clearTimeout(this.resizeSave);
        this.resizeSave = null;
        writeData('timerSettings', this.settings);
    }

    showAddTaskInput() {
        if (this.addTaskBtn && this.addTaskInputContainer && this.addTaskInput) {
            this.addTaskBtn.hidden = true;
            this.addTaskInputContainer.hidden = false;
            this.addTaskInput.value = '';
            this.addTaskInput.focus();
        }
    }
    
    hideAddTaskInput() {
        if (this.addTaskBtn && this.addTaskInputContainer) {
            this.addTaskInputContainer.hidden = true;
            this.addTaskBtn.hidden = false;
        }
    }
    
    confirmAddTask() {
        this.createTask(this.addTaskInput.value);
        this.hideAddTaskInput();
    }

    appendTask(task) {
        const row = this.createTaskElement(task);
        this.rows.set(task.id, row);
        this.taskList.appendChild(row);
    }

    createTaskElement(task) {
        const taskElement = document.createElement('div');
        taskElement.className = 'task-item';
        taskElement.dataset.taskId = task.id;
        
        if (task.completed) {
            taskElement.classList.add('completed');
        }
        
        if (this.currentTaskId === task.id) {
            taskElement.classList.add('selected');
        }
        
        taskElement.innerHTML = `
            <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''}>
            <span class="task-name surface-text"></span>
            <span class="task-time surface-text">${this.getFormattedTaskTime(task)}</span>
        `;
        
        const taskName = taskElement.querySelector('.task-name');
        taskName.textContent = task.name;
        taskName.title = task.name;

        // Add event listeners
        const checkbox = taskElement.querySelector('.task-checkbox');
        checkbox.setAttribute('aria-label', `完成任务 ${task.name}`);
        checkbox.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleTaskCompletion(task.id);
        });
        
        taskElement.addEventListener('click', (e) => {
            if (!task.completed) {
                this.selectTask(task.id);
            }
        });
        
        taskElement.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.confirmDeleteTask(task.id);
        });
        
        return taskElement;
    }
    
    async confirmDeleteTask(taskId) {
        const task = this.tasks.get(taskId);
        if (!task) return;
        
        try {
            // Use native Electron dialog
            const confirmed = await ipcRenderer.invoke('show-delete-confirmation', 
                task.name, 
                this.getFormattedTaskTime(task)
            );
            
            if (confirmed) {
                this.deleteTask(taskId);
            }
        } catch (error) {
            console.error('Failed to show delete confirmation:', error);
            // Fallback to simple confirmation
            const confirmed = confirm(`确定要删除任务 "${task.name}" 吗？\n累计时间 ${this.getFormattedTaskTime(task)} 将会丢失。`);
            if (confirmed) {
                this.deleteTask(taskId);
            }
        }
    }
}

class CountdownTimer {
    constructor() {
        this.remainingMs = 300000;
        this.initialTime = 300;
        this.isRunning = false;
        this.isFinished = false;
        this.tickId = null;
        this.finishTimeoutId = null;
        
        // Drag state
        this.isDragging = false;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.dragStartWindowX = 0;
        this.dragStartWindowY = 0;
        this.dragThreshold = 5;
        this.dragStartTime = 0;
        
        this.timerDisplay = document.getElementById('timer-display');
        this.timerContainer = document.getElementById('timer-container');
        this.surfaceAppearance = new SurfaceAppearance(
            document.getElementById('app-container'),
            document.getElementById('timer-texture'),
            document.getElementById('task-texture')
        );
        const settings = readData('timerSettings', normalizeSettings);
        this.taskManager = new TaskManager(settings, this.surfaceAppearance);

        this.setupEventListeners();
        this.updateDisplay();
        this.applySettings(settings, true);
        this.updateState();
    }
    
    setupEventListeners() {
        let clickTimeout;
        let clickCount = 0;
        
        // Mouse down - start potential drag or click
        this.timerContainer.addEventListener('mousedown', (e) => {
            if (e.button === 0) { // Left mouse button only
                e.preventDefault();
                e.stopPropagation();
                
                // Store screen coordinates and current window position
                this.dragStartX = e.screenX;
                this.dragStartY = e.screenY;
                this.dragStartTime = Date.now();
                this.isDragging = false;
                
                // Get initial window position
                ipcRenderer.invoke('get-window-position').then(([x, y]) => {
                    this.dragStartWindowX = x;
                    this.dragStartWindowY = y;
                });
                
                const handleMouseMove = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    const deltaX = Math.abs(e.screenX - this.dragStartX);
                    const deltaY = Math.abs(e.screenY - this.dragStartY);
                    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
                    
                    if (!this.isDragging && distance > this.dragThreshold) {
                        this.isDragging = true;
                        this.timerContainer.classList.add('dragging');
                        clickCount = 0; // Cancel any pending clicks
                        clearTimeout(clickTimeout);
                    }
                    
                    if (this.isDragging) {
                        // Calculate new window position based on screen coordinates
                        const newX = this.dragStartWindowX + (e.screenX - this.dragStartX);
                        const newY = this.dragStartWindowY + (e.screenY - this.dragStartY);
                        
                        // Send absolute position to main process
                        ipcRenderer.send('move-window', newX, newY);
                    }
                };
                
                const handleMouseUp = (e) => {
                    document.removeEventListener('mousemove', handleMouseMove);
                    document.removeEventListener('mouseup', handleMouseUp);
                    
                    this.timerContainer.classList.remove('dragging');
                    
                    // If it wasn't a drag, handle as click
                    if (!this.isDragging && Date.now() - this.dragStartTime < 500) {
                        clickCount++;
                        
                        if (clickCount === 1) {
                            clickTimeout = setTimeout(() => {
                                this.handleSingleClick();
                                clickCount = 0;
                            }, 300);
                        } else if (clickCount === 2) {
                            clearTimeout(clickTimeout);
                            this.handleDoubleClick();
                            clickCount = 0;
                        }
                    }
                    
                    this.isDragging = false;
                };
                
                document.addEventListener('mousemove', handleMouseMove);
                document.addEventListener('mouseup', handleMouseUp);
            }
        });
        
        this.timerContainer.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.handleRightClick();
        });
        
        // Electron waits for synchronous beforeunload handlers during app.quit().
        window.addEventListener('beforeunload', () => {
            if (this.isRunning) this.pause();
            this.taskManager.flushWindowSize();
        });

        ipcRenderer.on('timer-settings-updated', (event, settings) => {
            this.applySettings(settings);
        });
    }
    
    handleSingleClick() {
        // Ignore single clicks when timer is finished
        if (this.isFinished) {
            return;
        }
        
        if (this.isRunning) {
            this.pause();
        } else {
            this.start();
        }
    }
    
    handleDoubleClick() {
        this.reset();
    }
    
    handleRightClick() {
        this.taskManager.flushWindowSize();
        ipcRenderer.send('open-settings');
    }
    
    get timeRemaining() {
        return Math.ceil(this.remainingMs / 1000);
    }

    start() {
        if (this.isRunning || this.isFinished) return;
        const now = nowMs();
        this.deadline = now + this.remainingMs;
        this.nextCheckpoint = now + CHECKPOINT_MS;
        this.isRunning = true;
        this.taskManager.startTrackingTime(now, this.deadline);
        this.updateState();
        this.tick();
    }

    tick() {
        const now = nowMs();
        this.remainingMs = Math.max(0, this.deadline - now);
        if (!this.remainingMs) {
            this.finish();
            return;
        }
        this.updateDisplay();
        this.taskManager.updateCurrentTaskTime();
        if (now >= this.nextCheckpoint) {
            if (this.taskManager.currentTaskId) this.taskManager.saveData();
            this.nextCheckpoint = now + CHECKPOINT_MS;
        }

        // Schedule the next visible second boundary, including fractional resumes.
        const boundary = this.deadline - (this.timeRemaining - 1) * 1000;
        this.tickId = setTimeout(() => this.tick(), Math.max(1, boundary - nowMs()));
    }

    stop(saveElapsed, now) {
        clearTimeout(this.tickId);
        this.tickId = null;
        this.isRunning = false;
        this.taskManager.stopTrackingTime(saveElapsed, now);
    }

    pause() {
        if (!this.isRunning) return;
        const now = nowMs();
        this.remainingMs = Math.max(0, this.deadline - now);
        if (!this.remainingMs) {
            this.finish();
            return;
        }
        this.stop(true, now);
        this.updateDisplay();
        this.updateState();
    }

    reset() {
        // Discard only the live segment, unless the deadline already passed.
        const now = nowMs();
        if (this.isRunning) this.stop(now >= this.deadline, now);
        clearTimeout(this.finishTimeoutId);
        this.finishTimeoutId = null;
        this.isFinished = false;
        this.remainingMs = this.initialTime * 1000;
        this.updateDisplay();
        this.updateState();
    }

    finish() {
        this.stop(true, this.deadline);
        this.remainingMs = 0;
        this.isFinished = true;
        this.finishTimeoutId = setTimeout(() => {
            this.finishTimeoutId = null;
            this.updateState();
        }, 2500);
        this.updateDisplay();
        this.updateState();
    }

    setTime(seconds) {
        if (this.isRunning) this.pause();
        this.initialTime = seconds;
        this.reset();
    }

    updateDisplay() {
        const displayTime = Math.max(0, this.timeRemaining);
        const digits = displayTime.toString();
        this.timerDisplay.textContent = digits;
        this.timerDisplay.style.setProperty('--digit-columns', digits.length * 0.63 + 0.3);
    }
    
    updateState() {
        this.timerContainer.className = '';
        
        if (this.isFinished) {
            this.timerContainer.classList.add(this.finishTimeoutId ? 'finished-blinking' : 'finished-static');
        } else if (this.isRunning) {
            this.timerContainer.classList.add('running');
        } else if (this.remainingMs < this.initialTime * 1000) {
            this.timerContainer.classList.add('paused');
        } else {
            this.timerContainer.classList.add('ready');
        }
    }
    
    applySettings(settings, isInitialLoad = false) {
        this.taskManager.settings = settings;
        if (settings.defaultTime !== undefined && settings.defaultTime !== this.initialTime) {
            this.setTime(settings.defaultTime);
        }
        
        if (settings.fontSize !== undefined) {
            this.applyFontSize(settings.fontSize);
        }
        
        if (settings.backgroundColor !== undefined) {
            applySurfaceColor(document.documentElement, settings.backgroundColor);
        }

        this.surfaceAppearance.apply(settings.surface);
        
        if (settings.alwaysOnTop !== undefined) {
            ipcRenderer.send('set-always-on-top', settings.alwaysOnTop);
        }
        
        if (settings.opacity !== undefined) {
            ipcRenderer.send('set-opacity', settings.opacity);
        }
        
        // Handle task bar visibility
        if (settings.showTaskBar !== undefined) {
            this.taskManager.setVisibility(settings.showTaskBar);
        }
        
        // Handle task bar default expanded state.
        // This preference decides the drawer state when the app starts. Applying
        // it on a live settings update would collapse the drawer the user is
        // currently working with.
        if (isInitialLoad && settings.taskBarDefaultExpanded !== undefined && settings.showTaskBar) {
            if (settings.taskBarDefaultExpanded !== this.taskManager.isExpanded) {
                this.taskManager.isExpanded = settings.taskBarDefaultExpanded;
                this.taskManager.saveData();
                this.taskManager.updateExpansion();
            }
        }
        
        if (!isInitialLoad && settings.windowWidth !== undefined && settings.windowHeight !== undefined) {
            this.taskManager.updateWindowSize();
        }
    }
    
    applyFontSize(fontSize) {
        const root = document.documentElement;
        if (fontSize === 'auto') {
            root.style.removeProperty('--font-size');
        } else {
            root.style.setProperty('--font-size', `${fontSize}px`);
        }
    }

}

const timer = new CountdownTimer();
