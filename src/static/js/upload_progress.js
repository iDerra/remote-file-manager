document.addEventListener('DOMContentLoaded', function() {
    const uploadFilesForm = document.getElementById('upload-files-form');
    const uploadFolderForm = document.getElementById('upload-folder-form');

    const filesInputForFiles = document.getElementById('files-upload-input-files');
    const filesInputForFolder = document.getElementById('files-upload-input-folder');

    const progressContainer = document.getElementById('upload-progress-container');
    const progressArea = document.getElementById('upload-progress-area');
    const progressBar = document.getElementById('progress-bar');
    const fileCountText = document.getElementById('file-count-text');
    const uploadStatusText = document.getElementById('upload-status-text');
    const individualFileStatusList = document.getElementById('individual-file-status');
    const cancelUploadBtn = document.getElementById('cancel-upload-btn');

    // Chunks de 8 MB: equilibrio óptimo para Raspberry Pi 4 (evita picos de RAM y desgaste de microSD)
    const CHUNK_SIZE = 8 * 1024 * 1024;

    let activeXhr = null;
    let uploadCancelled = false;

    function formatSpeed(bytesPerSecond) {
        if (!isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0 B/s';
        if (bytesPerSecond >= 1048576) return (bytesPerSecond / 1048576).toFixed(2) + ' MB/s';
        if (bytesPerSecond >= 1024) return (bytesPerSecond / 1024).toFixed(2) + ' KB/s';
        return bytesPerSecond.toFixed(0) + ' B/s';
    }

    function setUploadStatus(fileName, percent, speedBytesPerSec) {
        if (!uploadStatusText) return;
        uploadStatusText.textContent = '';
        uploadStatusText.appendChild(document.createTextNode('Subiendo '));
        const strongName = document.createElement('strong');
        strongName.textContent = fileName;
        uploadStatusText.appendChild(strongName);
        uploadStatusText.appendChild(document.createTextNode(`: ${percent.toFixed(0)}% `));
        if (speedBytesPerSec > 0) {
            const speedSpan = document.createElement('span');
            speedSpan.style.color = '#0d6efd';
            speedSpan.style.marginLeft = '10px';
            const speedIcon = document.createElement('i');
            speedIcon.className = 'fas fa-tachometer-alt';
            speedSpan.appendChild(speedIcon);
            speedSpan.appendChild(document.createTextNode(' ' + formatSpeed(speedBytesPerSec)));
            uploadStatusText.appendChild(speedSpan);
        }
    }

    function appendFileStatus(text, color) {
        if (!individualFileStatusList) return;
        const li = document.createElement('li');
        li.style.color = color || 'inherit';
        li.textContent = text;
        individualFileStatusList.appendChild(li);
    }

    if (cancelUploadBtn) {
        cancelUploadBtn.addEventListener('click', function() {
            uploadCancelled = true;
            if (activeXhr) {
                activeXhr.abort();
                activeXhr = null;
            }
            cancelUploadBtn.style.display = 'none';
            if (uploadStatusText) {
                uploadStatusText.textContent = 'Subida cancelada por el usuario.';
            }
            appendFileStatus('Subida cancelada. Puedes limpiar archivos .part en Info del Disco si quedó alguno incompleto.', '#b45309');
        });
    }

    // Drag & Drop sobre la zona de subida de archivos
    const filesDropLabel = uploadFilesForm ? uploadFilesForm.querySelector('.custom-file-label') : null;
    if (filesDropLabel && filesInputForFiles) {
        ['dragenter', 'dragover'].forEach(evtName => {
            filesDropLabel.addEventListener(evtName, function(e) {
                e.preventDefault();
                e.stopPropagation();
                filesDropLabel.classList.add('drag-active');
            });
        });
        ['dragleave', 'drop'].forEach(evtName => {
            filesDropLabel.addEventListener(evtName, function(e) {
                e.preventDefault();
                e.stopPropagation();
                filesDropLabel.classList.remove('drag-active');
            });
        });
        filesDropLabel.addEventListener('drop', function(e) {
            const droppedFiles = e.dataTransfer ? e.dataTransfer.files : null;
            if (droppedFiles && droppedFiles.length > 0) {
                const dt = new DataTransfer();
                for (let i = 0; i < droppedFiles.length; i++) {
                    dt.items.add(droppedFiles[i]);
                }
                filesInputForFiles.files = dt.files;
                filesInputForFiles.dispatchEvent(new Event('change'));
            }
        });
    }

    function initializeUploadProcess(event, fileInputElement) {
        event.preventDefault();

        const files = fileInputElement.files;
        if (files.length === 0) {
            if (typeof showToast === 'function') {
                showToast('Selecciona al menos un archivo o carpeta para subir.', 'warning');
            } else {
                alert('Por favor, selecciona al menos un archivo o carpeta para subir.');
            }
            return;
        }

        // Cerrar modal de subida para mostrar el panel de progreso en vivo
        const uploadModal = document.getElementById('upload-modal');
        if (uploadModal) uploadModal.style.display = 'none';

        uploadCancelled = false;
        activeXhr = null;

        if (progressContainer) progressContainer.style.display = 'block';
        if (progressArea) progressArea.style.display = 'block';
        if (cancelUploadBtn) cancelUploadBtn.style.display = 'inline-flex';

        if (progressBar) {
            progressBar.style.width = '0%';
            progressBar.textContent = '0%';
        }
        if (uploadStatusText) uploadStatusText.textContent = 'Iniciando subida...';
        if (fileCountText) fileCountText.textContent = `Procesando 0 de ${files.length} archivo(s)...`;
        if (individualFileStatusList) individualFileStatusList.textContent = '';

        let processedFilesCount = 0;
        let successfulUploadsCount = 0;
        const totalFiles = files.length;
        const formActionUrl = event.target.action;

        let totalBatchBytes = 0;
        for (let i = 0; i < files.length; i++) {
            totalBatchBytes += files[i].size;
        }
        let completedBatchBytes = 0;

        function updateOverallBar(currentFileLoadedBytes) {
            if (!progressBar) return;
            let pct = 0;
            if (totalBatchBytes > 0) {
                pct = Math.min(100, ((completedBatchBytes + currentFileLoadedBytes) / totalBatchBytes) * 100);
            } else {
                pct = (processedFilesCount / totalFiles) * 100;
            }
            progressBar.style.width = pct.toFixed(0) + '%';
            progressBar.textContent = pct.toFixed(0) + '%';
        }

        function uploadSingleFileFromList(index) {
            if (uploadCancelled) return;

            if (index >= totalFiles) {
                activeXhr = null;
                if (cancelUploadBtn) cancelUploadBtn.style.display = 'none';
                if (uploadStatusText) uploadStatusText.textContent = 'Todos los archivos procesados.';
                if (progressBar) {
                    progressBar.style.width = '100%';
                    progressBar.textContent = '100%';
                }
                if (fileCountText) {
                    fileCountText.textContent = `Procesados ${processedFilesCount} de ${totalFiles} archivo(s). Subidos con éxito: ${successfulUploadsCount}.`;
                }
                setTimeout(() => { window.location.reload(); }, 1800);
                return;
            }

            const currentFile = files[index];
            const totalChunks = Math.max(1, Math.ceil(currentFile.size / CHUNK_SIZE));
            const currentFileNameForDisplay = currentFile.webkitRelativePath || currentFile.name;

            let currentChunk = 0;
            const fileStartTime = Date.now();

            function uploadChunk() {
                if (uploadCancelled) return;

                const start = currentChunk * CHUNK_SIZE;
                const end = Math.min(start + CHUNK_SIZE, currentFile.size);
                const chunk = currentFile.slice(start, end);

                const formData = new FormData();
                formData.append('files_to_upload', chunk, currentFile.name);
                formData.append('relative_path', currentFileNameForDisplay);

                if (totalChunks > 1) {
                    formData.append('chunk_index', currentChunk);
                    formData.append('total_chunks', totalChunks);
                    formData.append('chunk_size', CHUNK_SIZE);
                }

                const xhr = new XMLHttpRequest();
                activeXhr = xhr;
                xhr.open('POST', formActionUrl, true);
                xhr.setRequestHeader('X-CSRF-Token', getCsrfToken());

                xhr.upload.onprogress = function(e) {
                    if (uploadCancelled || !e.lengthComputable) return;
                    const loadedInFile = Math.min(currentFile.size, start + e.loaded);
                    const elapsedSec = Math.max(0.1, (Date.now() - fileStartTime) / 1000);
                    const speed = loadedInFile / elapsedSec;
                    const filePct = currentFile.size > 0 ? (loadedInFile / currentFile.size) * 100 : 100;
                    setUploadStatus(currentFileNameForDisplay, filePct, speed);
                    updateOverallBar(loadedInFile);
                };

                xhr.onload = function() {
                    if (uploadCancelled) return;
                    if (xhr.status === 200 || xhr.status === 201 || xhr.status === 206) {
                        try {
                            const response = JSON.parse(xhr.responseText);
                            if (response.success) {
                                if (xhr.status === 206) {
                                    currentChunk++;
                                    uploadChunk();
                                } else {
                                    successfulUploadsCount++;
                                    finishFileUpload(index, currentFile.size, `${currentFileNameForDisplay}: ${response.message}`, 'green');
                                }
                            } else {
                                finishFileUpload(index, currentFile.size, `${currentFileNameForDisplay}: ${response.message}`, 'red');
                            }
                        } catch (e) {
                            finishFileUpload(index, currentFile.size, `${currentFileNameForDisplay}: Error al procesar respuesta (${e.message})`, 'red');
                        }
                    } else {
                        let serverErrorMsg = `Error de subida (HTTP ${xhr.status})`;
                        try {
                            const errResponse = JSON.parse(xhr.responseText);
                            if (errResponse && errResponse.message) serverErrorMsg = errResponse.message;
                        } catch (e) {}
                        finishFileUpload(index, currentFile.size, `${currentFileNameForDisplay}: ${serverErrorMsg}`, 'red');
                    }
                };

                xhr.onerror = function() {
                    if (uploadCancelled) return;
                    finishFileUpload(index, currentFile.size, `${currentFileNameForDisplay}: Error de red o conexión.`, 'red');
                };

                xhr.send(formData);
            }

            if (uploadStatusText) uploadStatusText.textContent = `Iniciando: ${currentFileNameForDisplay}...`;
            uploadChunk();
        }

        function finishFileUpload(index, fileSize, statusMessageText, color) {
            processedFilesCount++;
            completedBatchBytes += fileSize;
            appendFileStatus(statusMessageText, color);
            updateOverallBar(0);
            if (fileCountText) fileCountText.textContent = `Procesados ${processedFilesCount} de ${totalFiles} archivo(s)...`;
            uploadSingleFileFromList(index + 1);
        }

        uploadSingleFileFromList(0);
    }

    if (uploadFilesForm && filesInputForFiles) {
        uploadFilesForm.addEventListener('submit', function(event) {
            initializeUploadProcess(event, filesInputForFiles);
        });
    }
    if (uploadFolderForm && filesInputForFolder) {
        uploadFolderForm.addEventListener('submit', function(event) {
            initializeUploadProcess(event, filesInputForFolder);
        });
    }
});
