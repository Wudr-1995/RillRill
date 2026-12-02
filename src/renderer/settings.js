const { ipcRenderer } = require('electron');
const { SurfaceAppearance, applySurfaceColor, normalizeSurface } = require('./materials/renderer');

// Longest countdown the timer accepts (24 hours)
const MAX_TIMER_SECONDS = 86400;
const MIN_WINDOW_SIZE = 80;
const MAX_WINDOW_SIZE = 400;

/**
 * Bind a numeric input so that typing is never interrupted:
 * - the field is left untouched while typing, so it can be cleared and retyped
 * - out-of-range values are clamped when they are committed
 * - an emptied or invalid field falls back to the currently effective value
 */
function bindNumberInput(input, { min, max, fallback, onChange }) {
    const clamp = value => Math.min(max, Math.max(min, value));

    input.addEventListener('input', () => {
        const raw = input.value.trim();
        if (raw === '') return; // allow the field to be cleared while typing
        const parsed = parseInt(raw, 10);
        if (Number.isNaN(parsed)) return; // ignore half-typed values
        onChange(clamp(parsed));
    });

    const commit = () => {
        const raw = input.value.trim();
        const parsed = parseInt(raw, 10);
        const value = Number.isNaN(parsed) ? fallback() : clamp(parsed);
        input.value = String(value);
        onChange(value);
    };

    input.addEventListener('blur', commit);

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            commit();
        }
    });
}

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
            surface: null,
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
        this.materialPanel = document.getElementById('material-options');
        this.materialPreview = document.getElementById('material-preview');
        this.materialInputs = Array.from(this.materialPanel.querySelectorAll('input[type="radio"]'));
        this.surfaceIntensity = document.getElementById('surface-intensity');
        this.surfaceIntensityValue = document.getElementById('surface-intensity-value');
        this.surfacePosition = document.getElementById('surface-position');
        this.surfacePositionValue = document.getElementById('surface-position-value');
        this.surfaceAppearance = new SurfaceAppearance(this.materialPreview, document.getElementById('material-preview-texture'));
        this.closeBtn = document.getElementById('close-btn');
        this.exitBtn = document.getElementById('exit-btn');
        
        this.setupEventListeners();
        this.loadSettings();
        this.updateUI();
        this.fitWindowToActivePanel();
    }
    
    fitWindowToActivePanel() {
        const header = document.querySelector('.settings-header');
        const body = document.querySelector('.settings-body');
        const footer = document.querySelector('.settings-footer');
        const panels = [...body.children];
        const padding = getComputedStyle(body);
        const verticalPadding = parseFloat(padding.paddingTop) + parseFloat(padding.paddingBottom);
        const observer = new ResizeObserver(() => {
            const panel = panels.find(panel => !panel.hidden);
            const height = header.offsetHeight + verticalPadding + panel.offsetHeight + footer.offsetHeight + 2;
            ipcRenderer.send('set-settings-height', height);
        });
        for (const section of [header, ...panels, footer]) {
            observer.observe(section);
        }
    }

    setupEventListeners() {
        ipcRenderer.on('timer-window-resized', (_event, width, height) => {
            this.settings.windowWidth = width;
            this.settings.windowHeight = height;
            this.widthInput.value = width;
            this.heightInput.value = height;
            this.updatePresets();
        });

        const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
        tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => this.selectTab(tabs, tab));
            tab.addEventListener('keydown', (event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

                event.preventDefault();
                const direction = event.key === 'ArrowLeft' ? -1 : 1;
                const nextTab = tabs[(index + direction + tabs.length) % tabs.length];
                this.selectTab(tabs, nextTab);
                nextTab.focus();
            });
        });

        document.querySelectorAll('.preset-btn').forEach(button => {
            button.addEventListener('click', () => {
                if (button.dataset.time) {
                    this.settings.defaultTime = Number(button.dataset.time);
                    this.timerInput.value = this.settings.defaultTime;
                } else if (button.dataset.size) {
                    const [width, height] = button.dataset.size.split(',').map(Number);
                    this.settings.windowWidth = width;
                    this.settings.windowHeight = height;
                    this.widthInput.value = width;
                    this.heightInput.value = height;
                } else {
                    this.settings.fontSize = button.dataset.fontSize === 'auto'
                        ? 'auto'
                        : Number(button.dataset.fontSize);
                    this.updateFontSizeDisplay();
                }
                this.updatePresets();
            });
        });

        document.querySelectorAll('.color-btn').forEach(button => {
            button.addEventListener('click', () => {
                this.settings.backgroundColor = button.dataset.color;
                applySurfaceColor(this.materialPreview, this.settings.backgroundColor);
                this.updatePresets();
            });
        });

        this.materialPanel.addEventListener('input', event => {
            this.updateSurfaceSetting(event.target);
        });

        bindNumberInput(this.timerInput, {
            min: 1,
            max: MAX_TIMER_SECONDS,
            fallback: () => this.settings.defaultTime,
            onChange: (value) => {
                this.settings.defaultTime = value;
                this.updatePresets();
            }
        });

        bindNumberInput(this.widthInput, {
            min: MIN_WINDOW_SIZE,
            max: MAX_WINDOW_SIZE,
            fallback: () => this.settings.windowWidth,
            onChange: (value) => {
                this.settings.windowWidth = value;
                this.updatePresets();
            }
        });

        bindNumberInput(this.heightInput, {
            min: MIN_WINDOW_SIZE,
            max: MAX_WINDOW_SIZE,
            fallback: () => this.settings.windowHeight,
            onChange: (value) => {
                this.settings.windowHeight = value;
                this.updatePresets();
            }
        });

        this.fontSizeSlider.addEventListener('input', () => {
            this.settings.fontSize = Number(this.fontSizeSlider.value);
            this.updateFontSizeDisplay();
            this.updatePresets();
        });

        this.autoFontSizeCheckbox.addEventListener('change', () => {
            this.settings.fontSize = this.autoFontSizeCheckbox.checked
                ? 'auto'
                : Number(this.fontSizeSlider.value);
            this.updateFontSizeDisplay();
            this.updatePresets();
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
        
        document.getElementById('dismiss-settings').addEventListener('click', () => {
            ipcRenderer.send('close-settings');
        });

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.saveAndClose();
            }
        });
    }
    
    selectTab(tabs, selectedTab) {
        tabs.forEach(tab => {
            const selected = tab === selectedTab;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
        });
        document.querySelector('.settings-body').scrollTop = 0;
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
        
        this.updateFontSizeDisplay();

        this.alwaysOnTopCheckbox.checked = this.settings.alwaysOnTop;
        this.opacitySlider.value = this.settings.opacity;
        this.updateOpacityDisplay();

        this.showTaskBarCheckbox.checked = this.settings.showTaskBar;
        this.taskBarExpandedCheckbox.checked = this.settings.taskBarDefaultExpanded;
        this.updateTaskBarExpandedAvailability();
        this.updatePresets();
        applySurfaceColor(this.materialPreview, this.settings.backgroundColor);
        this.updateSurfacePreview(normalizeSurface(this.settings.surface));
    }

    updateSurfaceSetting(input) {
        const surface = normalizeSurface(this.settings.surface);
        if (input.name === 'surface-material') {
            surface.material = input.value;
            if (this.settings.surface === null && surface.material !== 'matte') {
                surface.light = surface.material === 'paper' ? 'warm' : 'cool';
                surface.intensity = 75;
            }
        } else if (input.name === 'surface-light') {
            surface.light = input.value;
            if (this.settings.surface === null && surface.light !== 'ambient') {
                surface.intensity = 75;
            }
        } else if (input === this.surfaceIntensity) {
            surface.intensity = Number(input.value);
        } else if (input === this.surfacePosition && surface.light !== 'ambient') {
            surface.positions[surface.light] = Number(input.value);
        } else {
            return;
        }

        this.settings.surface = normalizeSurface(surface);
        this.updateSurfacePreview(this.settings.surface);
    }

    updateSurfacePreview(surface) {
        for (const input of this.materialInputs) {
            const selected = input.name === 'surface-material' ? surface.material : surface.light;
            input.checked = input.value === selected;
        }
        const directional = surface.light !== 'ambient';
        this.surfaceIntensity.value = surface.intensity;
        this.surfaceIntensityValue.value = `${surface.intensity}%`;
        this.surfacePosition.disabled = !directional;
        this.surfacePosition.value = directional ? surface.positions[surface.light] : 50;
        this.surfacePositionValue.value = directional ? `${this.surfacePosition.value}%` : '—';
        this.surfaceAppearance.apply(surface);
    }

    updatePresets() {
        const values = {
            time: String(this.settings.defaultTime),
            size: `${this.settings.windowWidth},${this.settings.windowHeight}`,
            fontSize: String(this.settings.fontSize),
            color: this.settings.backgroundColor
        };
        document.querySelectorAll('.preset-btn, .color-btn').forEach(button => {
            const [kind, value] = Object.entries(button.dataset)[0];
            button.setAttribute('aria-pressed', String(values[kind] === value));
        });
    }

    updateOpacityDisplay() {
        const percentage = Math.round(this.settings.opacity * 100);
        this.opacityValue.textContent = `${percentage}%`;
    }

    updateFontSizeDisplay() {
        const auto = this.settings.fontSize === 'auto';
        this.autoFontSizeCheckbox.checked = auto;
        this.fontSizeSlider.disabled = auto;
        document.getElementById('font-size-controls').hidden = auto;
        if (!auto) {
            this.fontSizeSlider.value = this.settings.fontSize;
            this.fontSizeValue.textContent = `${this.settings.fontSize}px`;
        }
    }

    updateTaskBarExpandedAvailability() {
        this.taskBarExpandedCheckbox.disabled = !this.settings.showTaskBar;
    }

    saveAndClose() {
        localStorage.setItem('timerSettings', JSON.stringify(this.settings));

        ipcRenderer.send('update-timer-settings', this.settings);
        ipcRenderer.send('close-settings');
    }
    
    handleExitApplication() {
        const confirmed = confirm('确定要退出 RillRill 吗？');
        if (confirmed) {
            ipcRenderer.send('quit-application');
        }
    }
}

const settingsManager = new SettingsManager();