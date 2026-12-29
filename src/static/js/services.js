/* ==========================================================================
   SERVICIOS: Control y estado de MiniDLNA
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function () {
    window.controlDLNA = function (action) {
        const badge = document.getElementById('dlna-status-badge');
        if (badge) {
            badge.className = 'badge badge-warning';
            badge.textContent = 'Procesando...';
        }
        fetch(`/api/services/minidlna/${action}`, {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() },
        })
            .then((response) => response.json())
            .then((data) => {
                if (data.success) {
                    showToast(data.message || 'Acción ejecutada correctamente.', 'success');
                } else {
                    showToast('Error: ' + data.message, 'danger');
                }
                checkDLNAStatus();
            })
            .catch(() => {
                showToast('Error de conexión con el servidor.', 'danger');
                checkDLNAStatus();
            });
    };

    window.checkDLNAStatus = function () {
        const tabEl = document.getElementById('tab-services');
        if (!tabEl || !tabEl.classList.contains('active')) return;
        fetch('/api/services/minidlna/status', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() },
        })
            .then((response) => response.json())
            .then((data) => {
                const badge = document.getElementById('dlna-status-badge');
                const countsEl = document.getElementById('dlna-media-counts');
                if (!badge) return;

                badge.textContent = '';
                const dot = document.createElement('span');

                if (data.success && data.active) {
                    badge.className = 'badge badge-success';
                    dot.className = 'status-dot online';
                    badge.appendChild(dot);
                    badge.appendChild(document.createTextNode(' Activo'));

                    if (countsEl) {
                        countsEl.textContent = '';
                        if (data.media_counts) {
                            const items = [
                                { key: 'video', label: 'Vídeos', icon: 'fa-film' },
                                { key: 'audio', label: 'Audio', icon: 'fa-music' },
                                { key: 'images', label: 'Imágenes', icon: 'fa-image' },
                            ];
                            items.forEach(({ key, label, icon }) => {
                                if (data.media_counts[key] !== undefined) {
                                    const pill = document.createElement('span');
                                    pill.className = 'badge badge-neutral';
                                    const i = document.createElement('i');
                                    i.className = `fas ${icon}`;
                                    pill.appendChild(i);
                                    pill.appendChild(document.createTextNode(` ${label}: ${data.media_counts[key]}`));
                                    countsEl.appendChild(pill);
                                }
                            });
                        }
                    }
                } else {
                    badge.className = 'badge badge-danger';
                    dot.className = 'status-dot offline';
                    badge.appendChild(dot);
                    badge.appendChild(document.createTextNode(' Detenido'));
                    if (countsEl) countsEl.textContent = '';
                }
            });
    };

    const servicesTabBtn = document.querySelector('[data-tab="tab-services"]');
    if (servicesTabBtn) servicesTabBtn.addEventListener('click', checkDLNAStatus);

    // Visor rápido de logs de MiniDLNA
    const toggleLogsBtn = document.getElementById('toggle-dlna-logs-btn');
    const refreshLogsBtn = document.getElementById('refresh-dlna-logs-btn');
    const logsWrapper = document.getElementById('dlna-logs-wrapper');
    const logsBox = document.getElementById('dlna-logs-box');
    const logsSource = document.getElementById('dlna-logs-source');

    function fetchDlnaLogs() {
        if (!logsBox) return;
        logsBox.textContent = 'Cargando logs...';
        fetch('/api/services/minidlna/logs')
            .then((r) => r.json())
            .then((data) => {
                if (data.success) {
                    if (logsSource) logsSource.textContent = `Fuente: ${data.source} (últimas 60 líneas)`;
                    logsBox.textContent = data.logs || '(Sin entradas recientes)';
                    logsBox.scrollTop = logsBox.scrollHeight;
                } else {
                    logsBox.textContent = data.message || 'No se pudieron leer los logs.';
                }
            })
            .catch(() => {
                logsBox.textContent = 'Error de red al consultar los logs.';
            });
    }

    if (toggleLogsBtn && logsWrapper) {
        toggleLogsBtn.addEventListener('click', () => {
            const isHidden = logsWrapper.style.display === 'none';
            logsWrapper.style.display = isHidden ? 'block' : 'none';
            if (isHidden) fetchDlnaLogs();
        });
    }
    if (refreshLogsBtn) {
        refreshLogsBtn.addEventListener('click', fetchDlnaLogs);
    }
});
