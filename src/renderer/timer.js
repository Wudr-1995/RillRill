const { ipcRenderer } = require('electron');
const { SurfaceAppearance, applySurfaceColor } = require('./materials/renderer');

// Task class for individual tasks
class Task {
    constructor(name) {
        this.id = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        this.name = name;
        this.totalTime = 0; // Total seconds accumulated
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
    constructor() {
        this.tasks = [];
        this.currentTaskId = null;
        this.trackingStartedAt = null;
        this.drawerClosing = null;
        this.isVisible = true;
        this.isExpanded = false;
        this.customHeight = 90; // Default height
        this.loadData();
        this.initializeUI();
    }
    
    // Data persistence methods
    saveData() {
        try {
            const taskData = {
                version: '2.0',
                tasks: this.tasks,
                currentTaskId: this.currentTaskId,
                isVisible: this.isVisible,
                isExpanded: this.isExpanded,
                customHeight: this.customHeight,
                lastUpdated: new Date().toISOString()
            };
            localStorage.setItem('taskData', JSON.stringify(taskData));
        } catch (error) {
            console.error('Failed to save task data:', error);
        }
    }
    
    loadData() {
        try {
            const savedData = localStorage.getItem('taskData');
            if (savedData) {
                const taskData = JSON.parse(savedData);
                if (this.validateTaskData(taskData)) {
                    this.tasks = taskData.tasks || [];
                    this.currentTaskId = taskData.currentTaskId || null;
                    this.isVisible = taskData.isVisible !== undefined ? taskData.isVisible : true;
                    this.isExpanded = taskData.isExpanded !== undefined ? taskData.isExpanded : false;
                    this.customHeight = taskData.customHeight || 90;
                } else {
                    this.recoverFromCorruption();
                }
            } else {
                this.initializeDefaultData();
            }
        } catch (error) {
            console.error('Failed to load task data:', error);
            this.recoverFromCorruption();
        }
    }
    
    validateTaskData(data) {
        if (!data || typeof data !== 'object') return false;
        if (!Array.isArray(data.tasks)) return false;
        
        for (let task of data.tasks) {
            if (!task.id || !task.name || typeof task.totalTime !== 'number') {
                return false;
            }
        }
        return true;
    }
    
    recoverFromCorruption() {
        console.warn('Task data corrupted, initializing fresh data');
        localStorage.removeItem('taskData');
        this.initializeDefaultData();
    }
    
    initializeDefaultData() {
        this.tasks = [];
        this.currentTaskId = null;
        this.isVisible = true;
        this.isExpanded = false;
        this.customHeight = 90;
        this.saveData();
    }
    
    // Task CRUD operations
    createTask(name) {
        if (!name || name.trim().length === 0) return null;
        
        const task = new Task(name.trim());
        this.tasks.push(task);
        this.saveData();
        this.renderTasks();
        return task;
    }
    
    selectTask(taskId) {
        if (this.tasks.find(task => task.id === taskId && !task.completed)) {
            if (this.currentTaskId !== taskId && this.trackingStartedAt !== null) {
                const now = performance.now();
                this.settleCurrentTaskTime(now);
                this.trackingStartedAt = now;
            }
            this.currentTaskId = taskId;
            this.saveData();
            this.renderTasks();
            return true;
        }
        return false;
    }
    
    toggleTaskCompletion(taskId) {
        const task = this.tasks.find(task => task.id === taskId);
        if (task) {
            if (!task.completed && this.currentTaskId === taskId) {
                this.settleCurrentTaskTime();
                this.currentTaskId = null;
            }
            task.completed = !task.completed;
            this.saveData();
            this.renderTasks();
            return true;
        }
        return false;
    }
    
    deleteTask(taskId) {
        const taskIndex = this.tasks.findIndex(task => task.id === taskId);
        if (taskIndex !== -1) {
            // If deleting the current task, unselect it
            if (this.currentTaskId === taskId) {
                this.currentTaskId = null;
            }
            this.tasks.splice(taskIndex, 1);
            this.saveData();
            this.renderTasks();
            return true;
        }
        return false;
    }
    
    startTrackingTime() {
        this.trackingStartedAt = performance.now();
    }

    stopTrackingTime(saveElapsed = true) {
        if (saveElapsed && this.settleCurrentTaskTime()) {
            this.saveData();
        }
        this.trackingStartedAt = null;
        this.updateCurrentTaskTime();
    }

    getElapsedTaskTime(now = performance.now()) {
        return this.trackingStartedAt === null ? 0 : Math.floor((now - this.trackingStartedAt) / 1000);
    }

    settleCurrentTaskTime(now) {
        const task = this.getCurrentTask();
        const elapsed = this.getElapsedTaskTime(now);
        if (!task || task.completed || elapsed === 0) return false;

        task.totalTime += elapsed;
        return true;
    }

    getFormattedTaskTime(task) {
        const elapsed = task.id === this.currentTaskId && !task.completed ? this.getElapsedTaskTime() : 0;
        return Task.formatTime(task.totalTime + elapsed);
    }

    updateCurrentTaskTime() {
        const task = this.getCurrentTask();
        const time = this.taskList?.querySelector('.task-item.selected .task-time');
        if (task && time) {
            time.textContent = this.getFormattedTaskTime(task);
        }
    }
    
    getCurrentTask() {
        return this.tasks.find(task => task.id === this.currentTaskId) || null;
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
        this.renderTasks();
    }
    
    setupEventListeners() {
        ipcRenderer.on('timer-window-resized', (_event, width, baseHeight) => {
            this.saveResizedWindowSize(width, baseHeight);
        });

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
        
        // Context menu functionality removed
        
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
                
                this.customHeight = newHeight;
                this.updateTaskBarHeight();
                this.updateWindowSize();
            };
            
            const handleMouseUp = () => {
                isResizing = false;
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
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
        try {
            const settings = JSON.parse(localStorage.getItem('timerSettings')) || {};
            const baseWidth = settings.windowWidth || 120;
            const baseHeight = settings.windowHeight || 120;
            const drawerVisible = this.isVisible && (this.isExpanded || this.drawerClosing);
            const drawerHeight = drawerVisible ? this.customHeight : 0;

            document.documentElement.style.setProperty('--base-height', `${baseHeight}px`);
            ipcRenderer.send('set-window-size', baseWidth, baseHeight, drawerHeight);
        } catch (error) {
            console.error('Failed to update window size:', error);
        }
    }

    saveResizedWindowSize(width, baseHeight) {
        document.documentElement.style.setProperty('--base-height', `${baseHeight}px`);
        try {
            const settings = JSON.parse(localStorage.getItem('timerSettings')) || {};
            settings.windowWidth = width;
            settings.windowHeight = baseHeight;
            localStorage.setItem('timerSettings', JSON.stringify(settings));
        } catch (error) {
            console.error('Failed to save resized window dimensions:', error);
        }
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
        if (this.addTaskInput) {
            const taskName = this.addTaskInput.value.trim();
            if (taskName) {
                const newTask = this.createTask(taskName);
                if (newTask) {
                    // Auto-select the new task
                    this.selectTask(newTask.id);
                }
            }
            this.hideAddTaskInput();
        }
    }
    
    renderTasks() {
        if (!this.taskList) return;
        
        this.taskList.innerHTML = '';
        
        // Always show task list, even if empty
        this.tasks.forEach(task => {
            const taskElement = this.createTaskElement(task);
            this.taskList.appendChild(taskElement);
        });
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
            <span class="task-name surface-text ${task.completed ? 'completed' : ''}"></span>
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
    
    // Context menu methods removed - right-click now directly triggers delete confirmation
    
    async confirmDeleteTask(taskId) {
        const task = this.tasks.find(t => t.id === taskId);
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
        this.timeRemaining = 300; // 5 minutes default
        this.initialTime = 300;
        this.isRunning = false;
        this.isFinished = false;
        this.intervalId = null;
        this.finishTimeoutId = null;
        this.finishTime = null;
        
        // Task integration
        this.taskManager = new TaskManager();
        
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

        this.setupEventListeners();
        this.updateDisplay();
        this.loadSettings();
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
        ipcRenderer.send('open-settings');
    }
    
    start() {
        if (this.timeRemaining <= 0) {
            this.reset();
        }
        
        this.isRunning = true;
        this.taskManager.startTrackingTime();
        
        this.intervalId = setInterval(() => {
            this.timeRemaining--;
            this.updateDisplay();
            this.taskManager.updateCurrentTaskTime();
            
            if (this.timeRemaining <= 0) {
                this.finish();
            }
        }, 1000);
        
        this.updateState();
    }
    
    pause() {
        this.taskManager.stopTrackingTime();
        
        this.isRunning = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        this.updateState();
    }
    
    reset() {
        // Discard the current unconfirmed interval on a manual reset.
        this.taskManager.stopTrackingTime(false);
        this.isRunning = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        
        // Clear finished state and any pending timeout
        this.isFinished = false;
        this.finishTime = null;
        if (this.finishTimeoutId) {
            clearTimeout(this.finishTimeoutId);
            this.finishTimeoutId = null;
        }
        
        this.timeRemaining = this.initialTime;
        this.updateDisplay();
        this.updateState();
    }
    
    finish() {
        // pause() settles the elapsed time into the current task, so the
        // duration must not be added a second time here.
        this.pause();
        this.timeRemaining = 0;
        this.isFinished = true;
        this.finishTime = Date.now();
        this.updateDisplay();
        this.updateState(); // This will set to 'finished-blinking'
        
        // After 2.5 seconds of blinking, switch to static red state
        this.finishTimeoutId = setTimeout(() => {
            this.updateState(); // This will set to 'finished-static'
        }, 2500);
    }
    
    setTime(seconds) {
        this.initialTime = seconds;
        if (this.isRunning) {
            this.pause();
        }
        this.timeRemaining = seconds;
        this.updateDisplay();
        this.updateState();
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
            // Check if we should still be blinking (within 2.5 seconds of finish)
            const timeSinceFinish = Date.now() - (this.finishTime || Date.now());
            if (timeSinceFinish < 2500 && this.finishTime) {
                this.timerContainer.classList.add('finished-blinking');
            } else {
                this.timerContainer.classList.add('finished-static');
            }
        } else if (this.isRunning) {
            this.timerContainer.classList.add('running');
        } else if (this.timeRemaining < this.initialTime) {
            this.timerContainer.classList.add('paused');
        } else {
            this.timerContainer.classList.add('ready');
        }
    }
    
    loadSettings() {
        const savedSettings = localStorage.getItem('timerSettings');
        if (savedSettings) {
            const settings = JSON.parse(savedSettings);
            this.applySettings(settings, true);
        }
    }
    
    applySettings(settings, isInitialLoad = false) {
        localStorage.setItem('timerSettings', JSON.stringify(settings));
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
        
        if (settings.windowWidth !== undefined && settings.windowHeight !== undefined) {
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