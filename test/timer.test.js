const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function source(name) {
    return fs.readFileSync(path.join(__dirname, '../src/renderer', name), 'utf8');
}

// Exercise the renderer with deterministic time, including late callbacks.
function fixture(data = {}) {
    let now = 0;
    let writes = 0;
    const callbacks = new Map();
    const listeners = {};
    const element = () => ({
        style: { setProperty() {} },
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        dataset: {},
        addEventListener() {},
        setAttribute() {},
        remove() {},
        contains() { return false; },
        querySelector: element,
        appendChild() {}
    });
    const storage = {};
    const context = vm.createContext({
        console,
        module: storage,
        performance: { now: () => now },
        setTimeout(fn, delay) {
            callbacks.set(fn, now + delay);
            return fn;
        },
        clearTimeout: fn => callbacks.delete(fn),
        document: {
            documentElement: element(),
            getElementById: element,
            querySelector: element,
            createElement: element
        },
        window: { addEventListener(name, fn) { listeners[name] = fn; } },
        localStorage: {
            getItem: key => data[key] ?? null,
            setItem(key, value) {
                if (key === 'taskData') writes++;
                data[key] = value;
            }
        },
        require(name) {
            if (name === './storage') return storage.exports;
            if (name === 'electron') return { ipcRenderer: { on() {}, send() {} } };
            if (name === './materials/renderer') {
                return { SurfaceAppearance: class { apply() {} setDrawerVisible() {} } };
            }
            throw new Error(name);
        }
    });
    vm.runInContext(`(function(module) { ${source('storage.js')} })(module)`, context);
    const timer = vm.runInContext(source('timer.js') + '\ntimer', context);

    return {
        timer,
        manager: timer.taskManager,
        exit: listeners.beforeunload,
        advance(ms) {
            now += ms;
            for (const [fn, due] of [...callbacks]) {
                if (due <= now && callbacks.delete(fn)) fn();
            }
        },
        writes: () => writes,
        saved: () => JSON.parse(data.taskData).tasks.map(task => task.totalTime * 1000 + task.remainderMs)
    };
}

test('a late tick catches up and cannot overcharge a task', () => {
    const { timer, manager, advance, saved } = fixture();
    manager.createTask('A');
    timer.setTime(5);
    timer.start();
    advance(3200);
    assert.equal(timer.timeRemaining, 2);
    advance(4000);
    assert.equal(timer.isFinished, true);
    assert.deepEqual(saved(), [5000]);
    timer.applySettings({ defaultTime: 60 });
    timer.handleSingleClick();
    advance(3000);
    assert.equal(timer.isRunning, true);
    assert.equal(timer.timeRemaining, 57);
});

test('pause preserves fractional seconds across resumes and reloads', () => {
    const data = {};
    const { timer, manager, advance, saved } = fixture(data);
    manager.createTask('A');
    timer.setTime(4);
    for (let i = 0; i < 5; i++) {
        timer.start();
        advance(750);
        timer.pause();
        advance(500);
    }
    assert.equal(timer.remainingMs, 250);
    assert.deepEqual(saved(), [3750]);
    assert.equal(fixture(data).manager.getCurrentTask().remainderMs, 750);
    timer.start();
    advance(250);
    assert.deepEqual(saved(), [4000]);
});

test('switching tasks every half second preserves the entire countdown', () => {
    const { timer, manager, advance, saved } = fixture();
    const a = manager.createTask('A');
    const b = manager.createTask('B');
    timer.setTime(10);
    timer.start();
    for (let i = 0; i < 20; i++) {
        advance(500);
        manager.selectTask(i % 2 ? b.id : a.id);
    }
    assert.deepEqual(saved(), [5000, 5000]);
});

test('checkpoints are reversible on reset and do not double count at exit', () => {
    const { timer, manager, advance, saved, exit } = fixture();
    manager.createTask('A');
    timer.start();
    advance(16000);
    assert.deepEqual(saved(), [16000]);
    timer.reset();
    assert.deepEqual(saved(), [0]);
    timer.start();
    advance(15100);
    manager.createTask('B');
    advance(15400);
    advance(800);
    exit();
    assert.deepEqual(saved(), [15100, 16200]);
});

test('completion and deletion leave gaps unassigned and preserve other rows', () => {
    const { timer, manager, advance, saved, writes } = fixture();
    const a = manager.createTask('A');
    const row = manager.rows.get(a.id);
    manager.selectTask(a.id);
    assert.equal(writes(), 1);
    timer.start();
    advance(300);
    manager.toggleTaskCompletion(a.id);
    advance(500);
    const b = manager.createTask('B');
    advance(400);
    manager.deleteTask(b.id);
    advance(500);
    manager.toggleTaskCompletion(a.id);
    manager.selectTask(a.id);
    advance(700);
    timer.pause();
    assert.deepEqual(saved(), [1000]);
    assert.equal(manager.rows.get(a.id), row);
    assert.equal(manager.rows.size, 1);
});

test('recover valid legacy tasks and back up damaged data before repair', () => {
    const a = { id: 'a', name: 'A', totalTime: 30 };
    const taskData = JSON.stringify({
        tasks: [a, null, { ...a, id: 'b', totalTime: -1 }, a],
        currentTaskId: 'b', customHeight: 5000
    });
    const data = { taskData, timerSettings: '{' };
    const { manager, timer, saved } = fixture(data);
    assert.equal(manager.currentTaskId, null);
    assert.equal(manager.customHeight, 300);
    assert.equal(timer.timeRemaining, 300);
    assert.deepEqual(saved(), [30000]);
    assert.equal(data['taskData.backup'], taskData);
    assert.equal(data['timerSettings.backup'], '{');
    const broken = { taskData: '{' };
    assert.equal(fixture(broken).manager.tasks.size, 0);
    assert.equal(broken['taskData.backup'], '{');
});

test('invalid settings are ignored and resize writes are coalesced', () => {
    const data = { timerSettings: JSON.stringify({ defaultTime: -5, opacity: 0.7, windowWidth: '123' }) };
    const { manager, timer, advance, exit } = fixture(data);
    assert.equal(timer.timeRemaining, 300);
    manager.saveResizedWindowSize(150, 130);
    manager.saveResizedWindowSize(160, 140);
    advance(100);
    assert.deepEqual(JSON.parse(data.timerSettings), { opacity: 0.7 });
    advance(100);
    assert.deepEqual(JSON.parse(data.timerSettings), { opacity: 0.7, windowWidth: 160, windowHeight: 140 });
    manager.saveResizedWindowSize(200, 180);
    exit();
    assert.equal(JSON.parse(data.timerSettings).windowHeight, 180);
});
