from flask import Blueprint, request, jsonify, current_app
import os
from werkzeug.utils import secure_filename
from utils.utilsHandler import is_safe_path

try:
    import transmission_rpc
except ImportError:
    transmission_rpc = None

torrents_bp = Blueprint('torrents', __name__)

def get_transmission_client():
    if not transmission_rpc:
        raise Exception("The transmission-rpc library is not installed.")
    client_kwargs = {
        "host": current_app.config.get("TRANSMISSION_HOST", "127.0.0.1"),
        "port": current_app.config.get("TRANSMISSION_PORT", 9091),
    }
    username = current_app.config.get("TRANSMISSION_USER")
    password = current_app.config.get("TRANSMISSION_PASSWORD")
    if username:
        client_kwargs["username"] = username
    if password:
        client_kwargs["password"] = password
    return transmission_rpc.Client(**client_kwargs)

@torrents_bp.route('/api/torrents/add', methods=['POST'])
def add_torrent():
    FILE_SYSTEM_ROOT = current_app.config['FILE_SYSTEM_ROOT']
    
    magnet_link = request.form.get('magnet_link', '').strip()
    torrent_file = request.files.get('torrent_file')
    download_path_relative = request.form.get('download_path', '').strip()

    if download_path_relative == '__root__':
        download_path_relative = ''

    if not is_safe_path(FILE_SYSTEM_ROOT, download_path_relative):
        return jsonify({"success": False, "message": "The download path is not valid or not allowed."}), 403
    
    download_dir_abs = os.path.join(FILE_SYSTEM_ROOT, download_path_relative)
    
    if not os.path.exists(download_dir_abs):
        try:
            os.makedirs(download_dir_abs, exist_ok=True)
        except OSError as e:
            return jsonify({"success": False, "message": f"Error creating the destination folder: {e}"}), 500

    try:
        tc = get_transmission_client()
        
        if magnet_link:
            tc.add_torrent(magnet_link, download_dir=download_dir_abs)
            return jsonify({"success": True, "message": "Magnet link added successfully."})
            
        elif torrent_file and torrent_file.filename:
            torrent_bytes = torrent_file.read()
            if not torrent_bytes:
                return jsonify({"success": False, "message": "The .torrent file is empty."}), 400
            
            tc.add_torrent(torrent_bytes, download_dir=download_dir_abs)
            return jsonify({"success": True, "message": "The .torrent file was added successfully."})
            
        else:
            return jsonify({"success": False, "message": "You must provide a Magnet Link or a .torrent file."}), 400

    except Exception as e:
        current_app.logger.error(f"Error adding torrent: {e}")
        return jsonify({"success": False, "message": f"Transmission error: {str(e)}"}), 500

@torrents_bp.route('/api/torrents/list', methods=['GET'])
def list_torrents():
    try:
        tc = get_transmission_client()
        torrents = tc.get_torrents()
        torrents_data = []
        for t in torrents:
            rate_down = getattr(t, 'rate_download', 0) or 0
            rate_up = getattr(t, 'rate_upload', 0) or 0
            progress = getattr(t, 'progress', 0.0) or 0.0
            total_size = getattr(t, 'total_size', 0) or 0
            ratio = getattr(t, 'ratio', 0.0) or 0.0

            eta_seconds = None
            raw_eta = getattr(t, 'eta', None)
            if raw_eta is not None:
                if hasattr(raw_eta, 'total_seconds'):
                    secs = int(raw_eta.total_seconds())
                    if secs >= 0:
                        eta_seconds = secs
                elif isinstance(raw_eta, (int, float)) and raw_eta >= 0:
                    eta_seconds = int(raw_eta)

            torrents_data.append({
                "id": t.id,
                "name": t.name,
                "progress": round(progress, 1),
                "status": t.status,
                "downloadRate": round(rate_down / 1024, 1),
                "uploadRate": round(rate_up / 1024, 1),
                "totalSize": total_size,
                "eta": eta_seconds,
                "ratio": round(ratio, 2),
                "errorString": getattr(t, 'error_string', '')
            })

        alt_speed_enabled = False
        try:
            sess = tc.get_session()
            alt_speed_enabled = bool(getattr(sess, 'alt_speed_enabled', False))
        except Exception:
            pass

        return jsonify({
            "success": True,
            "torrents": torrents_data,
            "altSpeedEnabled": alt_speed_enabled,
        })
    except Exception as e:
        current_app.logger.error(f"Error listing torrents: {e}")
        return jsonify({"success": False, "message": str(e)}), 500


@torrents_bp.route('/api/torrents/alt-speed', methods=['POST'])
def toggle_alt_speed():
    try:
        data = request.get_json() or {}
        enabled = bool(data.get('enabled', False))
        tc = get_transmission_client()
        tc.set_session(alt_speed_enabled=enabled)
        msg = "Modo Tortuga activado (límite de velocidad)." if enabled else "Modo Tortuga desactivado (velocidad normal)."
        return jsonify({"success": True, "enabled": enabled, "message": msg})
    except Exception as e:
        current_app.logger.error(f"Error toggling alt-speed: {e}")
        return jsonify({"success": False, "message": str(e)}), 500


@torrents_bp.route('/api/torrents/files/<int:torrent_id>', methods=['GET'])
def torrent_files(torrent_id):
    try:
        tc = get_transmission_client()
        t = tc.get_torrent(torrent_id)
        files_list = []
        for f in t.get_files():
            length = getattr(f, 'size', 0) or 0
            completed = getattr(f, 'completed', 0) or 0
            pct = round((completed / length) * 100, 1) if length > 0 else 100.0
            files_list.append({
                "name": f.name,
                "size": length,
                "completed": completed,
                "progress": pct,
            })
        return jsonify({"success": True, "name": t.name, "files": files_list})
    except Exception as e:
        current_app.logger.error(f"Error fetching torrent files: {e}")
        return jsonify({"success": False, "message": str(e)}), 500


@torrents_bp.route('/api/torrents/action', methods=['POST'])
def torrent_action():
    try:
        data = request.get_json() or {}
        torrent_id = data.get('id')
        action = data.get('action')

        if action not in ('start', 'stop', 'start_all', 'stop_all'):
            return jsonify({"success": False, "message": "Acción inválida."}), 400

        tc = get_transmission_client()
        if action == 'start_all':
            tc.start_all()
            return jsonify({"success": True, "message": "Todos los torrents reanudados."})
        elif action == 'stop_all':
            all_ids = [t.id for t in tc.get_torrents()]
            if all_ids:
                tc.stop_torrent(all_ids)
            return jsonify({"success": True, "message": "Todos los torrents pausados."})

        if torrent_id is None:
            return jsonify({"success": False, "message": "ID de torrent requerido."}), 400

        if action == 'start':
            tc.start_torrent(torrent_id)
            return jsonify({"success": True, "message": "Torrent reanudado."})
        else:
            tc.stop_torrent(torrent_id)
            return jsonify({"success": True, "message": "Torrent pausado."})
    except Exception as e:
        current_app.logger.error(f"Error controlling torrent: {e}")
        return jsonify({"success": False, "message": str(e)}), 500


@torrents_bp.route('/api/torrents/remove', methods=['POST'])
def remove_torrent():
    try:
        data = request.get_json() or {}
        torrent_id = data.get('id')
        delete_data = bool(data.get('delete_data', True))

        if torrent_id is None:
            return jsonify({"success": False, "message": "No valid ID provided."}), 400

        tc = get_transmission_client()
        tc.remove_torrent(torrent_id, delete_data=delete_data)

        msg = "Torrent y archivos eliminados." if delete_data else "Torrent quitado de la lista (archivos conservados)."
        return jsonify({"success": True, "message": msg})

    except Exception as e:
        current_app.logger.error(f"Error removing torrent: {e}")
        return jsonify({"success": False, "message": str(e)}), 500