/* ==========================================================================
   TORRENTS: Añadir, listar, pausar/reanudar, eliminar y selector de carpeta
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function () {
    const addTorrentForm = document.getElementById('add-torrent-form');
    const feedbackDiv = document.getElementById('torrent-feedback');
    const turtleBtn = document.getElementById('turtle-mode-btn');
    const resumeAllBtn = document.getElementById('resume-all-torrents-btn');
    const pauseAllBtn = document.getElementById('pause-all-torrents-btn');
    const torrentFilesModal = document.getElementById('torrent-files-modal');
    const torrentFilesTitle = document.getElementById('torrent-files-title');
    const torrentFilesContainer = document.getElementById('torrent-files-container');
    let currentAltSpeed = false;

    function syncTurtleButton(enabled) {
        currentAltSpeed = Boolean(enabled);
        if (!turtleBtn) return;
        turtleBtn.className = currentAltSpeed ? 'btn btn-outline-warning btn-sm' : 'btn btn-secondary btn-sm';
        turtleBtn.innerHTML = currentAltSpeed
            ? '<i class="fas fa-tachometer-alt"></i> Modo Tortuga: ON'
            : '<i class="fas fa-tachometer-alt"></i> Modo Tortuga: OFF';
    }

    if (turtleBtn) {
        turtleBtn.addEventListener('click', () => {
            const nextState = !currentAltSpeed;
            fetch('/api/torrents/alt-speed', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
                body: JSON.stringify({ enabled: nextState }),
            })
                .then((r) => r.json())
                .then((data) => {
                    if (data.success) {
                        syncTurtleButton(data.enabled);
                        showToast(data.message, 'info');
                    } else {
                        showToast(data.message, 'danger');
                    }
                })
                .catch(() => showToast('Error de red al cambiar Modo Tortuga.', 'danger'));
        });
    }

    if (resumeAllBtn) {
        resumeAllBtn.addEventListener('click', () => controlTorrent(null, 'start_all'));
    }
    if (pauseAllBtn) {
        pauseAllBtn.addEventListener('click', () => controlTorrent(null, 'stop_all'));
    }

    function openTorrentFilesModal(id) {
        if (!torrentFilesModal || !torrentFilesContainer) return;
        torrentFilesTitle.textContent = 'Archivos del torrent';
        torrentFilesContainer.innerHTML = '<p class="loading-text"><i class="fas fa-spinner fa-spin"></i> Cargando archivos...</p>';
        torrentFilesModal.style.display = 'block';

        fetch(`/api/torrents/files/${id}`)
            .then((r) => r.json())
            .then((data) => {
                torrentFilesContainer.textContent = '';
                if (!data.success) {
                    const p = document.createElement('p');
                    p.className = 'loading-text';
                    p.textContent = 'Error: ' + data.message;
                    torrentFilesContainer.appendChild(p);
                    return;
                }
                torrentFilesTitle.textContent = data.name;
                if (!data.files || data.files.length === 0) {
                    const p = document.createElement('p');
                    p.className = 'loading-text';
                    p.textContent = 'Metadatos aún descargándose...';
                    torrentFilesContainer.appendChild(p);
                    return;
                }
                data.files.forEach((f) => {
                    const row = document.createElement('div');
                    row.className = 'trash-item-row';
                    const nameEl = document.createElement('div');
                    nameEl.style.flex = '1';
                    nameEl.style.wordBreak = 'break-word';
                    nameEl.style.fontSize = '0.86rem';
                    nameEl.textContent = f.name;

                    const right = document.createElement('div');
                    right.style.display = 'flex';
                    right.style.alignItems = 'center';
                    right.style.gap = '10px';
                    right.style.whiteSpace = 'nowrap';

                    const sizeEl = document.createElement('span');
                    sizeEl.className = 'text-muted-sm';
                    const mb = f.size / (1024 * 1024);
                    sizeEl.textContent = mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(1) + ' MB';

                    const badge = document.createElement('span');
                    badge.className = f.progress >= 100 ? 'badge badge-success' : 'badge badge-info';
                    badge.textContent = f.progress + '%';

                    right.appendChild(sizeEl);
                    right.appendChild(badge);
                    row.appendChild(nameEl);
                    row.appendChild(right);
                    torrentFilesContainer.appendChild(row);
                });
            })
            .catch(() => {
                torrentFilesContainer.textContent = '';
                const p = document.createElement('p');
                p.className = 'loading-text';
                p.textContent = 'Error de red al obtener los archivos.';
                torrentFilesContainer.appendChild(p);
            });
    }

    if (torrentFilesModal) {
        document.querySelectorAll('.close-torrent-files-modal').forEach((btn) =>
            btn.addEventListener('click', () => { torrentFilesModal.style.display = 'none'; })
        );
        torrentFilesModal.addEventListener('click', (e) => {
            if (e.target === torrentFilesModal) torrentFilesModal.style.display = 'none';
        });
    }

    function setTorrentFeedback(message, color) {
        if (!feedbackDiv) return;
        feedbackDiv.textContent = '';
        const span = document.createElement('span');
        span.style.color = color;
        span.textContent = message;
        feedbackDiv.appendChild(span);
    }

    if (addTorrentForm) {
        addTorrentForm.addEventListener('submit', function (e) {
            e.preventDefault();
            setTorrentFeedback('Enviando a Transmission...', 'var(--primary)');
            const formData = new FormData(addTorrentForm);
            fetch('/api/torrents/add', {
                method: 'POST',
                headers: { 'X-CSRF-Token': getCsrfToken() },
                body: formData,
            })
                .then((response) => response.json())
                .then((data) => {
                    if (data.success) {
                        setTorrentFeedback('', '');
                        showToast(data.message || 'Torrent añadido con éxito.', 'success');
                        addTorrentForm.reset();
                        const chosenText = document.querySelector('#torrent_file + label .file-chosen-text');
                        if (chosenText) chosenText.textContent = 'Seleccionar .torrent...';
                        document.getElementById('download_path').value = '__root__';
                        document.getElementById('selected-path-display').textContent = 'Raíz (/)';
                        updateTorrentList();
                    } else {
                        setTorrentFeedback(data.message, 'var(--danger-text)');
                        showToast(data.message, 'danger');
                    }
                })
                .catch(() => {
                    setTorrentFeedback('Error de red al conectar con el servidor.', 'var(--danger-text)');
                });
        });
    }

    function renderTorrentMessageRow(tbody, text, color) {
        tbody.textContent = '';
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.style.textAlign = 'center';
        td.style.padding = '32px 16px';
        td.style.color = color;
        td.textContent = text;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    function statusBadgeInfo(status) {
        switch (status) {
            case 'downloading':
                return { label: 'Descargando', cls: 'badge-info' };
            case 'seeding':
                return { label: 'Compartiendo', cls: 'badge-success' };
            case 'stopped':
                return { label: 'Pausado', cls: 'badge-danger' };
            case 'checking':
            case 'check pending':
                return { label: 'Verificando', cls: 'badge-warning' };
            default:
                return { label: status, cls: 'badge-neutral' };
        }
    }

    function updateTorrentList() {
        const tabEl = document.getElementById('tab-torrents');
        if (document.hidden || !tabEl || !tabEl.classList.contains('active')) return;
        fetch('/api/torrents/list')
            .then((response) => response.json())
            .then((data) => {
                const tbody = document.getElementById('torrent-list-body');
                if (!tbody) return;
                if (!data.success) {
                    renderTorrentMessageRow(tbody, 'Error: ' + data.message, 'var(--danger-text)');
                    return;
                }
                if (data.altSpeedEnabled !== undefined) {
                    syncTurtleButton(data.altSpeedEnabled);
                }
                if (data.torrents.length === 0) {
                    renderTorrentMessageRow(tbody, 'No hay descargas activas en este momento.', 'var(--text-muted)');
                    return;
                }
                tbody.textContent = '';
                data.torrents.forEach((t) => {
                    const tr = document.createElement('tr');

                    // Nombre + tamaño + ratio + error
                    const tdName = document.createElement('td');
                    const strong = document.createElement('strong');
                    strong.textContent = t.name;
                    tdName.appendChild(strong);

                    if (t.totalSize > 0) {
                        const sizeDiv = document.createElement('div');
                        sizeDiv.className = 'text-muted-sm';
                        const gb = t.totalSize / (1024 * 1024 * 1024);
                        const mb = t.totalSize / (1024 * 1024);
                        sizeDiv.textContent = gb >= 1 ? `${gb.toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
                        if (t.ratio > 0) sizeDiv.textContent += ` · Ratio ${t.ratio}`;
                        tdName.appendChild(sizeDiv);
                    }
                    if (t.errorString) {
                        const errDiv = document.createElement('div');
                        errDiv.style.color = 'var(--danger-text)';
                        errDiv.style.fontSize = '0.8em';
                        errDiv.style.marginTop = '4px';
                        const errIcon = document.createElement('i');
                        errIcon.className = 'fas fa-exclamation-triangle';
                        errDiv.appendChild(errIcon);
                        errDiv.appendChild(document.createTextNode(' ' + t.errorString));
                        tdName.appendChild(errDiv);
                    }
                    tr.appendChild(tdName);

                    // Progreso
                    const tdProgress = document.createElement('td');
                    const progContainer = document.createElement('div');
                    progContainer.className = 'progress-bar-container';
                    progContainer.style.height = '16px';
                    const progFill = document.createElement('div');
                    progFill.className = 'progress-bar-fill';
                    const safeProgress = Math.max(0, Math.min(100, Number(t.progress) || 0));
                    progFill.style.width = safeProgress + '%';
                    progFill.textContent = safeProgress + '%';
                    progContainer.appendChild(progFill);
                    tdProgress.appendChild(progContainer);
                    tr.appendChild(tdProgress);

                    // Velocidad y ETA
                    const tdSpeed = document.createElement('td');
                    const formatRate = (kb) => (kb >= 1024 ? (kb / 1024).toFixed(2) + ' MB/s' : kb + ' KB/s');
                    const downStr = t.downloadRate > 0 ? '↓ ' + formatRate(t.downloadRate) : '-';
                    const upStr = t.uploadRate > 0 ? ' · ↑ ' + formatRate(t.uploadRate) : '';
                    const speedDiv = document.createElement('div');
                    speedDiv.textContent = downStr + upStr;
                    tdSpeed.appendChild(speedDiv);
                    if (t.eta !== null && t.eta !== undefined && t.status === 'downloading') {
                        const etaDiv = document.createElement('div');
                        etaDiv.className = 'text-muted-sm';
                        const h = Math.floor(t.eta / 3600);
                        const m = Math.floor((t.eta % 3600) / 60);
                        const s = t.eta % 60;
                        etaDiv.textContent = 'ETA: ' + (h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`);
                        tdSpeed.appendChild(etaDiv);
                    }
                    tr.appendChild(tdSpeed);

                    // Estado
                    const tdStatus = document.createElement('td');
                    const badgeInfo = statusBadgeInfo(t.status);
                    const badge = document.createElement('span');
                    badge.className = `badge ${badgeInfo.cls}`;
                    badge.textContent = badgeInfo.label;
                    tdStatus.appendChild(badge);
                    tr.appendChild(tdStatus);

                    // Acciones
                    const tdActions = document.createElement('td');
                    const actionsWrap = document.createElement('div');
                    actionsWrap.className = 'actions-cell';

                    const isStopped = t.status === 'stopped';
                    const filesBtn = document.createElement('button');
                    filesBtn.type = 'button';
                    filesBtn.className = 'action-icon-btn';
                    filesBtn.title = 'Ver archivos del torrent';
                    const filesIcon = document.createElement('i');
                    filesIcon.className = 'fas fa-list-ul';
                    filesBtn.appendChild(filesIcon);
                    filesBtn.addEventListener('click', () => openTorrentFilesModal(t.id));
                    actionsWrap.appendChild(filesBtn);

                    const toggleBtn = document.createElement('button');
                    toggleBtn.type = 'button';
                    toggleBtn.className = 'action-icon-btn move';
                    toggleBtn.title = isStopped ? 'Reanudar torrent' : 'Pausar torrent';
                    const toggleIcon = document.createElement('i');
                    toggleIcon.className = isStopped ? 'fas fa-play' : 'fas fa-pause';
                    toggleBtn.appendChild(toggleIcon);
                    toggleBtn.addEventListener('click', () => controlTorrent(t.id, isStopped ? 'start' : 'stop'));
                    actionsWrap.appendChild(toggleBtn);

                    const keepBtn = document.createElement('button');
                    keepBtn.type = 'button';
                    keepBtn.className = 'action-icon-btn rename';
                    keepBtn.title = 'Quitar de la lista (conservar archivos)';
                    const keepIcon = document.createElement('i');
                    keepIcon.className = 'fas fa-times';
                    keepBtn.appendChild(keepIcon);
                    keepBtn.addEventListener('click', () => removeTorrent(t.id, false));
                    actionsWrap.appendChild(keepBtn);

                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'action-icon-btn delete';
                    delBtn.title = 'Eliminar torrent y borrar archivos descargados';
                    const delIcon = document.createElement('i');
                    delIcon.className = 'fas fa-trash-alt';
                    delBtn.appendChild(delIcon);
                    delBtn.addEventListener('click', () => removeTorrent(t.id, true));
                    actionsWrap.appendChild(delBtn);

                    tdActions.appendChild(actionsWrap);
                    tr.appendChild(tdActions);
                    tbody.appendChild(tr);
                });
            });
    }

    function controlTorrent(id, action) {
        fetch('/api/torrents/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ id: id, action: action }),
        })
            .then((response) => response.json())
            .then((data) => {
                if (data.success) {
                    showToast(data.message, 'info');
                    updateTorrentList();
                } else {
                    showToast('Error: ' + data.message, 'danger');
                }
            })
            .catch(() => showToast('Error de red al controlar el torrent.', 'danger'));
    }

    async function removeTorrent(id, deleteData = true) {
        const confirmed = await showConfirmModal({
            title: deleteData ? 'Eliminar torrent y archivos' : 'Quitar de la lista',
            message: deleteData
                ? '¿Seguro que quieres eliminar este torrent Y BORRAR permanentemente sus archivos descargados?'
                : '¿Quitar este torrent de Transmission conservando los archivos ya descargados en el disco?',
            confirmText: deleteData ? 'Eliminar todo' : 'Quitar de la lista',
            danger: deleteData,
        });
        if (!confirmed) return;

        fetch('/api/torrents/remove', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ id: id, delete_data: deleteData }),
        })
            .then((response) => response.json())
            .then((data) => {
                if (data.success) {
                    showToast(data.message, 'success');
                    updateTorrentList();
                } else {
                    showToast('Error al eliminar: ' + data.message, 'danger');
                }
            })
            .catch(() => showToast('Error de red al eliminar el torrent.', 'danger'));
    }

    setInterval(updateTorrentList, 3000);
    const torrentsTabBtn = document.querySelector('[data-tab="tab-torrents"]');
    if (torrentsTabBtn) torrentsTabBtn.addEventListener('click', updateTorrentList);

    // --- Modal selector de carpeta destino (lazy) ---
    const openFolderBtn = document.getElementById('open-torrent-folder-btn');
    const hiddenDownloadPathInput = document.getElementById('download_path');
    const selectedPathDisplay = document.getElementById('selected-path-display');
    const folderModal = document.getElementById('torrent-folder-modal');
    const folderListContainer = document.getElementById('torrent-folder-list-container');
    const confirmFolderBtn = document.getElementById('confirm-torrent-folder-btn');

    let selectedTorrentPath = null;
    let displayFolderName = null;

    function loadTorrentFoldersLazy(path) {
        folderListContainer.innerHTML = '<p class="loading-text"><i class="fas fa-spinner fa-spin"></i> Explorando carpetas...</p>';
        fetch('/api/folders-lazy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ path: path }),
        })
            .then((response) => response.json())
            .then((data) => {
                folderListContainer.textContent = '';
                if (data.error) {
                    const p = document.createElement('p');
                    p.className = 'loading-text';
                    p.style.color = 'var(--danger-text)';
                    p.textContent = 'Error: ' + data.error;
                    folderListContainer.appendChild(p);
                    return;
                }

                selectedTorrentPath = data.current_path === '' ? '__root__' : data.current_path;
                displayFolderName = data.current_path === '' ? 'Raíz (/)' : '/' + data.current_path;
                confirmFolderBtn.disabled = false;

                const pathHeader = document.createElement('div');
                pathHeader.className = 'folder-current-banner';
                const headerIcon = document.createElement('i');
                headerIcon.className = 'fas fa-bullseye';
                headerIcon.style.color = 'var(--primary)';
                pathHeader.appendChild(headerIcon);
                pathHeader.appendChild(document.createTextNode('Destino: ' + displayFolderName));
                folderListContainer.appendChild(pathHeader);

                const ul = document.createElement('ul');
                ul.className = 'top-level-folder-list';

                if (data.parent_path !== null) {
                    const li = document.createElement('li');
                    li.className = 'folder-item';
                    const wrapper = document.createElement('div');
                    wrapper.className = 'folder-content-wrapper';
                    const upIcon = document.createElement('i');
                    upIcon.className = 'fas fa-level-up-alt';
                    upIcon.style.color = 'var(--text-muted)';
                    const upSpan = document.createElement('span');
                    upSpan.className = 'folder-name';
                    upSpan.style.color = 'var(--text-secondary)';
                    upSpan.textContent = '.. (Carpeta anterior)';
                    wrapper.appendChild(upIcon);
                    wrapper.appendChild(upSpan);
                    li.appendChild(wrapper);
                    li.addEventListener('click', () => loadTorrentFoldersLazy(data.parent_path));
                    ul.appendChild(li);
                }

                data.folders.forEach((folder) => {
                    const li = document.createElement('li');
                    li.className = 'folder-item';
                    const wrapper = document.createElement('div');
                    wrapper.className = 'folder-content-wrapper';
                    const folderIcon = document.createElement('i');
                    folderIcon.className = 'fas fa-folder folder-icon-tree';
                    const nameSpan = document.createElement('span');
                    nameSpan.className = 'folder-name';
                    nameSpan.textContent = folder.name;
                    wrapper.appendChild(folderIcon);
                    wrapper.appendChild(nameSpan);
                    li.appendChild(wrapper);
                    li.addEventListener('click', () => loadTorrentFoldersLazy(folder.path));
                    ul.appendChild(li);
                });

                if (data.folders.length === 0 && data.parent_path === null) {
                    const li = document.createElement('li');
                    const emptyDiv = document.createElement('div');
                    emptyDiv.className = 'loading-text';
                    emptyDiv.textContent = 'No hay subcarpetas.';
                    li.appendChild(emptyDiv);
                    ul.appendChild(li);
                }

                folderListContainer.appendChild(ul);
            })
            .catch(() => {
                folderListContainer.textContent = '';
                const p = document.createElement('p');
                p.className = 'loading-text';
                p.style.color = 'var(--danger-text)';
                p.textContent = 'Error de red al cargar carpetas.';
                folderListContainer.appendChild(p);
            });
    }

    function openTorrentModal() {
        folderModal.style.display = 'block';
        selectedTorrentPath = null;
        displayFolderName = null;
        confirmFolderBtn.disabled = true;
        const currentPath = hiddenDownloadPathInput.value === '__root__' ? '' : hiddenDownloadPathInput.value;
        loadTorrentFoldersLazy(currentPath);
    }
    function closeTorrentModal() {
        folderModal.style.display = 'none';
    }

    if (openFolderBtn && folderModal) {
        openFolderBtn.addEventListener('click', openTorrentModal);
        document.getElementById('close-torrent-folder-btn').addEventListener('click', closeTorrentModal);
        document.getElementById('cancel-torrent-folder-btn').addEventListener('click', closeTorrentModal);
        window.addEventListener('click', (event) => {
            if (event.target === folderModal) closeTorrentModal();
        });
        confirmFolderBtn.addEventListener('click', () => {
            if (selectedTorrentPath !== null) {
                hiddenDownloadPathInput.value = selectedTorrentPath;
                selectedPathDisplay.textContent = displayFolderName;
                closeTorrentModal();
            }
        });
    }
});
