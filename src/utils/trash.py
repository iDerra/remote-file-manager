import json
import os
import shutil
import uuid
from datetime import datetime
from utils.utilsHandler import is_safe_path

TRASH_FOLDER_NAME = '.trash'
MANIFEST_FILENAME = '.manifest.json'


def _get_trash_dir(file_system_root):
    trash_dir = os.path.join(file_system_root, TRASH_FOLDER_NAME)
    os.makedirs(trash_dir, exist_ok=True)
    return trash_dir


def _get_manifest_path(file_system_root):
    return os.path.join(_get_trash_dir(file_system_root), MANIFEST_FILENAME)


def _load_manifest(file_system_root):
    manifest_path = _get_manifest_path(file_system_root)
    if not os.path.isfile(manifest_path):
        return []
    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_manifest(file_system_root, entries):
    manifest_path = _get_manifest_path(file_system_root)
    tmp_path = manifest_path + '.tmp'
    with open(tmp_path, 'w', encoding='utf-8') as f:
        json.dump(entries, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, manifest_path)


def _quick_size(abs_path):
    try:
        if os.path.isfile(abs_path):
            return os.path.getsize(abs_path)
    except OSError:
        pass
    return None


def move_to_trash(file_system_root, item_relative_path):
    """Mueve un archivo o carpeta a .trash y registra su origen en el manifiesto."""
    if not item_relative_path or item_relative_path == '__root__':
        return False, "El directorio raíz no puede ser eliminado."

    if not is_safe_path(file_system_root, item_relative_path):
        return False, "Error: Ruta inválida o no permitida."

    source_abs = os.path.join(file_system_root, item_relative_path)
    item_name = os.path.basename(item_relative_path.rstrip('/'))

    if not os.path.exists(source_abs):
        return False, f"El elemento '{item_name}' no se encontró."

    trash_dir = _get_trash_dir(file_system_root)
    entry_id = uuid.uuid4().hex[:12]
    trashed_name = f"{entry_id}_{item_name}"
    dest_abs = os.path.join(trash_dir, trashed_name)

    is_dir = os.path.isdir(source_abs)
    size_bytes = _quick_size(source_abs)

    try:
        shutil.move(source_abs, dest_abs)
    except Exception as e:
        return False, f"Error al mover '{item_name}' a la papelera: {str(e)}"

    entries = _load_manifest(file_system_root)
    entries.insert(0, {
        "id": entry_id,
        "original_name": item_name,
        "original_rel_path": item_relative_path.replace('\\', '/'),
        "trashed_name": trashed_name,
        "is_dir": is_dir,
        "size": size_bytes,
        "deleted_at": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    })
    _save_manifest(file_system_root, entries)
    return True, f"'{item_name}' enviado a la papelera."


def list_trash_items(file_system_root):
    """Lista los elementos actuales de la papelera, limpiando entradas huérfanas."""
    trash_dir = _get_trash_dir(file_system_root)
    entries = _load_manifest(file_system_root)
    valid_entries = []
    changed = False

    for entry in entries:
        trashed_path = os.path.join(trash_dir, entry.get('trashed_name', ''))
        if os.path.exists(trashed_path):
            valid_entries.append(entry)
        else:
            changed = True

    if changed:
        _save_manifest(file_system_root, valid_entries)

    return valid_entries


def restore_trash_item(file_system_root, entry_id):
    """Restaura un elemento desde la papelera a su ruta original."""
    trash_dir = _get_trash_dir(file_system_root)
    entries = _load_manifest(file_system_root)
    target_entry = next((e for e in entries if e.get('id') == entry_id), None)

    if not target_entry:
        return False, "Elemento no encontrado en la papelera."

    trashed_abs = os.path.join(trash_dir, target_entry['trashed_name'])
    if not os.path.exists(trashed_abs):
        entries = [e for e in entries if e.get('id') != entry_id]
        _save_manifest(file_system_root, entries)
        return False, "El archivo ya no existe en la papelera."

    orig_rel = target_entry.get('original_rel_path', target_entry['original_name'])
    if not is_safe_path(file_system_root, orig_rel):
        orig_rel = target_entry['original_name']

    dest_abs = os.path.join(file_system_root, orig_rel)
    os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

    # Evitar sobrescribir si ya existe un archivo con el mismo nombre
    if os.path.exists(dest_abs):
        base, ext = os.path.splitext(dest_abs)
        dest_abs = f"{base}_restaurado_{entry_id[:4]}{ext}"

    try:
        shutil.move(trashed_abs, dest_abs)
    except Exception as e:
        return False, f"Error al restaurar: {str(e)}"

    entries = [e for e in entries if e.get('id') != entry_id]
    _save_manifest(file_system_root, entries)
    return True, f"'{target_entry['original_name']}' restaurado correctamente."


def permanently_delete_trash_item(file_system_root, entry_id):
    """Elimina permanentemente un elemento de la papelera."""
    trash_dir = _get_trash_dir(file_system_root)
    entries = _load_manifest(file_system_root)
    target_entry = next((e for e in entries if e.get('id') == entry_id), None)

    if not target_entry:
        return False, "Elemento no encontrado en la papelera."

    trashed_abs = os.path.join(trash_dir, target_entry['trashed_name'])
    try:
        if os.path.isdir(trashed_abs):
            shutil.rmtree(trashed_abs)
        elif os.path.exists(trashed_abs):
            os.remove(trashed_abs)
    except Exception as e:
        return False, f"Error al eliminar permanentemente: {str(e)}"

    entries = [e for e in entries if e.get('id') != entry_id]
    _save_manifest(file_system_root, entries)
    return True, f"'{target_entry['original_name']}' eliminado permanentemente."


def empty_trash(file_system_root):
    """Vacía por completo la papelera de reciclaje."""
    trash_dir = _get_trash_dir(file_system_root)
    removed_count = 0
    try:
        for name in os.listdir(trash_dir):
            if name == MANIFEST_FILENAME:
                continue
            full_path = os.path.join(trash_dir, name)
            if os.path.isdir(full_path):
                shutil.rmtree(full_path)
            else:
                os.remove(full_path)
            removed_count += 1
        _save_manifest(file_system_root, [])
        return True, f"Papelera vaciada ({removed_count} elemento(s) eliminados permanentemente)."
    except Exception as e:
        return False, f"Error al vaciar la papelera: {str(e)}"
