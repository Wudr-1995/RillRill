const { ipcRenderer } = require('electron');

// Task class for individual tasks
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

// Task Manager class
class TaskManager {
    constructor() {
        this.tasks = [];
        this.currentTaskId = null;
        this.isVisible = true;
        this.isExpanded = false;
        this.customHeight = 120; // Default height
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
                    this.customHeight = taskData.customHeight || 120;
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
        this.customHeight = 120;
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
        if (this.tasks.find(task => task.id === taskId)) {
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
            task.completed = !task.completed;
            // If completing the current task, unselect it
            if (task.completed && this.currentTaskId === taskId) {
                this.currentTaskId = null;
            }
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
    
    addTimeToCurrentTask(seconds) {
        if (this.currentTaskId) {
            const task = this.tasks.find(task => task.id === this.currentTaskId);
            if (task && !task.completed) {
                task.addTime(seconds);
                this.saveData();
                this.renderTasks();
                return true;
            }
        }
        return false;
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
        this.updateVisibility();
        this.renderTasks();
        // Initial window size update with a small delay to ensure UI is ready
        setTimeout(() => {
            this.updateWindowSize();
        }, 100);
    }
    
    setupEventListeners() {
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
        
        // Global click to hide context menu
        document.addEventListener('click', () => {
            this.hideContextMenu();
        });
        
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
            startY = e.clientY;
            startHeight = this.customHeight;
            e.preventDefault();
            
            const handleMouseMove = (e) => {
                if (!isResizing) return;
                
                const deltaY = e.clientY - startY;
                const newHeight = Math.max(120, Math.min(300, startHeight + deltaY));
                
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
        if (this.taskBar && this.isExpanded) {
            this.taskBar.style.minHeight = `${this.customHeight}px`;
            this.taskBar.style.maxHeight = `${this.customHeight}px`;
        }
    }
    
    toggleExpanded() {
        this.isExpanded = !this.isExpanded;
        this.saveData();
        this.updateExpansion();
        this.updateWindowSize();
    }
    
    updateVisibility() {
        if (this.taskToggle && this.taskBar) {
            if (this.isVisible) {
                this.taskToggle.style.display = 'flex';
                this.taskBar.style.display = 'block';
                this.updateExpansion();
            } else {
                this.taskToggle.style.display = 'none';
                this.taskBar.style.display = 'none';
            }
        }
    }
    
    updateExpansion() {
        if (this.taskToggle && this.taskBar) {
            if (this.isExpanded) {
                this.taskToggle.classList.add('expanded');
                this.taskBar.classList.remove('collapsed');
                this.taskBar.classList.add('expanded');
                this.updateTaskBarHeight();
            } else {
                this.taskToggle.classList.remove('expanded');
                this.taskBar.classList.remove('expanded');
                this.taskBar.classList.add('collapsed');
                // Clear custom height when collapsed
                this.taskBar.style.minHeight = '';
                this.taskBar.style.maxHeight = '';
            }
        }
    }
    
    setVisibility(visible) {
        this.isVisible = visible;
        this.saveData();
        this.updateVisibility();
        this.updateWindowSize();
    }
    
    updateWindowSize() {
        // Calculate required height based on task bar state
        const baseHeight = 120; // Timer container height
        let additionalHeight = 0;
        
        if (this.isVisible) {
            additionalHeight += 30; // Toggle button height
            
            if (this.isExpanded) {
                additionalHeight += this.customHeight; // Use custom height
            }
        }
        
        const totalHeight = baseHeight + additionalHeight;
        
        // Get current window width or use default
        const currentWidth = 120; // Default width, could be retrieved from settings
        
        // Send resize request to main process
        if (typeof ipcRenderer !== 'undefined') {
            ipcRenderer.send('set-window-size', currentWidth, totalHeight);
        }
    }
    
    showAddTaskInput() {
        if (this.addTaskBtn && this.addTaskInputContainer && this.addTaskInput) {
            this.addTaskBtn.style.display = 'none';
            this.addTaskInputContainer.style.display = 'flex';
            this.addTaskInput.value = '';
            this.addTaskInput.focus();
        }
    }
    
    hideAddTaskInput() {
        if (this.addTaskBtn && this.addTaskInputContainer) {
            this.addTaskInputContainer.style.display = 'none';
            this.addTaskBtn.style.display = 'flex';
            // Force visibility to ensure button appears
            this.addTaskBtn.style.visibility = 'visible';
            this.addTaskBtn.style.opacity = '1';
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
            <span class="task-name ${task.completed ? 'completed' : ''}">${task.name}</span>
            <span class="task-time">${task.getFormattedTime()}</span>
            ${this.currentTaskId === task.id ? '<span class="current-indicator">●</span>' : ''}
        `;
        
        // Add event listeners
        const checkbox = taskElement.querySelector('.task-checkbox');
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
            this.showContextMenu(e, task.id);
        });
        
        return taskElement;
    }
    
    showContextMenu(event, taskId) {
        this.hideContextMenu();
        
        const contextMenu = document.createElement('div');
        contextMenu.className = 'task-context-menu';
        contextMenu.style.left = `${event.clientX}px`;
        contextMenu.style.top = `${event.clientY}px`;
        
        const deleteItem = document.createElement('div');
        deleteItem.className = 'context-menu-item';
        deleteItem.textContent = '删除任务';
        deleteItem.addEventListener('click', (e) => {
            e.stopPropagation();
            this.confirmDeleteTask(taskId);
        });
        
        contextMenu.appendChild(deleteItem);
        document.body.appendChild(contextMenu);
        
        this.currentContextMenu = contextMenu;
    }
    
    hideContextMenu() {
        if (this.currentContextMenu) {
            this.currentContextMenu.remove();
            this.currentContextMenu = null;
        }
    }
    
    confirmDeleteTask(taskId) {
        this.hideContextMenu();
        
        const task = this.tasks.find(t => t.id === taskId);
        if (!task) return;
        
        const dialog = document.createElement('div');
        dialog.className = 'confirmation-dialog';
        dialog.innerHTML = `
            <h3>确认删除</h3>
            <p>确定要删除任务 "${task.name}" 吗？<br>累计时间 ${task.getFormattedTime()} 将会丢失。</p>
            <div class="confirmation-buttons">
                <button class="confirm-btn">删除</button>
                <button class="cancel-btn">取消</button>
            </div>
        `;
        
        const confirmBtn = dialog.querySelector('.confirm-btn');
        const cancelBtn = dialog.querySelector('.cancel-btn');
        
        confirmBtn.addEventListener('click', () => {
            this.deleteTask(taskId);
            dialog.remove();
        });
        
        cancelBtn.addEventListener('click', () => {
            dialog.remove();
        });
        
        document.body.appendChild(dialog);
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
        this.timerStartTime = null;
        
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
        this.timerStartTime = Date.now();
        
        this.intervalId = setInterval(() => {
            this.timeRemaining--;
            this.updateDisplay();
            
            if (this.timeRemaining <= 0) {
                this.finish();
            }
        }, 1000);
        
        this.updateState();
    }
    
    pause() {
        // Add elapsed time to current task before pausing
        if (this.isRunning && this.timerStartTime && this.taskManager.currentTaskId) {
            const elapsedSeconds = Math.floor((Date.now() - this.timerStartTime) / 1000);
            this.taskManager.addTimeToCurrentTask(elapsedSeconds);
            this.timerStartTime = null;
        }
        
        this.isRunning = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        this.updateState();
    }
    
    reset() {
        // Don't add time when manually resetting
        this.timerStartTime = null;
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
        // Add remaining time to current task when finishing
        if (this.taskManager.currentTaskId && this.timerStartTime) {
            const totalElapsed = this.initialTime;
            this.taskManager.addTimeToCurrentTask(totalElapsed);
        }
        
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
        this.timerDisplay.textContent = displayTime.toString();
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
            this.applySettings(settings);
        }
    }
    
    applySettings(settings) {
        if (settings.defaultTime !== undefined) {
            this.setTime(settings.defaultTime);
        }
        
        if (settings.windowWidth !== undefined && settings.windowHeight !== undefined) {
            ipcRenderer.send('set-window-size', settings.windowWidth, settings.windowHeight);
        }
        
        if (settings.fontSize !== undefined) {
            this.applyFontSize(settings.fontSize);
        }
        
        if (settings.backgroundColor !== undefined) {
            this.applyBackgroundColor(settings.backgroundColor);
        }
        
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
        
        // Handle task bar default expanded state
        if (settings.taskBarDefaultExpanded !== undefined && settings.showTaskBar) {
            if (settings.taskBarDefaultExpanded !== this.taskManager.isExpanded) {
                this.taskManager.toggleExpanded();
            }
        }
        
        localStorage.setItem('timerSettings', JSON.stringify(settings));
    }
    
    applyFontSize(fontSize) {
        const root = document.documentElement;
        if (fontSize === 'auto') {
            root.style.setProperty('--font-size', 'clamp(16px, 8vw, 48px)');
        } else {
            root.style.setProperty('--font-size', `${fontSize}px`);
        }
    }
    
    applyBackgroundColor(backgroundColor) {
        const root = document.documentElement;
        root.style.setProperty('--bg-color', backgroundColor);
    }
}

const timer = new CountdownTimer();