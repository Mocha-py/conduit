const ssh2 = require('ssh2')
const Store = require('electron-store')
const { ipcRenderer } = require('electron')
const fs = require('fs')
const osPath = require('path')
const os = require('os')
const keytar = require('keytar')

const KEYTAR_SERVICE = 'conduit'

window.localfs = {
    homedir: () => os.homedir(),
    readdir: (path, cb) => fs.readdir(path, { withFileTypes: true }, cb),
    dirname: (path) => osPath.dirname(path),
    join: (...args) => osPath.join(...args),
    mkdir: (path, cb) => fs.mkdir(path, { recursive: true }, cb),
    unlink: (path, cb) => fs.unlink(path, cb),
    rmdir: (path, cb) => fs.rm(path, { recursive: true, force: true }, cb),
    exists: (path, cb) => fs.access(path, fs.constants.F_OK, (err) => cb(!err)),
}

window.windowControls = {
    minimize: () => ipcRenderer.send('minimize'),
    maximize: () => ipcRenderer.send('maximize'),
    close: () => ipcRenderer.send('close')
}

window.dialog = {
    alert: (message) => ipcRenderer.invoke('dialog:alert', message),
    confirm: (message) => ipcRenderer.invoke('dialog:confirm', message),
}

const store = new Store()

window.keytar = {
    getPassword: (account) => keytar.getPassword(KEYTAR_SERVICE, account),
    setPassword: (account, password) => keytar.setPassword(KEYTAR_SERVICE, account, password),
    deletePassword: (account) => keytar.deletePassword(KEYTAR_SERVICE, account),
}

window.Client = ssh2.Client
window.db = {
    get: (key, defaultVal) => store.get(key, defaultVal),
    set: (key, val) => store.set(key, val)
}