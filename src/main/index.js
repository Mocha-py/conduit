const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const Store = require('electron-store')

Store.initRenderer({ encryptionKey: "conduit-v1" })

let win

const getIconPath = () => {
    if (process.platform === "win32")
        return path.join(__dirname, 'build/icons/win/icon.ico')
    if (process.platform === "darwin")
        return path.join(__dirname, 'build/icons/mac/icon.icns')
    return path.join(__dirname, 'build/icons/png/256x256.png')
}

const createWindow = () => {
    win = new BrowserWindow({
        width: 1000,
        height: 600,
        frame: false,
        icon: getIconPath(),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            sandbox: false,
            nativeWindowOpen: true,
            preload: path.join(__dirname, 'preload.js'),
        },
    })

    win.loadFile('./src/renderer/index.html')
}

app.on("focus", () => {
  app.moveTop()
})

ipcMain.on('minimize', () => win.minimize())
ipcMain.on('maximize', () => {
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
})
ipcMain.on('close', () => win.close())

ipcMain.handle('dialog:alert', async (_, message) => {
    await dialog.showMessageBox(win, {
        type: 'info',
        message,
        buttons: ['OK'],
    })
})

ipcMain.handle('dialog:confirm', async (_, message) => {
    const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message,
        buttons: ['Cancel', 'OK'],
        defaultId: 1,
        cancelId: 0,
    })
    return response === 1
})

app.whenReady().then(() => {
    createWindow()

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
})