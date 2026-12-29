/* ==========================================================================
   DISCO Y SISTEMA: Espacio, S.M.A.R.T., Raspberry Pi, limpieza y expulsión
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function () {
    const diskTabBtn = document.querySelector('[data-tab="tab-disk"]');
    let diskDataLoaded = false;

    function formatBytesToGB(bytes) {
        return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }

    function loadDiskInfo(forceReload = false) {
        if (diskDataLoaded && !forceReload) return;
        fetch('/api/disk-info')
            .then((response) => response.json())
            .then((data) => {
                const loadingEl = document.getElementById('disk-info-content');
                const dataEl = document.getElementById('disk-info-data');

                if (data.success) {
                    loadingEl.style.display = 'none';
                    dataEl.style.display = 'block';

                    document.getElementById('disk-total-text').textContent = formatBytesToGB(data.total);
                    document.getElementById('disk-used-text').textContent = `Usado: ${formatBytesToGB(data.used)}`;
                    document.getElementById('disk-free-text').textContent = `Libre: ${formatBytesToGB(data.free)}`;

                    const progressBar = document.getElementById('disk-progress-bar');
                    progressBar.style.width = data.percent + '%';
                    progressBar.textContent = data.percent + '%';
                    if (data.percent >= 90) {
                        progressBar.style.background = 'var(--danger)';
                    } else if (data.percent >= 75) {
                        progressBar.style.background = 'var(--warning)';
                    } else {
                        progressBar.style.background = 'linear-gradient(90deg, var(--primary), #6366f1)';
                    }

                    document.getElementById('hw-device').textContent = data.device;
                    document.getElementById('hw-fs').textContent = data.fs_type;
                    document.getElementById('hw-power').textContent = data.power_status;

                    const modelEl = document.getElementById('hw-model');
                    if (modelEl) {
                        modelEl.textContent =
                            data.model_name && data.model_name !== 'Desconocido' ? data.model_name : '';
                    }

                    const rwBadge = document.getElementById('hw-rw-status');
                    if (data.is_writable) {
                        rwBadge.className = 'badge badge-success';
                        rwBadge.textContent = 'Lectura / Escritura';
                    } else {
                        rwBadge.className = 'badge badge-danger';
                        rwBadge.textContent = 'Solo lectura';
                    }

                    const healthSpan = document.getElementById('hw-health');
                    if (data.health === 'Correcto') {
                        healthSpan.className = 'badge badge-success';
                        healthSpan.textContent = 'Correcto';
                    } else if (data.health === 'Riesgo de fallo') {
                        healthSpan.className = 'badge badge-danger';
                        healthSpan.textContent = 'Riesgo de fallo';
                    } else {
                        healthSpan.className = 'badge badge-neutral';
                        healthSpan.textContent = data.health;
                    }

                    const tempSpan = document.getElementById('hw-temp');
                    tempSpan.textContent = data.temperature;
                    const tempValue = parseInt(data.temperature, 10);
                    if (!isNaN(tempValue)) {
                        tempSpan.style.color =
                            tempValue < 40
                                ? 'var(--success-text)'
                                : tempValue < 50
                                ? 'var(--warning-text)'
                                : 'var(--danger-text)';
                    } else {
                        tempSpan.style.color = 'var(--text-muted)';
                    }

                    const smartExtraEl = document.getElementById('hw-smart-extra');
                    if (smartExtraEl) {
                        const extraLines = [];
                        if (data.power_on_hours !== null && data.power_on_hours !== undefined) {
                            const days = Math.floor(data.power_on_hours / 24);
                            extraLines.push(`Encendido: ${data.power_on_hours} h (${days} días)`);
                        }
                        if (data.reallocated_sectors !== null && data.reallocated_sectors !== undefined) {
                            extraLines.push(`Sectores reasignados: ${data.reallocated_sectors}`);
                        }
                        if (data.pending_sectors !== null && data.pending_sectors !== undefined) {
                            extraLines.push(`Pendientes: ${data.pending_sectors}`);
                        }
                        smartExtraEl.textContent = extraLines.length
                            ? extraLines.join(' · ')
                            : 'Autodiagnóstico S.M.A.R.T. (ideal < 50 °C).';
                    }

                    const cyclesEl = document.getElementById('hw-smart-cycles');
                    if (cyclesEl) {
                        const cycleParts = [];
                        if (data.start_stop_count !== null && data.start_stop_count !== undefined) {
                            cycleParts.push(`Arranques: ${data.start_stop_count}`);
                        }
                        if (data.load_cycle_count !== null && data.load_cycle_count !== undefined) {
                            cycleParts.push(`Ciclos cabezal: ${data.load_cycle_count}`);
                        }
                        cyclesEl.textContent = cycleParts.join(' · ');
                    }

                    // Estado de la Raspberry Pi
                    const piSection = document.getElementById('pi-status-section');
                    if (piSection && data.pi) {
                        const pi = data.pi;
                        piSection.style.display = 'block';

                        const throttleBadge = document.getElementById('pi-throttle-badge');
                        if (throttleBadge && pi.throttle_status) {
                            throttleBadge.style.display = 'inline-flex';
                            throttleBadge.className = pi.throttle_ok ? 'badge badge-success' : 'badge badge-warning';
                            throttleBadge.textContent = pi.throttle_status;
                        }

                        const cpuTempEl = document.getElementById('pi-cpu-temp');
                        if (cpuTempEl) {
                            if (pi.cpu_temp !== null && pi.cpu_temp !== undefined) {
                                cpuTempEl.textContent = `${pi.cpu_temp} °C`;
                                cpuTempEl.style.color =
                                    pi.cpu_temp >= 75
                                        ? 'var(--danger-text)'
                                        : pi.cpu_temp >= 60
                                        ? 'var(--warning-text)'
                                        : 'var(--success-text)';
                            } else {
                                cpuTempEl.textContent = 'N/A';
                            }
                        }

                        const loadEl = document.getElementById('pi-load');
                        if (loadEl) loadEl.textContent = pi.load_avg ? `Carga: ${pi.load_avg}` : '';

                        const uptimeEl = document.getElementById('pi-uptime');
                        if (uptimeEl && pi.uptime_seconds !== null && pi.uptime_seconds !== undefined) {
                            const d = Math.floor(pi.uptime_seconds / 86400);
                            const h = Math.floor((pi.uptime_seconds % 86400) / 3600);
                            const m = Math.floor((pi.uptime_seconds % 3600) / 60);
                            uptimeEl.textContent = `Activa: ${d > 0 ? d + 'd ' : ''}${h}h ${m}m`;
                        }

                        if (pi.ram_total && pi.ram_used !== null) {
                            const ramUsedMb = (pi.ram_used / (1024 * 1024)).toFixed(0);
                            const ramTotalMb = (pi.ram_total / (1024 * 1024)).toFixed(0);
                            document.getElementById('pi-ram-text').textContent = `${ramUsedMb} / ${ramTotalMb} MB (${pi.ram_percent}%)`;
                            const ramBar = document.getElementById('pi-ram-bar');
                            ramBar.style.width = pi.ram_percent + '%';
                            ramBar.textContent = pi.ram_percent + '%';
                            ramBar.style.background =
                                pi.ram_percent >= 85 ? 'var(--danger)' : pi.ram_percent >= 65 ? 'var(--warning)' : 'var(--primary)';
                        }

                        if (pi.sd_total && pi.sd_used !== null) {
                            document.getElementById('pi-sd-text').textContent = `${formatBytesToGB(pi.sd_used)} / ${formatBytesToGB(pi.sd_total)}`;
                            const sdBar = document.getElementById('pi-sd-bar');
                            sdBar.style.width = pi.sd_percent + '%';
                            sdBar.textContent = pi.sd_percent + '%';
                            sdBar.style.background =
                                pi.sd_percent >= 85 ? 'var(--danger)' : pi.sd_percent >= 70 ? 'var(--warning)' : 'var(--success)';
                        }
                    }

                    diskDataLoaded = true;
                } else {
                    loadingEl.textContent = '';
                    const p = document.createElement('p');
                    p.style.color = 'var(--danger-text)';
                    p.style.fontWeight = '600';
                    p.textContent = 'Error: ' + data.message;
                    loadingEl.appendChild(p);
                }
            })
            .catch(() => {
                const loadingEl = document.getElementById('disk-info-content');
                if (loadingEl) {
                    loadingEl.textContent = '';
                    const p = document.createElement('p');
                    p.style.color = 'var(--danger-text)';
                    p.style.fontWeight = '600';
                    p.textContent = 'Error de red al consultar el disco.';
                    loadingEl.appendChild(p);
                }
            });
    }

    window.refreshDiskInfo = function () {
        diskDataLoaded = false;
        loadDiskInfo(true);
    };

    if (diskTabBtn) {
        diskTabBtn.addEventListener('click', () => loadDiskInfo(false));
    }

    // --- Telemetría E/S en tiempo real (Disco MB/s + Red Mbps) ---
    let lastLiveSample = null;
    function pollLiveIoStats() {
        const diskTab = document.getElementById('tab-disk');
        if (document.hidden || !diskTab || !diskTab.classList.contains('active')) {
            lastLiveSample = null;
            return;
        }
        fetch('/api/system-live')
            .then((r) => r.json())
            .then((sample) => {
                if (!sample.success) return;
                if (lastLiveSample && sample.ts > lastLiveSample.ts) {
                    const dt = sample.ts - lastLiveSample.ts;
                    const readMBs = Math.max(0, sample.disk_read_bytes - lastLiveSample.disk_read_bytes) / (1024 * 1024) / dt;
                    const writeMBs = Math.max(0, sample.disk_write_bytes - lastLiveSample.disk_write_bytes) / (1024 * 1024) / dt;
                    const rxMbps = (Math.max(0, sample.net_rx_bytes - lastLiveSample.net_rx_bytes) * 8) / 1000000 / dt;
                    const txMbps = (Math.max(0, sample.net_tx_bytes - lastLiveSample.net_tx_bytes) * 8) / 1000000 / dt;

                    const diskIoEl = document.getElementById('live-disk-io');
                    const netIoEl = document.getElementById('live-net-io');
                    if (diskIoEl) diskIoEl.textContent = `Disco: ↓ ${readMBs.toFixed(2)} MB/s · ↑ ${writeMBs.toFixed(2)} MB/s`;
                    if (netIoEl) netIoEl.textContent = `Red: ↓ ${rxMbps.toFixed(2)} Mbps · ↑ ${txMbps.toFixed(2)} Mbps`;
                }
                if (sample.cpu_temp !== null && sample.cpu_temp !== undefined) {
                    const cpuTempEl = document.getElementById('pi-cpu-temp');
                    if (cpuTempEl) cpuTempEl.textContent = `${sample.cpu_temp} °C`;
                }
                lastLiveSample = sample;
            })
            .catch(() => {});
    }
    setInterval(pollLiveIoStats, 2500);

    // --- Test S.M.A.R.T. corto ---
    window.runSmartShortTest = async function () {
        const ok = await showConfirmModal({
            title: 'Iniciar test S.M.A.R.T. corto',
            message: 'Se lanzará un autodiagnóstico rápido en el disco externo (tarda unos 2 minutos en segundo plano). ¿Continuar?',
            confirmText: 'Iniciar test',
            danger: false,
        });
        if (!ok) return;

        const btn = document.getElementById('btn-smart-test');
        if (btn) btn.disabled = true;
        fetch('/api/disk-smart-test', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() },
        })
            .then((r) => r.json())
            .then((data) => {
                if (btn) btn.disabled = false;
                showToast(data.message, data.success ? 'success' : 'danger', 6000);
            })
            .catch(() => {
                if (btn) btn.disabled = false;
                showToast('Error de red al lanzar el test S.M.A.R.T.', 'danger');
            });
    };

    // --- Top 5 carpetas más pesadas ---
    const analyzeFoldersBtn = document.getElementById('btn-analyze-folders');
    const topFoldersContainer = document.getElementById('top-folders-container');
    if (analyzeFoldersBtn && topFoldersContainer) {
        analyzeFoldersBtn.addEventListener('click', () => {
            analyzeFoldersBtn.disabled = true;
            topFoldersContainer.innerHTML = '<p class="loading-text"><i class="fas fa-spinner fa-spin"></i> Calculando tamaños de carpetas...</p>';

            fetch('/api/disk-top-folders', {
                method: 'POST',
                headers: { 'X-CSRF-Token': getCsrfToken() },
            })
                .then((r) => r.json())
                .then((data) => {
                    analyzeFoldersBtn.disabled = false;
                    topFoldersContainer.textContent = '';
                    if (!data.success) {
                        topFoldersContainer.textContent = 'Error: ' + data.message;
                        return;
                    }
                    if (!data.folders || data.folders.length === 0) {
                        topFoldersContainer.textContent = 'No se encontraron carpetas en la raíz.';
                        return;
                    }
                    const maxSize = Math.max(1, data.folders[0].size);
                    data.folders.forEach((folder) => {
                        const row = document.createElement('div');
                        row.style.marginBottom = '12px';

                        const head = document.createElement('div');
                        head.style.display = 'flex';
                        head.style.justifyContent = 'space-between';
                        head.style.marginBottom = '4px';
                        head.style.fontSize = '0.88rem';

                        const nameSpan = document.createElement('span');
                        nameSpan.style.fontWeight = '600';
                        nameSpan.style.color = 'var(--text-primary)';
                        nameSpan.textContent = folder.name;

                        const sizeSpan = document.createElement('span');
                        sizeSpan.className = 'text-muted-sm';
                        sizeSpan.textContent = formatBytesToGB(folder.size);

                        head.appendChild(nameSpan);
                        head.appendChild(sizeSpan);

                        const barWrap = document.createElement('div');
                        barWrap.className = 'progress-bar-container';
                        barWrap.style.height = '10px';
                        const barFill = document.createElement('div');
                        barFill.className = 'progress-bar-fill';
                        barFill.style.width = Math.max(3, (folder.size / maxSize) * 100).toFixed(1) + '%';
                        barWrap.appendChild(barFill);

                        row.appendChild(head);
                        row.appendChild(barWrap);
                        topFoldersContainer.appendChild(row);
                    });
                })
                .catch(() => {
                    analyzeFoldersBtn.disabled = false;
                    topFoldersContainer.textContent = 'Error de red al analizar carpetas.';
                });
        });
    }

    window.safeEjectDisk = async function () {
        const ok = await showConfirmModal({
            title: 'Expulsar disco duro',
            message: '¿Estás seguro de que quieres desmontar el disco externo? La web dejará de ver los archivos hasta que vuelvas a conectarlo o montarlo.',
            confirmText: 'Expulsar con seguridad',
            danger: true,
        });
        if (!ok) return;

        const btn = document.getElementById('btn-eject-disk');
        const originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Desmontando...';
        btn.disabled = true;

        fetch('/api/unmount-disk', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() },
        })
            .then((response) => response.json())
            .then((data) => {
                if (data.success) {
                    showToast(data.message, 'success', 6000);
                    btn.innerHTML = '<i class="fas fa-check"></i> Expulsado';
                } else {
                    showToast(data.message, 'danger', 6000);
                    btn.innerHTML = originalHtml;
                    btn.disabled = false;
                }
            })
            .catch(() => {
                showToast('Error de red al intentar expulsar el disco.', 'danger');
                btn.innerHTML = originalHtml;
                btn.disabled = false;
            });
    };

    window.cleanOrphanParts = async function () {
        const ok = await showConfirmModal({
            title: 'Limpiar archivos temporales',
            message: '¿Buscar y eliminar subidas interrumpidas (.part) y ZIPs temporales huérfanos? Esto despertará el disco para analizarlo.',
            confirmText: 'Limpiar ahora',
            danger: false,
        });
        if (!ok) return;

        const btn = document.getElementById('btn-clean-parts');
        const originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Limpiando...';
        btn.disabled = true;

        fetch('/api/cleanup_orphan_parts', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrfToken() },
        })
            .then((response) => response.json())
            .then((data) => {
                showToast(data.message, data.success ? 'success' : 'danger', 5500);
                btn.innerHTML = originalHtml;
                btn.disabled = false;
                if (data.success && typeof window.refreshDiskInfo === 'function') {
                    window.refreshDiskInfo();
                }
            })
            .catch(() => {
                showToast('Error de red al limpiar archivos temporales.', 'danger');
                btn.innerHTML = originalHtml;
                btn.disabled = false;
            });
    };
});
