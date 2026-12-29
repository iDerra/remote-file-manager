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
                        smartExtraEl.textContent = extraLines.length
                            ? extraLines.join(' · ')
                            : 'Autodiagnóstico S.M.A.R.T. (ideal < 50 °C).';
                    }

                    // Estado de la Raspberry Pi
                    const piSection = document.getElementById('pi-status-section');
                    if (piSection && data.pi) {
                        const pi = data.pi;
                        piSection.style.display = 'block';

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
