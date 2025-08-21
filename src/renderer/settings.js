const { ipcRenderer } = require('electron');

class SettingsManager {
    constructor() {
        this.settings = {
            defaultTime: 300,
            alwaysOnTop: true,
            opacity: 0.9,
            windowWidth: 120,
            windowHeight: 120,
            fontSize: 'auto',
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            showTaskBar: true,
            taskBarDefaultExpanded: false
        };
        
        this.timerInput = document.getElementById('timer-input');
        this.widthInput = document.getElementById('width-input');
        this.heightInput = document.getElementById('height-input');
        this.fontSizeSlider = document.getElementById('font-size-slider');
        this.fontSizeValue = document.getElementById('font-size-value');
        this.autoFontSizeCheckbox = document.getElementById('auto-font-size');
        this.alwaysOnTopCheckbox = document.getElementById('always-on-top');
        this.opacitySlider = document.getElementById('opacity-slider');
        this.opacityValue = document.getElementById('opacity-value');
        this.showTaskBarCheckbox = document.getElementById('show-task-bar');
        this.taskBarExpandedCheckbox = document.getElementById('task-bar-expanded');
        this.closeBtn = document.getElementById('close-btn');
        this.exitBtn = document.getElementById('exit-btn');
        
        this.setupEventListeners();
        this.loadSettings();
        this.updateUI();
    }
    
    setupEventListeners() {
        const presetButtons = document.querySelectorAll('.preset-btn');
        presetButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.time) {
                    const time = parseInt(btn.dataset.time);
                    this.timerInput.value = time;
                    this.settings.defaultTime = time;
                } else if (btn.dataset.size) {
                    const [width, height] = btn.dataset.size.split(',').map(s => parseInt(s));
                    this.widthInput.value = width;
                    this.heightInput.value = height;
                    this.settings.windowWidth = width;
                    this.settings.windowHeight = height;
                } else if (btn.dataset.fontSize) {
                    const fontSize = btn.dataset.fontSize;
                    if (fontSize === 'auto') {
                        this.autoFontSizeCheckbox.checked = true;
                        this.fontSizeSlider.disabled = true;
                        this.settings.fontSize = 'auto';
                        this.updateFontSizeDisplay();
                    } else {
                        this.autoFontSizeCheckbox.checked = false;
                        this.fontSizeSlider.disabled = false;
                        this.fontSizeSlider.value = fontSize;
                        this.settings.fontSize = parseInt(fontSize);
                        this.updateFontSizeDisplay();
                    }
                }
            });
        });
        
        const colorButtons = document.querySelectorAll('.color-btn');
        colorButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                // Remove active class from all buttons
                colorButtons.forEach(b => b.classList.remove('active'));
                // Add active class to clicked button
                btn.classList.add('active');
                // Update settings
                this.settings.backgroundColor = btn.dataset.color;
            });
        });
        
        this.timerInput.addEventListener('input', () => {
            const time = parseInt(this.timerInput.value) || 300;
            this.settings.defaultTime = Math.max(1, Math.min(3600, time));
            this.timerInput.value = this.settings.defaultTime;
        });
        
        this.widthInput.addEventListener('input', () => {
            const width = parseInt(this.widthInput.value) || 120;
            this.settings.windowWidth = Math.max(80, Math.min(400, width));
            this.widthInput.value = this.settings.windowWidth;
        });
        
        this.heightInput.addEventListener('input', () => {
            const height = parseInt(this.heightInput.value) || 120;
            this.settings.windowHeight = Math.max(80, Math.min(400, height));
            this.heightInput.value = this.settings.windowHeight;
        });
        
        this.fontSizeSlider.addEventListener('input', () => {
            const fontSize = parseInt(this.fontSizeSlider.value);
            this.settings.fontSize = fontSize;
            this.updateFontSizeDisplay();
        });
        
        this.autoFontSizeCheckbox.addEventListener('change', () => {
            if (this.autoFontSizeCheckbox.checked) {
                this.fontSizeSlider.disabled = true;
                this.settings.fontSize = 'auto';
            } else {
                this.fontSizeSlider.disabled = false;
                this.settings.fontSize = parseInt(this.fontSizeSlider.value);
            }
            this.updateFontSizeDisplay();
        });
        
        this.alwaysOnTopCheckbox.addEventListener('change', () => {
            this.settings.alwaysOnTop = this.alwaysOnTopCheckbox.checked;
        });
        
        this.opacitySlider.addEventListener('input', () => {
            this.settings.opacity = parseFloat(this.opacitySlider.value);
            this.updateOpacityDisplay();
        });
        
        this.showTaskBarCheckbox.addEventListener('change', () => {
            this.settings.showTaskBar = this.showTaskBarCheckbox.checked;
            // Update the task bar expanded checkbox availability
            this.updateTaskBarExpandedAvailability();
        });
        
        this.taskBarExpandedCheckbox.addEventListener('change', () => {
            this.settings.taskBarDefaultExpanded = this.taskBarExpandedCheckbox.checked;
        });
        
        this.closeBtn.addEventListener('click', () => {
            this.saveAndClose();
        });
        
        this.exitBtn.addEventListener('click', () => {
            this.handleExitApplication();
        });
        
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.saveAndClose();
            }
        });
    }
    
    loadSettings() {
        const savedSettings = localStorage.getItem('timerSettings');
        if (savedSettings) {
            this.settings = { ...this.settings, ...JSON.parse(savedSettings) };
        }
    }
    
    updateUI() {
        this.timerInput.value = this.settings.defaultTime;
        this.widthInput.value = this.settings.windowWidth;
        this.heightInput.value = this.settings.windowHeight;
        
        // Font size settings
        if (this.settings.fontSize === 'auto') {
            this.autoFontSizeCheckbox.checked = true;
            this.fontSizeSlider.disabled = true;
        } else {
            this.autoFontSizeCheckbox.checked = false;
            this.fontSizeSlider.disabled = false;
            this.fontSizeSlider.value = this.settings.fontSize;
        }
        this.updateFontSizeDisplay();
        
        // Background color settings
        const colorButtons = document.querySelectorAll('.color-btn');
        colorButtons.forEach(btn => {
            if (btn.dataset.color === this.settings.backgroundColor) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        
        this.alwaysOnTopCheckbox.checked = this.settings.alwaysOnTop;
        this.opacitySlider.value = this.settings.opacity;
        this.updateOpacityDisplay();
        
        // Task bar settings
        this.showTaskBarCheckbox.checked = this.settings.showTaskBar;
        this.taskBarExpandedCheckbox.checked = this.settings.taskBarDefaultExpanded;
        this.updateTaskBarExpandedAvailability();
    }
    
    updateOpacityDisplay() {
        const percentage = Math.round(this.settings.opacity * 100);
        this.opacityValue.textContent = `${percentage}%`;
    }
    
    updateFontSizeDisplay() {
        if (this.settings.fontSize === 'auto') {
            this.fontSizeValue.textContent = 'Auto';
        } else {
            this.fontSizeValue.textContent = `${this.settings.fontSize}px`;
        }
    }
    
    updateTaskBarExpandedAvailability() {
        // Enable/disable the task bar expanded checkbox based on task bar visibility
        this.taskBarExpandedCheckbox.disabled = !this.settings.showTaskBar;
        
        // Visually indicate the disabled state
        const expandedGroup = this.taskBarExpandedCheckbox.closest('.checkbox-group');
        if (expandedGroup) {
            if (!this.settings.showTaskBar) {
                expandedGroup.style.opacity = '0.5';
                expandedGroup.style.pointerEvents = 'none';
            } else {
                expandedGroup.style.opacity = '1';
                expandedGroup.style.pointerEvents = 'auto';
            }
        }
    }
    
    saveAndClose() {
        localStorage.setItem('timerSettings', JSON.stringify(this.settings));
        
        // Apply window size immediately
        ipcRenderer.send('set-window-size', this.settings.windowWidth, this.settings.windowHeight);
        
        ipcRenderer.send('update-timer-settings', this.settings);
        ipcRenderer.send('close-settings');
    }
    
    handleExitApplication() {
        const confirmed = confirm('Are you sure you want to exit the Countdown Timer application?');
        if (confirmed) {
            ipcRenderer.send('quit-application');
        }
    }
}

const settingsManager = new SettingsManager();