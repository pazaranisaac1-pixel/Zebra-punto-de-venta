const { app, BrowserWindow, ipcMain } = require('electron');
const http = require('http');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const SERVER_URL = `http://127.0.0.1:${PORT}`;

let mainWindow = null;

function getLocalLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

function checkServerReady() {
  return new Promise((resolve) => {
    const req = http.get(`${SERVER_URL}/api/auth/users`, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const ready = await checkServerReady();
    if (ready) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function startEmbeddedServer() {
  const alreadyUp = await checkServerReady();
  if (alreadyUp) return;

  const appRoot = app.getAppPath();
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(PORT);
  process.env.POS_APP_DIR = appRoot;
  process.env.POS_DIST_DIR = path.join(appRoot, 'dist');
  process.env.POS_DATA_DIR = path.join(app.getPath('userData'), 'pos-data');

  const bundledServer = path.join(appRoot, 'dist-server', 'server.cjs');
  require(bundledServer);

  await waitForServer();
}

function createWindow() {
  const lanIp = getLocalLanIp();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: `ZebraPOS · Sempire Ecatepec (Red Zebra TC22: http://${lanIp}:${PORT})`,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.maximize();
  mainWindow.loadURL(SERVER_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('pos:silent-print', async (_event, options = {}) => {
  if (!mainWindow) return { ok: false };
  return new Promise((resolve) => {
    mainWindow.webContents.print(
      {
        silent: true,
        printBackground: true,
        deviceName: options.deviceName || '',
      },
      (success, failureReason) => {
        resolve({ ok: success, error: failureReason || null });
      }
    );
  });
});

app.whenReady().then(async () => {
  await startEmbeddedServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
