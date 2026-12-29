document.addEventListener('DOMContentLoaded', function () {
    const moveItemModal = document.getElementById('move-item-modal');
    const modalCloseBtn = moveItemModal ? moveItemModal.querySelector('.modal-close-btn') : null;
    const modalItemNameDisplay = moveItemModal ? document.getElementById('modal-item-name-display') : null;
    const modalFolderListContainer = moveItemModal ? document.getElementById('modal-folder-list-container') : null;
    const modalMoveConfirmBtn = moveItemModal ? document.getElementById('modal-move-confirm-btn') : null;
    const modalMoveCancelBtn = moveItemModal ? document.getElementById('modal-move-cancel-btn') : null;
    const openMoveModalButtons = document.querySelectorAll('.open-move-modal-btn');

    let itemsToProcessInModal = [];
    let selectedDestinationPathInModal = null;

    function updateModalConfirmButtonState() {
        if (!modalMoveConfirmBtn) return;
        modalMoveConfirmBtn.disabled = selectedDestinationPathInModal === null;
    }

    // Extrae la ruta de la carpeta padre para que el modal se abra allí
    function getParentPath(path) {
        const lastSlashIndex = path.lastIndexOf('/');
        if (lastSlashIndex === -1) return ''; // Raíz
        return path.substring(0, lastSlashIndex);
    }

    function openSingleItemMoveModal(itemPath, itemName) {
        if (!moveItemModal || !modalItemNameDisplay) return;
        itemsToProcessInModal = [itemPath];
        modalItemNameDisplay.textContent = `Item: ${itemName}`;
        
        let initialPath = getParentPath(itemPath);
        openModalSharedLogic(initialPath);
    }

    window.openMoveModalForItems = function(itemPathsList) {
        if (!moveItemModal || !modalItemNameDisplay) return;
        if (!itemPathsList || itemPathsList.length === 0) return;
        itemsToProcessInModal = itemPathsList;
        modalItemNameDisplay.textContent = `${itemPathsList.length} item(s) selected`;
        
        let initialPath = getParentPath(itemPathsList[0]);
        openModalSharedLogic(initialPath);
    }

    function openModalSharedLogic(initialPath) {
        selectedDestinationPathInModal = null;
        if (modalFolderListContainer) modalFolderListContainer.innerHTML = '<p class="loading-text">Cargando...</p>';
        if (moveItemModal) moveItemModal.style.display = 'block';
        
        loadFoldersLazy(initialPath);
    }

    function closeMoveItemModal() {
        if (!moveItemModal) return;
        moveItemModal.style.display = 'none';
        itemsToProcessInModal = [];
        selectedDestinationPathInModal = null;
    }

    function loadFoldersLazy(path) {
        if (!modalFolderListContainer) return;
        modalFolderListContainer.innerHTML = '<p class="loading-text"><i class="fas fa-spinner fa-spin"></i> Explorando...</p>';
        
        fetch('/api/folders-lazy', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': getCsrfToken()
            },
            body: JSON.stringify({ path: path })
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                modalFolderListContainer.innerHTML = `<p class="loading-text" style="color: red;">Error: ${data.error}</p>`;
                return;
            }
            
            // La carpeta que se visualiza se selecciona automáticamente como destino
            selectedDestinationPathInModal = data.current_path;
            updateModalConfirmButtonState();
            
            modalFolderListContainer.innerHTML = '';
            
            const pathHeader = document.createElement('div');
            pathHeader.style.padding = '10px';
            pathHeader.style.fontWeight = 'bold';
            pathHeader.style.backgroundColor = '#f8f9fa';
            pathHeader.style.borderBottom = '1px solid #dee2e6';
            pathHeader.style.marginBottom = '5px';
            const headerIcon = document.createElement('i');
            headerIcon.className = 'fas fa-bullseye';
            headerIcon.style.color = '#007bff';
            headerIcon.style.marginRight = '5px';
            pathHeader.appendChild(headerIcon);
            pathHeader.appendChild(document.createTextNode(' Destino: /' + data.current_path));
            modalFolderListContainer.appendChild(pathHeader);

            const ul = document.createElement('ul');
            ul.classList.add('top-level-folder-list');
            ul.style.listStyle = 'none';
            ul.style.padding = '0';
            ul.style.margin = '0';

            // Opción para ir a la carpeta anterior
            if (data.parent_path !== null) {
                const li = document.createElement('li');
                li.classList.add('folder-item');
                const wrapper = document.createElement('div');
                wrapper.className = 'folder-content-wrapper';
                wrapper.style.padding = '10px';
                wrapper.style.cursor = 'pointer';
                wrapper.style.borderBottom = '1px solid #e9ecef';
                const upIcon = document.createElement('i');
                upIcon.className = 'fas fa-level-up-alt folder-icon-tree';
                upIcon.style.marginRight = '8px';
                upIcon.style.color = '#6c757d';
                const upSpan = document.createElement('span');
                upSpan.className = 'folder-name font-weight-bold';
                upSpan.style.color = '#6c757d';
                upSpan.textContent = '.. (Carpeta anterior)';
                wrapper.appendChild(upIcon);
                wrapper.appendChild(upSpan);
                li.appendChild(wrapper);
                li.addEventListener('click', () => loadFoldersLazy(data.parent_path));
                ul.appendChild(li);
            }

            // Opciones de subcarpetas
            data.folders.forEach(folder => {
                const li = document.createElement('li');
                li.classList.add('folder-item');
                const wrapper = document.createElement('div');
                wrapper.className = 'folder-content-wrapper';
                wrapper.style.padding = '10px';
                wrapper.style.cursor = 'pointer';
                wrapper.style.borderBottom = '1px solid #e9ecef';
                const folderIcon = document.createElement('i');
                folderIcon.className = 'fas fa-folder folder-icon-tree';
                folderIcon.style.marginRight = '8px';
                folderIcon.style.color = '#FFD700';
                const nameSpan = document.createElement('span');
                nameSpan.className = 'folder-name';
                nameSpan.textContent = folder.name;
                wrapper.appendChild(folderIcon);
                wrapper.appendChild(nameSpan);
                li.appendChild(wrapper);
                li.addEventListener('click', () => loadFoldersLazy(folder.path));
                ul.appendChild(li);
            });

            if (data.folders.length === 0 && data.parent_path === null) {
               const li = document.createElement('li');
               li.innerHTML = '<div style="padding: 10px; color: #888;">Directorio vacío</div>';
               ul.appendChild(li);
            }

            modalFolderListContainer.appendChild(ul);
        })
        .catch(error => {
            modalFolderListContainer.innerHTML = `<p class="loading-text" style="color: red;">Error de red: ${error.message}</p>`;
        });
    }

    if (moveItemModal) {
        openMoveModalButtons.forEach(button => {
            button.addEventListener('click', function() {
                const itemPath = this.dataset.itemPath;
                const itemName = this.dataset.itemName;
                openSingleItemMoveModal(itemPath, itemName);
            });
        });

        if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeMoveItemModal);
        if (modalMoveCancelBtn) modalMoveCancelBtn.addEventListener('click', closeMoveItemModal);
        window.addEventListener('click', function(event) {
            if (event.target === moveItemModal) closeMoveItemModal();
        });

        if (modalMoveConfirmBtn) {
            modalMoveConfirmBtn.addEventListener('click', function() {
                if (itemsToProcessInModal.length === 0 || selectedDestinationPathInModal === null) {
                    alert('No items to move or no destination folder selected.');
                    return;
                }
                
                if (typeof moveMultipleItemsApiUrl === 'undefined') {
                    alert('Error: Move action URL not configured.'  );
                    return;
                }
                
                const payload = {
                    items_to_move: itemsToProcessInModal,
                    destination_path: selectedDestinationPathInModal
                };
                
                fetch(moveMultipleItemsApiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-Token': getCsrfToken()
                    },
                    body: JSON.stringify(payload)
                })
                .then(response => {
                    if (!response.ok) {
                        return response.json().then(errData => {
                            throw new Error(errData.message || `Server error: ${response.status}`);
                        }).catch(e => {
                            throw new Error(e.message || `Server error: ${response.status}`);
                        });
                    }
                    return response.json();
                })
                .then(data => {
                    closeMoveItemModal();
                    setTimeout(() => window.location.reload(), 200);
                })
                .catch(error => {
                    alert(`Error moving items: ${error.message}`);
                });
            });
        }
    }
});