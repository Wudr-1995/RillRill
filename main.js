const { app, BrowserWindow, ipcMain, Menu, dialog } = require('electron');
const path = require('path');

let mainWindow;
let settingsWindow;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 120,
    height: 120,
    minWidth: 80,
    minHeight: 80,
    maxWidth: 400,
    maxHeight: 400,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    movable: true,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    }
  });

  mainWindow.loadFile('src/renderer/index.html');
  
  mainWindow.setIgnoreMouseEvents(false);
  
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

function createSettingsWindow() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 320,
    height: 400,
    frame: true,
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

ipcMain.on('set-window-size', (event, width, height) => {
  if (mainWindow) {
    mainWindow.setSize(width, height);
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