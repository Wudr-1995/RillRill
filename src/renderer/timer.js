const { ipcRenderer } = require('electron');

class CountdownTimer {
    constructor() {
        this.timeRemaining = 300; // 5 minutes default
        this.initialTime = 300;
        this.isRunning = false;
        this.isFinished = false;
        this.intervalId = null;
        this.finishTimeoutId = null;
        this.finishTime = null;
        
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
        this.isRunning = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        this.updateState();
    }
    
    reset() {
        this.pause();
        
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