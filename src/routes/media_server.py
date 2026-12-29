from flask import Blueprint, jsonify
import os
import re
import subprocess
import urllib.request

media_server_bp = Blueprint('media_server', __name__)


def _fetch_minidlna_media_counts():
    """Consulta la página HTTP local de MiniDLNA (puerto 8200) para leer el conteo de medios."""
    try:
        with urllib.request.urlopen('http://127.0.0.1:8200/', timeout=1.5) as resp:
            html = resp.read().decode('utf-8', errors='ignore')
        counts = {}
        for key, label in (('audio', 'Audio files'), ('video', 'Video files'), ('images', 'Image files')):
            match = re.search(rf'{label}\s*</td>\s*<td[^>]*>\s*(\d+)', html, re.IGNORECASE)
            if match:
                counts[key] = int(match.group(1))
        return counts if counts else None
    except Exception:
        return None


@media_server_bp.route('/api/services/minidlna/<action>', methods=['POST'])
def control_minidlna(action):
    valid_actions = ['start', 'stop', 'restart', 'status', 'rescan']
    if action not in valid_actions:
        return jsonify({"success": False, "message": "Invalid action."}), 400

    try:
        if action == 'status':
            result = subprocess.run(['sudo', 'systemctl', 'is-active', 'minidlna'], capture_output=True, text=True)
            is_active = result.stdout.strip() == 'active'
            media_counts = _fetch_minidlna_media_counts() if is_active else None
            return jsonify({"success": True, "active": is_active, "media_counts": media_counts})
            
        elif action == 'rescan':
            subprocess.run(['sudo', 'systemctl', 'restart', 'minidlna'], check=True)
            return jsonify({"success": True, "message": "Servicio reiniciado y reescaneando contenido..."})
            
        else:
            # start, stop, restart
            subprocess.run(['sudo', 'systemctl', action, 'minidlna'], check=True)
            return jsonify({"success": True, "message": f"Comando '{action}' ejecutado con éxito."})

    except subprocess.CalledProcessError:
        return jsonify({"success": False, "message": f"Error del sistema al ejecutar '{action}'."}), 500
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@media_server_bp.route('/api/services/minidlna/logs', methods=['GET'])
def minidlna_logs():
    """Devuelve las últimas 60 líneas del log de MiniDLNA."""
    log_candidates = ['/var/log/minidlna/minidlna.log', '/var/log/minidlna.log']
    for path in log_candidates:
        if os.path.isfile(path):
            try:
                with open(path, 'r', encoding='utf-8', errors='replace') as f:
                    lines = f.readlines()[-60:]
                return jsonify({"success": True, "source": path, "logs": ''.join(lines)})
            except OSError:
                pass

    # Fallback a journalctl (sin sudo; funciona si el usuario está en systemd-journal)
    try:
        res = subprocess.run(
            ['journalctl', '-u', 'minidlna', '-n', '60', '--no-pager'],
            capture_output=True, text=True, timeout=4
        )
        if res.returncode == 0 and res.stdout.strip():
            return jsonify({"success": True, "source": "journalctl", "logs": res.stdout})
    except Exception:
        pass

    return jsonify({
        "success": False,
        "message": "No se pudieron leer los logs de MiniDLNA (revisa permisos en /var/log/minidlna/)."
    }), 404