/* ==========================================================================
   PAPELERA DE RECICLAJE, VISOR DE IMÁGENES, EDITOR DE TEXTO Y DESCOMPRESIÓN ZIP
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function () {
    // --- 1. PAPELERA DE RECICLAJE ---
    const trashModal = document.getElementById('trash-modal');
    const openTrashBtn = document.getElementById('open-trash-btn');
    const trashContainer = document.getElementById('trash-list-container');
    const emptyTrashBtn = document.getElementById('empty-trash-btn');
    const trashCountBadge = document.getElementById('trash-count-badge');

    function formatSizeShort(bytes) {
        if (bytes === null || bytes === undefined) return 'Carpeta';
        if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + ' GB';
        if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + ' MB';
        if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return bytes + ' B';
    }

    function updateTrashBadge(count) {
        if (!trashCountBadge) return;
        trashCountBadge.textContent = String(count);
        trashCountBadge.className = count > 0 ? 'badge badge-danger' : 'badge badge-neutral';
    }

    function loadTrashList() {
        if (!trashContainer) return;
        trashContainer.innerHTML = '<p class="loading-text"><i class="fas fa-spinner fa-spin"></i> Cargando papelera...</p>';
        fetch('/api/trash/list')
            .then((r) => r.json())
            .then((data) => {
                trashContainer.textContent = '';
                if (!data.success) {
                    const p = document.createElement('p');
                    p.className = 'loading-text';
                    p.textContent = 'Error al cargar la papelera.';
                    trashContainer.appendChild(p);
                    return;
                }
                updateTrashBadge(data.count);
                if (emptyTrashBtn) emptyTrashBtn.disabled = data.count === 0;

                if (data.items.length === 0) {
                    const empty = document.createElement('div');
                    empty.className = 'empty-state';
                    empty.style.padding = '28px 10px';
                    const icon = document.createElement('i');
                    icon.className = 'fas fa-check-circle';
                    const p = document.createElement('p');
                    p.textContent = 'La papelera está vacía.';
                    empty.appendChild(icon);
                    empty.appendChild(p);
                    trashContainer.appendChild(empty);
                    return;
                }

                data.items.forEach((item) => {
                    const row = document.createElement('div');
                    row.className = 'trash-item-row';

                    const info = document.createElement('div');
                    info.style.minWidth = '0';
                    info.style.flex = '1';

                    const title = document.createElement('div');
                    title.style.fontWeight = '600';
                    title.style.wordBreak = 'break-word';
                    const ic = document.createElement('i');
                    ic.className = item.is_dir ? 'fas fa-folder' : 'fas fa-file';
                    ic.style.marginRight = '8px';
                    ic.style.color = item.is_dir ? '#f59e0b' : 'var(--text-muted)';
                    title.appendChild(ic);
                    title.appendChild(document.createTextNode(item.original_name));

                    const meta = document.createElement('div');
                    meta.className = 'text-muted-sm';
                    meta.style.whiteSpace = 'normal';
                    meta.textContent = `Origen: /${item.original_rel_path} · ${formatSizeShort(item.size)} · ${item.deleted_at}`;

                    info.appendChild(title);
                    info.appendChild(meta);

                    const actions = document.createElement('div');
                    actions.className = 'actions-cell';

                    const restoreBtn = document.createElement('button');
                    restoreBtn.type = 'button';
                    restoreBtn.className = 'btn btn-secondary btn-sm';
                    restoreBtn.innerHTML = '<i class="fas fa-undo"></i> Restaurar';
                    restoreBtn.addEventListener('click', () => restoreTrashEntry(item.id));

                    const permDelBtn = document.createElement('button');
                    permDelBtn.type = 'button';
                    permDelBtn.className = 'action-icon-btn delete';
                    permDelBtn.title = 'Eliminar permanentemente';
                    permDelBtn.innerHTML = '<i class="fas fa-trash-alt"></i>';
                    permDelBtn.addEventListener('click', () => deleteTrashEntry(item.id, item.original_name));

                    actions.appendChild(restoreBtn);
                    actions.appendChild(permDelBtn);

                    row.appendChild(info);
                    row.appendChild(actions);
                    trashContainer.appendChild(row);
                });
            })
            .catch(() => {
                trashContainer.textContent = '';
                const p = document.createElement('p');
                p.className = 'loading-text';
                p.textContent = 'Error de red al consultar la papelera.';
                trashContainer.appendChild(p);
            });
    }

    function restoreTrashEntry(id) {
        fetch('/api/trash/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ id: id }),
        })
            .then((r) => r.json())
            .then((data) => {
                if (data.success) {
                    showToast(data.message, 'success');
                    loadTrashList();
                    setTimeout(() => window.location.reload(), 700);
                } else {
                    showToast(data.message, 'danger');
                }
            })
            .catch(() => showToast('Error de red al restaurar.', 'danger'));
    }

    async function deleteTrashEntry(id, name) {
        const ok = await showConfirmModal({
            title: 'Eliminar permanentemente',
            message: `¿Borrar "${name}" de forma definitiva? Ya no se podrá recuperar.`,
            confirmText: 'Borrar para siempre',
            danger: true,
        });
        if (!ok) return;

        fetch('/api/trash/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ id: id }),
        })
            .then((r) => r.json())
            .then((data) => {
                showToast(data.message, data.success ? 'success' : 'danger');
                if (data.success) loadTrashList();
            })
            .catch(() => showToast('Error de red al eliminar.', 'danger'));
    }

    if (openTrashBtn && trashModal) {
        openTrashBtn.addEventListener('click', () => {
            trashModal.style.display = 'block';
            loadTrashList();
        });
        document.querySelectorAll('.close-trash-modal').forEach((btn) =>
            btn.addEventListener('click', () => { trashModal.style.display = 'none'; })
        );
        trashModal.addEventListener('click', (e) => {
            if (e.target === trashModal) trashModal.style.display = 'none';
        });
    }

    if (emptyTrashBtn) {
        emptyTrashBtn.addEventListener('click', async () => {
            const ok = await showConfirmModal({
                title: 'Vaciar papelera',
                message: '¿Eliminar permanentemente TODOS los elementos de la papelera? Esta acción liberará espacio y es irreversible.',
                confirmText: 'Vaciar papelera',
                danger: true,
            });
            if (!ok) return;

            fetch('/api/trash/empty', {
                method: 'POST',
                headers: { 'X-CSRF-Token': getCsrfToken() },
            })
                .then((r) => r.json())
                .then((data) => {
                    showToast(data.message, data.success ? 'success' : 'danger');
                    if (data.success) loadTrashList();
                })
                .catch(() => showToast('Error de red al vaciar la papelera.', 'danger'));
        });
    }

    // --- 2. VISOR DE IMÁGENES (LIGHTBOX) ---
    const lightboxModal = document.getElementById('image-lightbox-modal');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxTitle = document.getElementById('lightbox-title');
    const lightboxDownload = document.getElementById('lightbox-download-link');

    function closeLightbox() {
        if (!lightboxModal) return;
        lightboxModal.style.display = 'none';
        if (lightboxImg) lightboxImg.src = '';
    }

    document.querySelectorAll('.image-preview-link').forEach((link) => {
        link.addEventListener('click', () => {
            if (!lightboxModal || !lightboxImg) return;
            lightboxTitle.textContent = link.dataset.title || 'Imagen';
            lightboxImg.src = link.dataset.src;
            if (lightboxDownload) lightboxDownload.href = link.dataset.downloadUrl || link.dataset.src;
            lightboxModal.style.display = 'block';
        });
    });

    if (lightboxModal) {
        document.querySelectorAll('.close-lightbox-modal').forEach((btn) =>
            btn.addEventListener('click', closeLightbox)
        );
        lightboxModal.addEventListener('click', (e) => {
            if (e.target === lightboxModal) closeLightbox();
        });
    }

    // --- 3. VISOR / EDITOR DE ARCHIVOS DE TEXTO ---
    const textModal = document.getElementById('text-editor-modal');
    const textTitle = document.getElementById('text-editor-title');
    const textArea = document.getElementById('text-editor-textarea');
    const textSaveBtn = document.getElementById('text-editor-save-btn');
    let currentEditingPath = null;

    function closeTextModal() {
        if (textModal) textModal.style.display = 'none';
        currentEditingPath = null;
    }

    document.querySelectorAll('.text-edit-link').forEach((link) => {
        link.addEventListener('click', () => {
            const idPath = link.dataset.idPath;
            const title = link.dataset.title || 'Archivo';
            currentEditingPath = idPath;
            textTitle.textContent = title;
            textArea.value = 'Cargando...';
            textArea.disabled = true;
            textSaveBtn.disabled = true;
            textModal.style.display = 'block';

            fetch(`/api/text_file/${idPath}`)
                .then((r) => r.json())
                .then((data) => {
                    if (data.success) {
                        textArea.value = data.content;
                        textArea.disabled = false;
                        textSaveBtn.disabled = false;
                    } else {
                        showToast(data.message, 'danger');
                        closeTextModal();
                    }
                })
                .catch(() => {
                    showToast('Error de red al abrir el archivo.', 'danger');
                    closeTextModal();
                });
        });
    });

    if (textSaveBtn) {
        textSaveBtn.addEventListener('click', () => {
            if (!currentEditingPath) return;
            textSaveBtn.disabled = true;
            fetch(`/api/text_file/${currentEditingPath}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
                body: JSON.stringify({ content: textArea.value }),
            })
                .then((r) => r.json())
                .then((data) => {
                    textSaveBtn.disabled = false;
                    if (data.success) {
                        showToast(data.message, 'success');
                        closeTextModal();
                    } else {
                        showToast(data.message, 'danger');
                    }
                })
                .catch(() => {
                    textSaveBtn.disabled = false;
                    showToast('Error de red al guardar el archivo.', 'danger');
                });
        });
    }

    if (textModal) {
        document.querySelectorAll('.close-text-editor-modal').forEach((btn) =>
            btn.addEventListener('click', closeTextModal)
        );
        textModal.addEventListener('click', (e) => {
            if (e.target === textModal) closeTextModal();
        });
    }

    // --- 4. DESCOMPRIMIR ZIP ---
    document.querySelectorAll('.extract-zip-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const idPath = btn.dataset.idPath;
            const name = btn.dataset.itemName || 'archivo.zip';
            const ok = await showConfirmModal({
                title: 'Descomprimir ZIP',
                message: `¿Descomprimir "${name}" en una subcarpeta dentro de esta ubicación?`,
                confirmText: 'Descomprimir',
                danger: false,
            });
            if (!ok) return;

            btn.disabled = true;
            showToast(`Descomprimiendo ${name}...`, 'info');
            fetch('/api/extract_zip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
                body: JSON.stringify({ path: idPath }),
            })
                .then((r) => r.json())
                .then((data) => {
                    btn.disabled = false;
                    if (data.success) {
                        window.location.reload();
                    } else {
                        showToast(data.message, 'danger');
                    }
                })
                .catch(() => {
                    btn.disabled = false;
                    showToast('Error de red al descomprimir ZIP.', 'danger');
                });
        });
    });
});
