const { app, BrowserWindow, shell } = require('electron')
const path = require('path')
const http = require('http')
const fs = require('fs')

let server = null

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
}

function startLocalServer(callback) {
  const distDir = path.join(__dirname, '../dist')

  server = http.createServer((req, res) => {
    let reqPath = decodeURI(req.url.split('?')[0])
    if (reqPath === '/') reqPath = '/index.html'

    let filePath = path.join(distDir, reqPath)

    fs.stat(filePath, (err, stats) => {
      // SPA Fallback: if file doesn't exist, serve index.html
      if (err || !stats.isFile()) {
        filePath = path.join(distDir, 'index.html')
      }

      const ext = path.extname(filePath).toLowerCase()
      const contentType = MIME_TYPES[ext] || 'application/octet-stream'

      fs.readFile(filePath, (readErr, content) => {
        if (readErr) {
          res.writeHead(500)
          res.end('Error loading ' + reqPath)
          return
        }
        res.writeHead(200, { 'Content-Type': contentType })
        res.end(content)
      })
    })
  })

  // Listen on a random available port on localhost
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port
    callback(port)
  })
}

function createWindow(port) {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 650,
    title: 'FuelPulse – Smart Fuel & Mileage Tracker',
    backgroundColor: '#384959',
    icon: path.join(__dirname, '../public/icons/icon-512x512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    autoHideMenuBar: true,
  })

  mainWindow.loadURL(`http://127.0.0.1:${port}`)

  // Open external links in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      if (!url.includes('127.0.0.1')) {
        shell.openExternal(url)
        return { action: 'deny' }
      }
    }
    return { action: 'allow' }
  })
}

app.whenReady().then(() => {
  startLocalServer((port) => {
    createWindow(port)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      startLocalServer((port) => createWindow(port))
    }
  })
})

app.on('window-all-closed', () => {
  if (server) {
    server.close()
  }
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
