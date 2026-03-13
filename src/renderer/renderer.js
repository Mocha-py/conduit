const fitAddon = new FitAddon.FitAddon();
let tabs = [];
let activeTab = null;

function createTerminalInstance() {
  const container = document.createElement("div");
  container.style.height = "100%";
  document.getElementById("terminal-container").appendChild(container);

  const term = new Terminal({
    fontFamily: "JetBrains Mono, Cascadia Code, Consolas, monospace",
    fontSize: 13,
    lineHeight: 1.4,
    cursorBlink: true,
    theme: {
      background: "#0f0f0f",
      foreground: "#e2e2e2",
      cursor: "#f0c040",
      selectionBackground: "#5b4be066",
      black: "#1e1e1e",
      brightBlack: "#555",
      red: "#e05a5a",
      brightRed: "#e05a5a",
      green: "#4ec9a0",
      brightGreen: "#4ec9a0",
      yellow: "#f0c040",
      brightYellow: "#f0c040",
      blue: "#5b4be0",
      brightBlue: "#6c5ce7",
      magenta: "#c678dd",
      brightMagenta: "#c678dd",
      cyan: "#56b6c2",
      brightCyan: "#56b6c2",
      white: "#e2e2e2",
      brightWhite: "#ffffff",
    },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(container);
  fit.fit();

  return { term, fit, container };
}

function addTab(conn, name) {
  const { term, fit, container } = createTerminalInstance();

  const tab = { name, conn, term, fit, container, stream: null };
  tabs.push(tab);

  const tabEl = document.createElement("div");
  tabEl.className = "tab";
  tabEl.innerHTML = `<span class="tab-name">${name}</span><span class="close-tab">✕</span>`;
  tabEl.querySelector(".tab-name").onclick = () => switchTab(tab, tabEl);
  tabEl.querySelector(".close-tab").onclick = () => closeTab(tab, tabEl);
  document.getElementById("tab-bar").appendChild(tabEl);

  tab.el = tabEl;
  switchTab(tab, tabEl);
  return tab;
}

function switchTab(tab, tabEl) {
  tabs.forEach((t) => {
    t.container.style.display = "none";
    t.el.classList.remove("active");
  });
  tab.container.style.display = tab.isFileBrowser ? "flex" : "block";
  tab.el.classList.add("active");
  activeTab = tab;
  document.getElementById("empty-state").style.display = "none";
  document.getElementById("terminal").style.display = tab.isFileBrowser ? "none" : "";
  if (tab.fit) {
    tab.fit.fit();
    setTimeout(() => tab.term.focus(), 50);
  }
}

function closeTab(tab, tabEl) {
  if (tab.conn) tab.conn.end();
  tab.container.remove();
  tabEl.remove();
  tabs = tabs.filter((t) => t !== tab);
  if (tabs.length > 0) {
    switchTab(tabs[tabs.length - 1], tabs[tabs.length - 1].el);
  } else {
    document.getElementById("empty-state").style.display = "flex";
    document.getElementById("terminal").style.display = "none";
  }
}

function showContextMenu(x, y, items) {
  document.getElementById("context-menu")?.remove();

  const menu = document.createElement("div");
  menu.id = "context-menu";
  menu.style.position = "fixed";
  menu.style.left = x + "px";
  menu.style.top = y + "px";

  items.forEach((item) => {
    const btn = document.createElement("div");
    btn.className = "context-item";
    btn.textContent = item.label;
    btn.onclick = () => {
      item.action();
      menu.remove();
    };
    menu.appendChild(btn);
  });

  document.body.appendChild(menu);
  document.addEventListener("click", () => menu.remove(), { once: true });
}

function downloadFile(sftp, remotePath, localDir, filename) {
  const localPath = window.localfs.join(localDir, filename);
  const doGet = () => sftp.fastGet(remotePath, localPath, (err) => {
    if (err) { window.dialog.alert("Download failed: " + err.message); return; }
    loadLocalDir(localDir);
  });
  window.localfs.exists(localPath, (exists) => {
    if (exists) {
      window.dialog.confirm(`"${filename}" already exists locally. Overwrite?`).then(ok => { if (ok) doGet(); });
    } else {
      doGet();
    }
  });
}

function downloadFolder(sftp, remotePath, localDir) {
  const folderName = remotePath.split("/").pop();
  const localFolderPath = window.localfs.join(localDir, folderName);

  const doDownload = () => {
    window.localfs.mkdir(localFolderPath, (err) => {
      if (err && err.code !== "EEXIST") { window.dialog.alert("Failed to create folder: " + err.message); return; }
      sftp.readdir(remotePath, (err, list) => {
        if (err) { window.dialog.alert("Failed to read remote folder: " + err.message); return; }
        list.forEach((item) => {
          const isDir = item.attrs.mode & 0o40000;
          const remoteItemPath = `${remotePath}/${item.filename}`;
          if (isDir) {
            downloadFolder(sftp, remoteItemPath, localFolderPath);
          } else {
            const localItemPath = window.localfs.join(localFolderPath, item.filename);
            sftp.fastGet(remoteItemPath, localItemPath, (err) => {
              if (err) console.error("Failed to download:", remoteItemPath, err.message);
            });
          }
        });
        loadLocalDir(localDir);
      });
    });
  };

  window.localfs.exists(localFolderPath, (exists) => {
    if (exists) {
      window.dialog.confirm(`"${folderName}" already exists locally. Overwrite its contents?`).then(ok => { if (ok) doDownload(); });
    } else {
      doDownload();
    }
  });
}

function uploadFile(sftp, localPath, remotePath, filename) {
  const dest = remotePath === "/" ? `/${filename}` : `${remotePath}/${filename}`;
  const doUpload = () => sftp.fastPut(localPath, dest, (err) => {
    if (err) { window.dialog.alert("Upload failed: " + err.message); return; }
    loadRemoteDir(sftp, remotePath);
  });
  sftp.stat(dest, (err) => {
    if (!err) {
      window.dialog.confirm(`"${filename}" already exists on the server. Overwrite?`).then(ok => { if (ok) doUpload(); });
    } else {
      doUpload();
    }
  });
}

function deleteRemoteFile(sftp, remotePath, currentPath) {
  window.dialog.confirm(`Delete ${remotePath}?`).then(ok => {
    if (!ok) return;
    sftp.unlink(remotePath, (err) => {
      if (err) { window.dialog.alert("Delete failed: " + err.message); return; }
      loadRemoteDir(sftp, currentPath);
    });
  });
}

function deleteLocalFile(filePath, dirPath) {
  window.dialog.confirm(`Delete ${filePath}?`).then(ok => {
    if (!ok) return;
    window.localfs.unlink(filePath, (err) => {
      if (err) { window.dialog.alert("Delete failed: " + err.message); return; }
      loadLocalDir(dirPath);
    });
  });
}

function deleteLocalFolder(folderPath, dirPath) {
  window.dialog.confirm(`Delete folder ${folderPath} and all its contents?`).then(ok => {
    if (!ok) return;
    window.localfs.rmdir(folderPath, (err) => {
      if (err) { window.dialog.alert("Delete failed: " + err.message); return; }
      loadLocalDir(dirPath);
    });
  });
}

function loadConnections() {
  const connections = window.db.get("connections", []);
  const container = document.getElementById("connections");
  container.innerHTML = "";

  connections.forEach((conn, index) => {
    const div = document.createElement("div");
    div.className = "connection";

    const nameRow = document.createElement("div");
    nameRow.className = "conn-actions";

    const name = document.createElement("span");
    name.className = "conn-name";
    name.textContent = conn.name;

    const del = document.createElement("button");
    del.className = "del-btn";
    del.textContent = "x";
    del.onclick = () => {
      const all = window.db.get("connections", []);
      const removed = all.splice(index, 1)[0];
      window.db.set("connections", all);
      if (removed.account) window.keytar.deletePassword(removed.account);
      loadConnections();
    };

    nameRow.appendChild(name);
    nameRow.appendChild(del);

    const btnRow = document.createElement("div");
    btnRow.className = "conn-actions";

    const termBtn = document.createElement("button");
    termBtn.className = "conn-btn";
    termBtn.textContent = "Terminal";
    termBtn.onclick = () => connectSSH(conn);

    const filesBtn = document.createElement("button");
    filesBtn.className = "conn-btn";
    filesBtn.textContent = "Files";
    filesBtn.onclick = () => connectSFTP(conn);

    btnRow.appendChild(termBtn);
    btnRow.appendChild(filesBtn);

    div.appendChild(nameRow);
    div.appendChild(btnRow);
    container.appendChild(div);
  });
}

function connectSSH(config) {
  if (tabs.length >= 5) {
    window.dialog.alert("Maximum 5 tabs open at once");
    return;
  }
  window.keytar.getPassword(config.account).then((password) => {
    if (!password) { window.dialog.alert("Could not retrieve password from keychain."); return; }
    const conn = new window.Client();
    const tab = addTab(conn, config.name);

    conn
      .on("ready", () => {
        conn.shell((err, stream) => {
          if (err) throw err;
          tab.stream = stream;

          stream.on("data", (data) => {
            tab.term.write(data.toString());
          });

          tab.term.onData((data) => {
            stream.write(data);
          });

          stream.on("close", () => {
            conn.end();
          });
        });
      })
      .connect({
        host: config.host,
        port: config.port,
        username: config.username,
        password,
      });
  });
}

function openFileTab(config, sftp) {
  const container = document.createElement("div");
  container.style.height = "100%";
  container.style.display = "flex";
  container.style.flexDirection = "column";
  document.getElementById("terminal-container").appendChild(container);

  container.innerHTML = `
    <div class="file-browser">
      <div class="file-panel" id="local-panel">
        <div class="panel-header">
          <span class="panel-title">Local</span>
          <div class="path-bar">
            <div class="breadcrumb" id="local-breadcrumb"></div>
            <input class="path-input" id="local-path-input" placeholder="Type a path and press Enter..." />
          </div>
        </div>
        <div class="file-grid" id="local-grid"></div>
      </div>
      <div class="panel-divider"></div>
      <div class="file-panel" id="remote-panel">
        <div class="panel-header">
          <span class="panel-title">Remote — ${config.name}</span>
          <div class="path-bar">
            <div class="breadcrumb" id="remote-breadcrumb"></div>
            <input class="path-input" id="remote-path-input" placeholder="Type a path and press Enter..." />
          </div>
        </div>
        <div class="file-grid" id="remote-grid"></div>
      </div>
    </div>
  `;

  const tab = {
    name: `Files — ${config.name}`,
    conn: null,
    term: null,
    fit: null,
    sftp,
    container,
    stream: null,
    isFileBrowser: true,
  };
  tabs.push(tab);

  const tabEl = document.createElement("div");
  tabEl.className = "tab";
  tabEl.innerHTML = `<span class="tab-name">Files — ${config.name}</span><span class="close-tab">✕</span>`;
  tabEl.querySelector(".tab-name").onclick = () => switchTab(tab, tabEl);
  tabEl.querySelector(".close-tab").onclick = () => closeTab(tab, tabEl);
  document.getElementById("tab-bar").appendChild(tabEl);

  tab.el = tabEl;
  switchTab(tab, tabEl);

  loadLocalDir(window.localfs.homedir());

  const localPathInput = document.getElementById("local-path-input");
  const remotePathInput = document.getElementById("remote-path-input");

  localPathInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      loadLocalDir(e.target.value);
      e.target.value = "";
      e.target.blur();
    }
  });
  localPathInput.addEventListener("blur", () => {
    if (activeTab && activeTab.term) setTimeout(() => activeTab.term.focus(), 50);
  });

  remotePathInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      loadRemoteDir(sftp, e.target.value);
      e.target.value = "";
      e.target.blur();
    }
  });
  remotePathInput.addEventListener("blur", () => {
    if (activeTab && activeTab.term) setTimeout(() => activeTab.term.focus(), 50);
  });

  const localGrid = document.getElementById("local-grid");
  const remoteGrid = document.getElementById("remote-grid");

  let localDragCounter = 0;
  localGrid.addEventListener("dragenter", (e) => {
    e.preventDefault();
    localDragCounter++;
    localGrid.classList.add("drag-over");
  });
  localGrid.addEventListener("dragleave", () => {
    localDragCounter--;
    if (localDragCounter === 0) localGrid.classList.remove("drag-over");
  });
  localGrid.addEventListener("dragover", (e) => e.preventDefault());
  localGrid.addEventListener("drop", (e) => {
    e.preventDefault();
    localDragCounter = 0;
    localGrid.classList.remove("drag-over");
    const type = e.dataTransfer.getData("type");
    const localDir = document.getElementById("local-breadcrumb").textContent;
    if (type === "remote") {
      downloadFile(sftp, e.dataTransfer.getData("remotePath"), localDir, e.dataTransfer.getData("filename"));
    } else if (type === "remote-dir") {
      downloadFolder(sftp, e.dataTransfer.getData("remotePath"), localDir);
    }
  });

  let remoteDragCounter = 0;
  remoteGrid.addEventListener("dragenter", (e) => {
    e.preventDefault();
    remoteDragCounter++;
    remoteGrid.classList.add("drag-over");
  });
  remoteGrid.addEventListener("dragleave", () => {
    remoteDragCounter--;
    if (remoteDragCounter === 0) remoteGrid.classList.remove("drag-over");
  });
  remoteGrid.addEventListener("dragover", (e) => e.preventDefault());
  remoteGrid.addEventListener("drop", (e) => {
    e.preventDefault();
    remoteDragCounter = 0;
    remoteGrid.classList.remove("drag-over");
    const type = e.dataTransfer.getData("type");
    const remotePath = document.getElementById("remote-breadcrumb").textContent;
    if (type === "local") {
      uploadFile(sftp, e.dataTransfer.getData("localPath"), remotePath, e.dataTransfer.getData("filename"));
    } else if (type === "local-dir") {
      window.dialog.alert("Folder upload is not supported. Upload individual files.");
    }
  });
}

function connectSFTP(config) {
  window.keytar.getPassword(config.account).then((password) => {
    if (!password) { window.dialog.alert("Could not retrieve password from keychain."); return; }
    const conn = new window.Client();

    conn
      .on("ready", () => {
        conn.sftp((err, sftp) => {
          if (err) throw err;
          openFileTab(config, sftp);
          sftp.realpath(".", (err, absPath) => {
            if (err) absPath = "/";
            loadRemoteDir(sftp, absPath);
          });
        });
      })
      .connect({
        host: config.host,
        port: config.port,
        username: config.username,
        password,
      });
  });
}

function loadRemoteDir(sftp, path) {
  document.getElementById("remote-breadcrumb").textContent = path;

  sftp.readdir(path, (err, list) => {
    if (err) throw err;

    const grid = document.getElementById("remote-grid");
    grid.innerHTML = "";

    if (path !== "/") {
      const back = document.createElement("div");
      back.className = "file-item";
      back.innerHTML = `<div class="file-icon">📁</div><div class="file-name">..</div>`;
      back.onclick = () => {
        const parent = path.split("/").slice(0, -1).join("/") || "/";
        loadRemoteDir(sftp, parent);
      };
      grid.appendChild(back);
    }

    list.sort((a, b) => {
      const aDir = a.attrs.mode & 0o40000;
      const bDir = b.attrs.mode & 0o40000;
      if (aDir && !bDir) return -1;
      if (!aDir && bDir) return 1;
      return a.filename.localeCompare(b.filename);
    });

    list.forEach((item) => {
      const isDir = item.attrs.mode & 0o40000;
      const div = document.createElement("div");
      div.className = "file-item";
      div.innerHTML = `
        <div class="file-icon">${isDir ? "📁" : "📄"}</div>
        <div class="file-name">${item.filename}</div>
      `;

      if (isDir) {
        div.setAttribute("draggable", "true");
        let dragStartedAt = 0;
        div.ondragstart = (e) => {
          dragStartedAt = Date.now();
          const remotePath = path === "/" ? `/${item.filename}` : `${path}/${item.filename}`;
          e.dataTransfer.setData("type", "remote-dir");
          e.dataTransfer.setData("remotePath", remotePath);
          e.dataTransfer.setData("filename", item.filename);
        };
        div.onclick = () => {
          if (Date.now() - dragStartedAt < 500) return;
          const newPath = path === "/" ? `/${item.filename}` : `${path}/${item.filename}`;
          loadRemoteDir(sftp, newPath);
        };
        div.oncontextmenu = (e) => {
          e.preventDefault();
          const remotePath =
            path === "/" ? `/${item.filename}` : `${path}/${item.filename}`;
          const localDir = document.getElementById("local-breadcrumb").textContent;
          showContextMenu(e.clientX, e.clientY, [
            {
              label: "⬇ Download Folder",
              action: () => downloadFolder(sftp, remotePath, localDir),
            },
          ]);
        };
      } else {
        div.setAttribute("draggable", "true");
        div.ondragstart = (e) => {
          e.dataTransfer.setData("type", "remote");
          e.dataTransfer.setData(
            "remotePath",
            path === "/" ? `/${item.filename}` : `${path}/${item.filename}`
          );
          e.dataTransfer.setData("filename", item.filename);
        };
        div.oncontextmenu = (e) => {
          e.preventDefault();
          const remotePath =
            path === "/" ? `/${item.filename}` : `${path}/${item.filename}`;
          const localDir = document.getElementById("local-breadcrumb").textContent;
          showContextMenu(e.clientX, e.clientY, [
            {
              label: "⬇ Download",
              action: () => downloadFile(sftp, remotePath, localDir, item.filename),
            },
            {
              label: "🗑 Delete",
              action: () => deleteRemoteFile(sftp, remotePath, path),
            },
          ]);
        };
      }

      grid.appendChild(div);
    });
  });
}

function loadLocalDir(dirPath) {
  document.getElementById("local-breadcrumb").textContent = dirPath;

  window.localfs.readdir(dirPath, (err, items) => {
    if (err) return;

    const grid = document.getElementById("local-grid");
    grid.innerHTML = "";

    const parent = window.localfs.dirname(dirPath);
    if (parent !== dirPath) {
      const back = document.createElement("div");
      back.className = "file-item";
      back.innerHTML = `<div class="file-icon">📁</div><div class="file-name">..</div>`;
      back.onclick = () => loadLocalDir(parent);
      grid.appendChild(back);
    }

    const sorted = items.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    sorted.forEach((item) => {
      const div = document.createElement("div");
      div.className = "file-item";
      div.innerHTML = `
        <div class="file-icon">${item.isDirectory() ? "📁" : "📄"}</div>
        <div class="file-name">${item.name}</div>
      `;

      if (item.isDirectory()) {
        div.setAttribute("draggable", "true");
        let dragStartedAt = 0;
        div.ondragstart = (e) => {
          dragStartedAt = Date.now();
          e.dataTransfer.setData("type", "local-dir");
          e.dataTransfer.setData("localPath", window.localfs.join(dirPath, item.name));
          e.dataTransfer.setData("filename", item.name);
        };
        div.onclick = () => {
          if (Date.now() - dragStartedAt < 500) return;
          loadLocalDir(window.localfs.join(dirPath, item.name));
        };
        div.oncontextmenu = (e) => {
          e.preventDefault();
          const localPath = window.localfs.join(dirPath, item.name);
          showContextMenu(e.clientX, e.clientY, [
            {
              label: "🗑 Delete Folder",
              action: () => deleteLocalFolder(localPath, dirPath),
            },
          ]);
        };
      } else {
        div.setAttribute("draggable", "true");
        div.ondragstart = (e) => {
          e.dataTransfer.setData("type", "local");
          e.dataTransfer.setData("localPath", window.localfs.join(dirPath, item.name));
          e.dataTransfer.setData("filename", item.name);
        };
        div.oncontextmenu = (e) => {
          e.preventDefault();
          const localPath = window.localfs.join(dirPath, item.name);
          const remotePath = document.getElementById("remote-breadcrumb").textContent;
          const sftp = activeTab?.sftp;
          showContextMenu(e.clientX, e.clientY, [
            ...(sftp ? [{
              label: "⬆ Upload",
              action: () => uploadFile(sftp, localPath, remotePath, item.name),
            }] : []),
            {
              label: "🗑 Delete",
              action: () => deleteLocalFile(localPath, dirPath),
            },
          ]);
        };
      }

      grid.appendChild(div);
    });
  });
}

document.getElementById("add-btn").onclick = () => {
  document.getElementById("add-form").style.display = "flex";
};

document.getElementById("btn-minimize").onclick = () =>
  window.windowControls.minimize();
document.getElementById("btn-maximize").onclick = () =>
  window.windowControls.maximize();
document.getElementById("btn-close").onclick = () =>
  window.windowControls.close();

document.getElementById("save-btn").onclick = () => {
  const name = document.getElementById("f-name").value;
  const host = document.getElementById("f-host").value;
  const port = parseInt(document.getElementById("f-port").value);
  const username = document.getElementById("f-user").value;
  const password = document.getElementById("f-pass").value;

  const connections = window.db.get("connections", []);
  const account = `${username}@${host}:${port}`;
  connections.push({ name, host, port, username, account });
  window.db.set("connections", connections);
  window.keytar.setPassword(account, password);

  document.getElementById("add-form").style.display = "none";
  loadConnections();
};

let effectsOn = true;
document.getElementById("btn-effects").classList.add("active");

document.getElementById("btn-effects").onclick = () => {
  effectsOn = !effectsOn;
  document.body.classList.toggle("no-effects", !effectsOn);
  document.getElementById("btn-effects").classList.toggle("active", effectsOn);
};

window.addEventListener("resize", () => {
  if (activeTab && activeTab.fit) activeTab.fit.fit();
});

loadConnections();