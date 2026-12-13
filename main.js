const { app, BrowserWindow, ipcMain, Menu, dialog } = require('electron');
const path = require('path');

const APP_NAME = 'RillRill';
const iconPath = path.join(__dirname, 'src', 'assets', 'icon-512.png');
// Keep the existing profile for saved tasks and settings when the display name changes.
const userDataPath = app.getPath('userData');
app.setName(APP_NAME);
app.setPath('userData', userDataPath);

const MIN_TIMER_SIZE = 80;
const MAX_TIMER_SIZE = 400;

let mainWindow;
let settingsWindow;
let setTimerWindowSize;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 120,
    height: 120,
    minWidth: MIN_TIMER_SIZE,
    minHeight: MIN_TIMER_SIZE,
    maxWidth: MAX_TIMER_SIZE,
    maxHeight: MAX_TIMER_SIZE,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    movable: true,
    skipTaskbar: true,
    icon: iconPath,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    }
  });

  setTimerWindowSize = configureTimerWindowResize(mainWindow);
  mainWindow.loadFile('src/renderer/index.html');
  
  mainWindow.setIgnoreMouseEvents(false);
  
  mainWindow.on('closed', () => {
    mainWindow = null;
    setTimerWindowSize = null;
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

function configureTimerWindowResize(window) {
  let drawerHeight = 0;
  let applyingLayout = false;
  let [lastWidth, lastHeight] = window.getSize();

  window.on('resize', () => {
    if (applyingLayout) return;

    const [width, height] = window.getSize();
    if (width === lastWidth && height === lastHeight) return;

    lastWidth = width;
    lastHeight = height;
    const baseHeight = height - drawerHeight;
    window.webContents.send('timer-window-resized', width, baseHeight);
    if (settingsWindow) {
      settingsWindow.webContents.send('timer-window-resized', width, baseHeight);
    }
  });

  window.on('resized', () => {
    window.webContents.send('timer-resize-ended');
  });

  return (width, baseHeight, nextDrawerHeight) => {
    // Drawer toggles, the drawer grip and settings set an explicit layout.
    // Only native window resizes outside that path update the saved base size.
    applyingLayout = true;
    try {
      if (nextDrawerHeight !== drawerHeight) {
        drawerHeight = nextDrawerHeight;
        window.setMinimumSize(MIN_TIMER_SIZE, MIN_TIMER_SIZE + drawerHeight);
        window.setMaximumSize(MAX_TIMER_SIZE, MAX_TIMER_SIZE + drawerHeight);
      }
      window.setSize(width, baseHeight + drawerHeight);
      [lastWidth, lastHeight] = window.getSize();
    } finally {
      applyingLayout = false;
    }
  };
}

function createSettingsWindow() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 350,
    height: 265,
    frame: false,
    transparent: true,
    title: `${APP_NAME} 设置`,
    icon: iconPath,
    resizable: false,
    alwaysOnTop: true,
    parent: mainWindow,
    modal: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  settingsWindow.loadFile('src/renderer/settings.html');
  
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  settingsWindow.setMenu(null);
}

app.whenReady().then(() => {
  // Also hide the Dock icon when running the source with Electron.
  if (app.dock) app.dock.hide();
  createMainWindow();
  
  Menu.setApplicationMenu(null);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.on('open-settings', () => {
  createSettingsWindow();
});

ipcMain.on('close-settings', () => {
  if (settingsWindow) {
    settingsWindow.close();
  }
});

ipcMain.on('set-settings-height', (event, height) => {
  if (settingsWindow && event.sender === settingsWindow.webContents && Number.isFinite(height)) {
    const [width] = settingsWindow.getContentSize();
    settingsWindow.setContentSize(width, Math.max(220, Math.min(520, Math.ceil(height))));
  }
});

ipcMain.on('set-always-on-top', (event, alwaysOnTop) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(alwaysOnTop);
  }
});

ipcMain.on('set-opacity', (event, opacity) => {
  if (mainWindow) {
    mainWindow.setOpacity(opacity);
  }
});

ipcMain.on('update-timer-settings', (event, settings) => {
  if (mainWindow) {
    mainWindow.webContents.send('timer-settings-updated', settings);
  }
});

ipcMain.on('set-window-size', (event, width, baseHeight, drawerHeight) => {
  if (mainWindow && event.sender === mainWindow.webContents) {
    setTimerWindowSize(width, baseHeight, drawerHeight);
  }
});

ipcMain.on('move-window', (event, x, y) => {
  if (mainWindow) {
    mainWindow.setPosition(x, y);
  }
});

ipcMain.on('move-window-relative', (event, deltaX, deltaY) => {
  if (mainWindow) {
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(x + deltaX, y + deltaY);
  }
});

ipcMain.handle('get-window-position', () => {
  if (mainWindow) {
    return mainWindow.getPosition();
  }
  return [0, 0];
});

ipcMain.handle('get-window-size', () => {
  if (mainWindow) {
    return mainWindow.getSize();
  }
  return [120, 120];
});

ipcMain.on('quit-application', () => {
  app.quit();
});

// Handle delete confirmation dialog
ipcMain.handle('show-delete-confirmation', async (event, taskName, taskTime) => {
  const result = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: ['删除', '取消'],
    defaultId: 1, // 默认选中"取消"
    cancelId: 1,
    title: '确认删除',
    message: `确定要删除任务 "${taskName}" 吗？`,
    detail: `累计时间 ${taskTime} 将会丢失。`,
    noLink: true
  });
  
  return result.response === 0; // 返回true表示用户选择了"删除"
});
