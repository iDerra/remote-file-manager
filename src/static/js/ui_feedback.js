/* ==========================================================================
   UI FEEDBACK: Tema claro/oscuro, pestañas, Toasts, modales Confirm/Prompt
   ========================================================================== */
(function () {
    // --- Notificaciones Toast ---
    function ensureToastContainer() {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        return container;
    }

    window.showToast = function (message, type = 'info', durationMs = 4200) {
        const container = ensureToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;

        const iconMap = {
            success: 'fa-check-circle',
            danger: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle',
        };
        const icon = document.createElement('i');
        icon.className = `fas ${iconMap[type] || iconMap.info}`;
        icon.style.marginTop = '2px';

        const text = document.createElement('span');
        text.textContent = message;

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'toast-close';
        closeBtn.setAttribute('aria-label', 'Cerrar');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => toast.remove());

        toast.appendChild(icon);
        toast.appendChild(text);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        if (durationMs > 0) {
            setTimeout(() => {
                if (toast.parentNode) toast.remove();
            }, durationMs);
        }
    };

    // --- Modal de Confirmación reutilizable (Promise<boolean>) ---
    window.showConfirmModal = function ({
        title = 'Confirmar acción',
        message = '¿Estás seguro?',
        confirmText = 'Confirmar',
        cancelText = 'Cancelar',
        danger = false,
    } = {}) {
        return new Promise((resolve) => {
            const modal = document.getElementById('confirm-modal');
            if (!modal) {
                resolve(window.confirm(message));
                return;
            }
            const titleEl = document.getElementById('confirm-modal-title');
            const msgEl = document.getElementById('confirm-modal-message');
            const okBtn = document.getElementById('confirm-modal-ok');
            const cancelBtn = document.getElementById('confirm-modal-cancel');
            const closeBtn = document.getElementById('confirm-modal-close');

            titleEl.textContent = title;
            msgEl.textContent = message;
            okBtn.textContent = confirmText;
            cancelBtn.textContent = cancelText;
            okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';

            const cleanup = (result) => {
                modal.style.display = 'none';
                okBtn.removeEventListener('click', onOk);
                cancelBtn.removeEventListener('click', onCancel);
                closeBtn.removeEventListener('click', onCancel);
                modal.removeEventListener('click', onBackdrop);
                document.removeEventListener('keydown', onKey);
                resolve(result);
            };

            const onOk = () => cleanup(true);
            const onCancel = () => cleanup(false);
            const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };
            const onKey = (e) => { if (e.key === 'Escape') cleanup(false); };

            okBtn.addEventListener('click', onOk);
            cancelBtn.addEventListener('click', onCancel);
            closeBtn.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
            document.addEventListener('keydown', onKey);

            modal.style.display = 'block';
            okBtn.focus();
        });
    };

    // --- Modal de Prompt reutilizable (Promise<string|null>) ---
    window.showPromptModal = function ({
        title = 'Introducir valor',
        message = '',
        defaultValue = '',
        placeholder = '',
        confirmText = 'Guardar',
        cancelText = 'Cancelar',
    } = {}) {
        return new Promise((resolve) => {
            const modal = document.getElementById('prompt-modal');
            if (!modal) {
                resolve(window.prompt(message || title, defaultValue));
                return;
            }
            const titleEl = document.getElementById('prompt-modal-title');
            const msgEl = document.getElementById('prompt-modal-message');
            const inputEl = document.getElementById('prompt-modal-input');
            const okBtn = document.getElementById('prompt-modal-ok');
            const cancelBtn = document.getElementById('prompt-modal-cancel');
            const closeBtn = document.getElementById('prompt-modal-close');

            titleEl.textContent = title;
            msgEl.textContent = message;
            msgEl.style.display = message ? 'block' : 'none';
            inputEl.value = defaultValue;
            inputEl.placeholder = placeholder;
            okBtn.textContent = confirmText;
            cancelBtn.textContent = cancelText;

            const cleanup = (result) => {
                modal.style.display = 'none';
                okBtn.removeEventListener('click', onOk);
                cancelBtn.removeEventListener('click', onCancel);
                closeBtn.removeEventListener('click', onCancel);
                modal.removeEventListener('click', onBackdrop);
                inputEl.removeEventListener('keydown', onKey);
                resolve(result);
            };

            const onOk = () => cleanup(inputEl.value);
            const onCancel = () => cleanup(null);
            const onBackdrop = (e) => { if (e.target === modal) cleanup(null); };
            const onKey = (e) => {
                if (e.key === 'Enter') { e.preventDefault(); onOk(); }
                else if (e.key === 'Escape') { cleanup(null); }
            };

            okBtn.addEventListener('click', onOk);
            cancelBtn.addEventListener('click', onCancel);
            closeBtn.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
            inputEl.addEventListener('keydown', onKey);

            modal.style.display = 'block';
            inputEl.focus();
            inputEl.select();
        });
    };

    document.addEventListener('DOMContentLoaded', function () {
        // --- Toggle de tema claro / oscuro ---
        const themeToggleBtn = document.getElementById('theme-toggle-btn');
        function syncThemeIcon() {
            if (!themeToggleBtn) return;
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const icon = themeToggleBtn.querySelector('i');
            if (icon) {
                icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
            }
            themeToggleBtn.title = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
        }
        syncThemeIcon();

        if (themeToggleBtn) {
            themeToggleBtn.addEventListener('click', () => {
                const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                const nextTheme = isDark ? 'light' : 'dark';
                document.documentElement.setAttribute('data-theme', nextTheme);
                localStorage.setItem('rfm_theme', nextTheme);
                syncThemeIcon();
            });
        }

        // --- Pestañas principales ---
        const tabButtons = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');
        tabButtons.forEach((button) => {
            button.addEventListener('click', () => {
                tabButtons.forEach((btn) => btn.classList.remove('active'));
                tabContents.forEach((content) => content.classList.remove('active'));
                button.classList.add('active');
                const targetTab = document.getElementById(button.getAttribute('data-tab'));
                if (targetTab) targetTab.classList.add('active');
            });
        });

        // --- Modales de Crear Carpeta y Subir Archivos/Carpeta ---
        const createFolderModal = document.getElementById('create-folder-modal');
        const openCreateFolderBtn = document.getElementById('open-create-folder-btn');
        const closeCreateFolderBtns = document.querySelectorAll('.close-create-folder-modal');

        if (openCreateFolderBtn && createFolderModal) {
            openCreateFolderBtn.addEventListener('click', () => {
                createFolderModal.style.display = 'block';
                const input = document.getElementById('new_folder_name_input');
                if (input) setTimeout(() => input.focus(), 50);
            });
            closeCreateFolderBtns.forEach((btn) =>
                btn.addEventListener('click', () => { createFolderModal.style.display = 'none'; })
            );
            createFolderModal.addEventListener('click', (e) => {
                if (e.target === createFolderModal) createFolderModal.style.display = 'none';
            });
        }

        const uploadModal = document.getElementById('upload-modal');
        const openUploadFilesBtn = document.getElementById('open-upload-files-btn');
        const closeUploadModalBtns = document.querySelectorAll('.close-upload-modal');
        const uploadSubtabBtns = document.querySelectorAll('.modal-subtab-btn[data-upload-pane]');

        function switchUploadPane(paneId) {
            uploadSubtabBtns.forEach((b) => b.classList.toggle('active', b.dataset.uploadPane === paneId));
            document.querySelectorAll('.upload-pane').forEach((pane) => {
                pane.style.display = pane.id === paneId ? 'block' : 'none';
            });
        }

        uploadSubtabBtns.forEach((btn) => {
            btn.addEventListener('click', () => switchUploadPane(btn.dataset.uploadPane));
        });

        if (openUploadFilesBtn && uploadModal) {
            openUploadFilesBtn.addEventListener('click', () => {
                switchUploadPane('upload-pane-files');
                uploadModal.style.display = 'block';
            });
            closeUploadModalBtns.forEach((btn) =>
                btn.addEventListener('click', () => { uploadModal.style.display = 'none'; })
            );
            uploadModal.addEventListener('click', (e) => {
                if (e.target === uploadModal) uploadModal.style.display = 'none';
            });
        }

        // --- Feedback visual de inputs de archivo ---
        function setupFileInputFeedback(inputId, isFolderInput) {
            const fileInput = document.getElementById(inputId);
            const wrapper = fileInput ? fileInput.closest('.custom-file-input-wrapper') : null;
            if (!wrapper) return;
            const fileChosenTextSpan = wrapper.querySelector('.custom-file-label .file-chosen-text');
            if (fileInput && fileChosenTextSpan) {
                fileInput.addEventListener('change', function () {
                    if (this.files.length > 0) {
                        if (isFolderInput) {
                            const firstFile = this.files[0];
                            const directoryName = firstFile.webkitRelativePath
                                ? firstFile.webkitRelativePath.split('/')[0]
                                : 'Carpeta';
                            fileChosenTextSpan.textContent = `Carpeta: ${directoryName} (${this.files.length} archivos)`;
                        } else {
                            fileChosenTextSpan.textContent =
                                this.files.length > 1
                                    ? `${this.files.length} archivos seleccionados`
                                    : this.files[0].name;
                        }
                    } else {
                        fileChosenTextSpan.textContent = isFolderInput
                            ? 'Selecciona una carpeta...'
                            : 'Arrastra archivos aquí o haz clic para seleccionar...';
                    }
                });
            }
        }
        setupFileInputFeedback('files-upload-input-files', false);
        setupFileInputFeedback('files-upload-input-folder', true);
        setupFileInputFeedback('torrent_file', false);

        // --- Auto-cierre suave de mensajes flash ---
        document.querySelectorAll('.flash-messages-container .alert').forEach((alertEl) => {
            setTimeout(() => {
                alertEl.style.transition = 'opacity 0.4s ease';
                alertEl.style.opacity = '0';
                setTimeout(() => alertEl.remove(), 420);
            }, 5500);
        });
    });
})();
