/* ==========================================================================
   VÍDEO Y ACCIONES DE FILA: Miniaturas, reproductor HTML5, renombrar y tamaño
   ========================================================================== */
document.addEventListener('DOMContentLoaded', function () {
    // --- Calcular tamaño de carpeta bajo demanda ---
    function calculateFolderSize(path, btnElement) {
        const originalHtml = btnElement.innerHTML;
        btnElement.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        btnElement.disabled = true;

        fetch('/api/item-info', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
            body: JSON.stringify({ path: path }),
        })
            .then((response) => response.json())
            .then((data) => {
                if (data.success) {
                    const bytes = data.size;
                    let sizeStr = bytes + ' B';
                    if (bytes >= 1073741824) sizeStr = (bytes / 1073741824).toFixed(2) + ' GB';
                    else if (bytes >= 1048576) sizeStr = (bytes / 1048576).toFixed(2) + ' MB';
                    else if (bytes >= 1024) sizeStr = (bytes / 1024).toFixed(2) + ' KB';

                    const td = btnElement.parentElement;
                    td.textContent = '';
                    const span = document.createElement('span');
                    span.className = 'size';
                    span.style.fontWeight = '600';
                    span.textContent = sizeStr;
                    const br = document.createElement('br');
                    const small = document.createElement('small');
                    small.className = 'text-muted-sm';
                    small.textContent = `${data.file_count} archivos`;
                    td.appendChild(span);
                    td.appendChild(br);
                    td.appendChild(small);
                } else {
                    btnElement.innerHTML = originalHtml;
                    btnElement.disabled = false;
                    showToast('Error: ' + data.message, 'danger');
                }
            })
            .catch(() => {
                btnElement.innerHTML = originalHtml;
                btnElement.disabled = false;
                showToast('Error de red al calcular el tamaño.', 'danger');
            });
    }

    document.querySelectorAll('.calc-folder-size-btn').forEach((btn) => {
        btn.addEventListener('click', () => calculateFolderSize(btn.dataset.idPath, btn));
    });

    // --- Confirmación de borrado individual ---
    document.querySelectorAll('.delete-item-form').forEach((form) => {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const itemName = form.dataset.itemName || 'este elemento';
            const ok = await showConfirmModal({
                title: 'Enviar a la papelera',
                message: `¿Mover "${itemName}" a la papelera de reciclaje? Podrás restaurarlo después si cambias de opinión.`,
                confirmText: 'Enviar a la papelera',
                danger: true,
            });
            if (ok) form.submit();
        });
    });

    // --- Renombrar archivo/carpeta ---
    document.querySelectorAll('.rename-item-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const itemPath = btn.dataset.itemPath;
            const currentName = btn.dataset.itemName || '';
            const newName = await showPromptModal({
                title: 'Renombrar elemento',
                message: `Introduce el nuevo nombre para "${currentName}":`,
                defaultValue: currentName,
                confirmText: 'Renombrar',
            });
            if (!newName || newName.trim() === '' || newName.trim() === currentName) return;

            fetch('/api/rename_item', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
                body: JSON.stringify({ path: itemPath, new_name: newName.trim() }),
            })
                .then((res) => res.json())
                .then((data) => {
                    if (data.success) {
                        window.location.reload();
                    } else {
                        showToast('Error al renombrar: ' + data.message, 'danger');
                    }
                })
                .catch(() => showToast('Error de red al renombrar.', 'danger'));
        });
    });

    // --- Vídeos: progreso en localStorage y reproductor ---
    function getVideoData(idPath) {
        const data = localStorage.getItem('video_data_' + idPath);
        return data ? JSON.parse(data) : { currentTime: 0, watched: false, duration: 0 };
    }
    function saveVideoData(idPath, data) {
        localStorage.setItem('video_data_' + idPath, JSON.stringify(data));
    }
    function formatTime(seconds) {
        if (isNaN(seconds)) return '00:00';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    function renderVideoStatus(el, watched) {
        if (!el) return;
        el.textContent = '';
        const span = document.createElement('span');
        span.className = watched ? 'badge badge-success' : 'badge badge-neutral';
        span.textContent = watched ? 'Visto' : 'No visto';
        el.appendChild(span);
    }

    function toggleVideoDetails(index, idPath, streamUrl) {
        const detailsRow = document.getElementById('video-details-' + index);
        if (!detailsRow) return;

        if (detailsRow.style.display === 'none') {
            detailsRow.style.display = 'table-row';
            const data = getVideoData(idPath);
            renderVideoStatus(document.getElementById('video-status-' + index), data.watched);
            document.getElementById('video-progress-' + index).innerText = formatTime(data.currentTime);
            if (data.duration > 0) {
                document.getElementById('video-duration-' + index).innerText = formatTime(data.duration);
            }

            const canvas = document.getElementById('video-canvas-' + index);
            if (!canvas || canvas.getAttribute('data-loaded') === 'true') return;

            const video = document.createElement('video');
            video.src = streamUrl;
            video.crossOrigin = 'anonymous';
            video.preload = 'metadata';
            video.muted = true;

            video.addEventListener('loadedmetadata', function () {
                if (!data.duration) {
                    data.duration = video.duration;
                    saveVideoData(idPath, data);
                    document.getElementById('video-duration-' + index).innerText = formatTime(video.duration);
                }
                let targetTime = data.currentTime;
                if (targetTime <= 0 || targetTime >= video.duration - 2) {
                    targetTime = Math.min(60, video.duration / 2);
                }
                video.currentTime = targetTime;
            });
            video.addEventListener('seeked', function () {
                const ctx = canvas.getContext('2d');
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                canvas.setAttribute('data-loaded', 'true');
                video.removeAttribute('src');
                video.load();
            });
        } else {
            detailsRow.style.display = 'none';
        }
    }

    let currentPlayingVideoPath = null;
    let currentPlayingIndex = null;
    const mainPlayer = document.getElementById('main-video-player');

    function openVideoPlayer(streamUrl, idPath, title) {
        const modal = document.getElementById('video-player-modal');
        const titleSpan = document.getElementById('video-modal-title');
        if (!modal || !mainPlayer) return;

        currentPlayingVideoPath = idPath;
        currentPlayingIndex = null;
        document.querySelectorAll('.video-details-row').forEach((row) => {
            if (row.dataset.idPath === idPath) {
                currentPlayingIndex = row.id.replace('video-details-', '');
            }
        });

        titleSpan.innerText = title;
        mainPlayer.innerHTML = 'Tu navegador no soporta la reproducción HTML5.';
        mainPlayer.src = streamUrl;

        fetch(`/api/video_subtitles/${idPath}`)
            .then((response) => response.json())
            .then((data) => {
                if (data.success && data.subtitles.length > 0) {
                    data.subtitles.forEach((sub) => {
                        const track = document.createElement('track');
                        track.kind = 'subtitles';
                        track.label = sub.label;
                        track.srclang = sub.language;
                        track.src = `/stream_subtitle/${idPath}/${sub.index}`;
                        mainPlayer.appendChild(track);
                    });
                }
            })
            .catch(() => {});

        const data = getVideoData(idPath);
        if (data.currentTime > 0 && !data.watched) {
            mainPlayer.currentTime = data.currentTime;
        }
        modal.style.display = 'block';
        mainPlayer.play().catch(() => {});
    }

    function closeVideoPlayer() {
        const modal = document.getElementById('video-player-modal');
        if (!modal || !mainPlayer) return;

        if (currentPlayingVideoPath && mainPlayer.duration) {
            const data = {
                currentTime: mainPlayer.currentTime,
                duration: mainPlayer.duration,
                watched: mainPlayer.currentTime / mainPlayer.duration > 0.9,
            };
            saveVideoData(currentPlayingVideoPath, data);
            if (currentPlayingIndex) {
                renderVideoStatus(document.getElementById('video-status-' + currentPlayingIndex), data.watched);
                const progressEl = document.getElementById('video-progress-' + currentPlayingIndex);
                if (progressEl) progressEl.innerText = formatTime(data.currentTime);
            }
        }
        mainPlayer.pause();
        mainPlayer.removeAttribute('src');
        mainPlayer.load();
        modal.style.display = 'none';
        currentPlayingVideoPath = null;
        currentPlayingIndex = null;
    }

    if (mainPlayer) {
        mainPlayer.addEventListener('timeupdate', function (e) {
            if (!currentPlayingVideoPath) return;
            const player = e.target;
            if (player.duration && Math.floor(player.currentTime) % 2 === 0) {
                saveVideoData(currentPlayingVideoPath, {
                    currentTime: player.currentTime,
                    duration: player.duration,
                    watched: player.currentTime / player.duration > 0.9,
                });
            }
        });
    }

    const closeVideoBtn = document.getElementById('close-video-player-btn');
    if (closeVideoBtn) closeVideoBtn.addEventListener('click', closeVideoPlayer);
    window.addEventListener('click', function (event) {
        const modal = document.getElementById('video-player-modal');
        if (event.target === modal) closeVideoPlayer();
    });

    document.querySelectorAll('.video-toggle-link').forEach((link) => {
        link.addEventListener('click', () => {
            toggleVideoDetails(link.dataset.index, link.dataset.idPath, link.dataset.streamUrl);
        });
    });

    document.querySelectorAll('.video-thumbnail, .video-play-btn').forEach((el) => {
        el.addEventListener('click', () => {
            openVideoPlayer(el.dataset.streamUrl, el.dataset.idPath, el.dataset.title);
        });
    });
});
