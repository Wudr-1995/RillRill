const MIN_WINDOW_SIZE = 80;
const MAX_WINDOW_SIZE = 400;
const MAX_TIMER_SECONDS = 86400;

function writeData(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch (error) {
        console.error('Failed to save ' + key, error);
        return false;
    }
}

function readData(key, normalize) {
    let raw;
    try {
        raw = localStorage.getItem(key);
    } catch (error) {
        console.error('Failed to read ' + key, error);
        return normalize({});
    }
    if (raw === null) return normalize({});

    let damaged = false;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        damaged = true;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        damaged = true;
        data = {};
    }

    const result = normalize(data, () => { damaged = true; });
    if (damaged) {
        try {
            localStorage.setItem(key + '.backup', raw);
            writeData(key, result);
        } catch (error) {
            console.error('Failed to back up ' + key, error);
        }
    }
    return result;
}

function normalizeSettings(data, invalid = () => {}) {
    const result = {};
    const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
    const rules = {
        defaultTime: value => inRange(value, 1, MAX_TIMER_SECONDS),
        windowWidth: value => inRange(value, MIN_WINDOW_SIZE, MAX_WINDOW_SIZE),
        windowHeight: value => inRange(value, MIN_WINDOW_SIZE, MAX_WINDOW_SIZE),
        opacity: value => Number.isFinite(value) && value >= 0.3 && value <= 1,
        fontSize: value => value === 'auto' || inRange(value, 12, 72),
        backgroundColor: value => typeof value === 'string' && CSS.supports('color', value),
        alwaysOnTop: value => typeof value === 'boolean',
        showTaskBar: value => typeof value === 'boolean',
        taskBarDefaultExpanded: value => typeof value === 'boolean',
        surface: value => value === null || (typeof value === 'object' && !Array.isArray(value))
    };
    for (const [key, valid] of Object.entries(rules)) {
        if (!Object.hasOwn(data, key)) continue;
        if (valid(data[key])) result[key] = data[key];
        else invalid();
    }
    return result;
}

function normalizeTasks(data, invalid = () => {}) {
    const ids = new Set();
    const tasks = [];
    if (!Array.isArray(data.tasks)) invalid();
    for (const task of Array.isArray(data.tasks) ? data.tasks : []) {
        if (typeof task?.id !== 'string' || !task.id || ids.has(task.id) ||
            typeof task.name !== 'string' || !task.name.trim() ||
            !Number.isFinite(task.totalTime) || task.totalTime < 0 ||
            !Number.isSafeInteger(Math.round(task.totalTime * 1000))) {
            invalid();
            continue;
        }
        ids.add(task.id);
        if (task.remainderMs !== undefined &&
            (!Number.isInteger(task.remainderMs) || task.remainderMs < 0 || task.remainderMs >= 1000)) {
            invalid();
            delete task.remainderMs;
        }
        const ms = Math.round(task.totalTime * 1000) + (task.remainderMs ?? 0);
        tasks.push({
            ...task,
            completed: task.completed === true,
            totalTime: Math.floor(ms / 1000),
            remainderMs: ms % 1000
        });
    }
    const selected = tasks.find(task => task.id === data.currentTaskId && !task.completed);
    const height = data.customHeight;
    if (height !== undefined && (!Number.isInteger(height) || height < 90 || height > 300)) invalid();
    return {
        version: '2.0',
        tasks,
        currentTaskId: selected?.id ?? null,
        isVisible: data.isVisible !== false,
        isExpanded: data.isExpanded === true,
        customHeight: Number.isInteger(height) ? Math.min(300, Math.max(90, height)) : 90
    };
}

module.exports = {
    readData, writeData, normalizeSettings, normalizeTasks,
    MIN_WINDOW_SIZE, MAX_WINDOW_SIZE, MAX_TIMER_SECONDS
};
