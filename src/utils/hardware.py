import json
import os
import re
import shutil
import subprocess
import time


def _get_raw_device_for_path(file_system_root):
    """Devuelve (device_path, fs_type, raw_device) usando df -T."""
    device_path = "Desconocido"
    fs_type = "Desconocido"
    raw_device = ""
    try:
        df_result = subprocess.run(['df', '-T', file_system_root], capture_output=True, text=True)
        if df_result.returncode == 0:
            lines = df_result.stdout.strip().split('\n')
            if len(lines) > 1:
                parts = lines[1].split()
                device_path = parts[0]
                fs_type = parts[1]
                match = re.match(r'(/dev/sd[a-z]|/dev/nvme\d+n\d+|/dev/mmcblk\d+)', device_path)
                if match:
                    raw_device = match.group(1)
    except Exception:
        pass
    return device_path, fs_type, raw_device


def _parse_smart_json(raw_device):
    """Intenta leer S.M.A.R.T. en formato JSON (smartctl -j -a)."""
    res = subprocess.run(['sudo', 'smartctl', '-j', '-a', raw_device], capture_output=True, text=True, timeout=10)
    if not res.stdout:
        return None
    try:
        data = json.loads(res.stdout)
    except json.JSONDecodeError:
        return None

    info = {}
    model = data.get('model_name') or data.get('scsi_model_name')
    if model:
        info['model_name'] = model

    smart_status = data.get('smart_status', {})
    if 'passed' in smart_status:
        info['health'] = "Correcto" if smart_status['passed'] else "Riesgo de fallo"

    temp_obj = data.get('temperature', {})
    if isinstance(temp_obj, dict) and temp_obj.get('current') is not None:
        info['temperature'] = f"{temp_obj['current']} °C"

    poh = data.get('power_on_time', {})
    if isinstance(poh, dict) and poh.get('hours') is not None:
        info['power_on_hours'] = int(poh['hours'])

    attrs = data.get('ata_smart_attributes', {}).get('table', [])
    for attr in attrs:
        attr_id = attr.get('id')
        name = attr.get('name', '')
        raw_val = attr.get('raw', {}).get('value')
        if attr_id == 4 or name == 'Start_Stop_Count':
            if raw_val is not None:
                info['start_stop_count'] = int(raw_val)
        elif attr_id == 5 or name == 'Reallocated_Sector_Ct':
            if raw_val is not None:
                info['reallocated_sectors'] = int(raw_val)
        elif (attr_id == 9 or name == 'Power_On_Hours') and 'power_on_hours' not in info:
            if raw_val is not None:
                info['power_on_hours'] = int(raw_val)
        elif attr_id == 193 or name == 'Load_Cycle_Count':
            if raw_val is not None:
                info['load_cycle_count'] = int(raw_val)
        elif attr_id == 197 or name == 'Current_Pending_Sector':
            if raw_val is not None:
                info['pending_sectors'] = int(raw_val)
        elif (attr_id in (190, 194) or 'Temperature' in name) and 'temperature' not in info:
            raw_str = str(attr.get('raw', {}).get('string', ''))
            match = re.search(r'(\d+)', raw_str)
            if match:
                info['temperature'] = f"{match.group(1)} °C"
            elif raw_val is not None and 0 < int(raw_val) < 120:
                info['temperature'] = f"{int(raw_val)} °C"

    return info if info else None


def _parse_smart_text(raw_device):
    """Fallback de texto si smartctl no soporta -j."""
    info = {}
    smart_res = subprocess.run(['sudo', 'smartctl', '-a', raw_device], capture_output=True, text=True, timeout=10)
    stdout = smart_res.stdout or ''

    if "SMART support is: Enabled" in stdout or "SMART overall-health" in stdout:
        if "PASSED" in stdout or "OK" in stdout:
            info['health'] = "Correcto"
        elif "FAILED" in stdout:
            info['health'] = "Riesgo de fallo"

    for line in stdout.split('\n'):
        if line.startswith("Device Model:") or line.startswith("Model Number:"):
            info['model_name'] = line.split(':', 1)[1].strip()
        elif "Temperature_Celsius" in line or "Airflow_Temperature_Cel" in line:
            parts = line.split()
            if len(parts) >= 10:
                match = re.search(r'(\d+)', parts[9])
                if match:
                    info['temperature'] = f"{match.group(1)} °C"
        elif "Current Drive Temperature:" in line:
            match = re.search(r'(\d+)', line.split(':', 1)[1])
            if match:
                info['temperature'] = f"{match.group(1)} °C"
        elif "Power_On_Hours" in line:
            parts = line.split()
            if len(parts) >= 10 and parts[9].isdigit():
                info['power_on_hours'] = int(parts[9])
        elif "Reallocated_Sector_Ct" in line:
            parts = line.split()
            if len(parts) >= 10 and parts[9].isdigit():
                info['reallocated_sectors'] = int(parts[9])

    return info


def get_system_disk_info(file_system_root):
    """
    Obtiene la información de estado, espacio y salud S.M.A.R.T. del disco externo.
    """
    total, used, free = shutil.disk_usage(file_system_root)
    percent = round((used / total) * 100, 1) if total > 0 else 0

    device_path, fs_type, raw_device = _get_raw_device_for_path(file_system_root)

    power_status = "Desconocido"
    temperature = "N/A"
    health = "Desconocido"
    model_name = "Desconocido"
    power_on_hours = None
    reallocated_sectors = None
    pending_sectors = None
    start_stop_count = None
    load_cycle_count = None
    is_writable = os.access(file_system_root, os.W_OK)

    if raw_device:
        try:
            hdparm_res = subprocess.run(['sudo', 'hdparm', '-C', raw_device], capture_output=True, text=True, timeout=5)
            if hdparm_res.returncode == 0:
                stdout_lower = hdparm_res.stdout.lower()
                if "standby" in stdout_lower:
                    power_status = "Reposo (Standby)"
                elif "active" in stdout_lower or "idle" in stdout_lower:
                    power_status = "Activo (Girando)"
        except Exception:
            pass

        try:
            smart_info = _parse_smart_json(raw_device) or _parse_smart_text(raw_device)
            health = smart_info.get('health', health)
            temperature = smart_info.get('temperature', temperature)
            model_name = smart_info.get('model_name', model_name)
            power_on_hours = smart_info.get('power_on_hours')
            reallocated_sectors = smart_info.get('reallocated_sectors')
            pending_sectors = smart_info.get('pending_sectors')
            start_stop_count = smart_info.get('start_stop_count')
            load_cycle_count = smart_info.get('load_cycle_count')
        except Exception:
            pass

    return {
        "success": True,
        "total": total,
        "used": used,
        "free": free,
        "percent": percent,
        "device": device_path,
        "fs_type": fs_type.upper(),
        "model_name": model_name,
        "power_status": power_status,
        "health": health,
        "temperature": temperature,
        "power_on_hours": power_on_hours,
        "reallocated_sectors": reallocated_sectors,
        "pending_sectors": pending_sectors,
        "start_stop_count": start_stop_count,
        "load_cycle_count": load_cycle_count,
        "is_writable": is_writable
    }


def get_raspberry_pi_info():
    """Obtiene métricas ligeras de la Raspberry Pi sin dependencias externas."""
    pi = {
        "cpu_temp": None,
        "load_avg": None,
        "ram_total": None,
        "ram_used": None,
        "ram_percent": None,
        "sd_total": None,
        "sd_used": None,
        "sd_free": None,
        "sd_percent": None,
        "uptime_seconds": None
    }

    # Temperatura de CPU
    try:
        with open('/sys/class/thermal/thermal_zone0/temp', 'r', encoding='utf-8') as f:
            pi['cpu_temp'] = round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        pass

    # Carga media (1m, 5m, 15m)
    try:
        if hasattr(os, 'getloadavg'):
            l1, l5, l15 = os.getloadavg()
            pi['load_avg'] = f"{l1:.2f}, {l5:.2f}, {l15:.2f}"
    except Exception:
        pass

    # Memoria RAM desde /proc/meminfo
    try:
        meminfo = {}
        with open('/proc/meminfo', 'r', encoding='utf-8') as f:
            for line in f:
                parts = line.split()
                if len(parts) >= 2:
                    meminfo[parts[0].rstrip(':')] = int(parts[1]) * 1024
        mem_total = meminfo.get('MemTotal')
        mem_avail = meminfo.get('MemAvailable')
        if mem_total and mem_avail is not None:
            mem_used = mem_total - mem_avail
            pi['ram_total'] = mem_total
            pi['ram_used'] = mem_used
            pi['ram_percent'] = round((mem_used / mem_total) * 100, 1)
    except Exception:
        pass

    # Espacio de la microSD (raíz /)
    try:
        sd_total, sd_used, sd_free = shutil.disk_usage('/')
        pi['sd_total'] = sd_total
        pi['sd_used'] = sd_used
        pi['sd_free'] = sd_free
        pi['sd_percent'] = round((sd_used / sd_total) * 100, 1) if sd_total > 0 else 0
    except Exception:
        pass

    # Uptime
    try:
        with open('/proc/uptime', 'r', encoding='utf-8') as f:
            pi['uptime_seconds'] = int(float(f.read().split()[0]))
    except Exception:
        pass

    # Estado de voltaje / throttling (Raspberry Pi vcgencmd)
    pi['throttle_status'] = None
    pi['throttle_ok'] = True
    try:
        res = subprocess.run(['vcgencmd', 'get_throttled'], capture_output=True, text=True, timeout=2)
        if res.returncode == 0 and '0x' in res.stdout:
            val = int(res.stdout.strip().split('0x')[1], 16)
            if val == 0:
                pi['throttle_status'] = 'Voltaje y reloj óptimos'
                pi['throttle_ok'] = True
            else:
                flags = []
                if val & 0x1:
                    flags.append('Bajo voltaje activo')
                if val & 0x4:
                    flags.append('Throttling activo')
                if val & 0x10000:
                    flags.append('Hubo bajo voltaje')
                if val & 0x40000:
                    flags.append('Hubo throttling térmico')
                pi['throttle_status'] = ', '.join(flags) or f'Aviso ({hex(val)})'
                pi['throttle_ok'] = False
    except Exception:
        pass

    return pi


def get_live_io_stats(file_system_root):
    """Devuelve contadores acumulativos de E/S de disco y red (sin estado, ideal para Gunicorn)."""
    _, _, raw_device = _get_raw_device_for_path(file_system_root)
    dev_name = os.path.basename(raw_device) if raw_device else ''

    disk_read_bytes = 0
    disk_write_bytes = 0
    if dev_name:
        try:
            with open('/proc/diskstats', 'r', encoding='utf-8') as f:
                for line in f:
                    parts = line.split()
                    if len(parts) >= 10 and parts[2] == dev_name:
                        disk_read_bytes = int(parts[5]) * 512
                        disk_write_bytes = int(parts[9]) * 512
                        break
        except Exception:
            pass

    net_rx_bytes = 0
    net_tx_bytes = 0
    try:
        with open('/proc/net/dev', 'r', encoding='utf-8') as f:
            for line in f.readlines()[2:]:
                if ':' not in line:
                    continue
                iface, rest = line.split(':', 1)
                iface = iface.strip()
                if iface == 'lo' or iface.startswith('veth') or iface.startswith('docker'):
                    continue
                cols = rest.split()
                if len(cols) >= 9:
                    net_rx_bytes += int(cols[0])
                    net_tx_bytes += int(cols[8])
    except Exception:
        pass

    cpu_temp = None
    try:
        with open('/sys/class/thermal/thermal_zone0/temp', 'r', encoding='utf-8') as f:
            cpu_temp = round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        pass

    return {
        "success": True,
        "ts": time.time(),
        "disk_read_bytes": disk_read_bytes,
        "disk_write_bytes": disk_write_bytes,
        "net_rx_bytes": net_rx_bytes,
        "net_tx_bytes": net_tx_bytes,
        "cpu_temp": cpu_temp,
    }


def run_smart_short_test(file_system_root):
    """Lanza un autodiagnóstico S.M.A.R.T. corto (1-2 min en segundo plano en el propio HDD)."""
    _, _, raw_device = _get_raw_device_for_path(file_system_root)
    if not raw_device:
        return False, "No se pudo identificar el dispositivo físico del disco."
    try:
        res = subprocess.run(['sudo', 'smartctl', '-t', 'short', raw_device], capture_output=True, text=True, timeout=10)
        if res.returncode == 0 or 'Testing has begun' in (res.stdout or ''):
            return True, f"Test S.M.A.R.T. corto iniciado en {raw_device}. Tarda ~2 minutos en completarse."
        return False, (res.stderr or res.stdout or "No se pudo iniciar el test S.M.A.R.T.").strip()
    except Exception as e:
        return False, f"Error lanzando test S.M.A.R.T.: {str(e)}"


def get_top_folders(file_system_root, exclude_dirs=None, limit=5):
    """Calcula el tamaño de las carpetas de primer nivel y devuelve el Top N."""
    exclude = set(exclude_dirs or [])
    results = []
    try:
        for name in os.listdir(file_system_root):
            if name in exclude:
                continue
            full_path = os.path.join(file_system_root, name)
            if os.path.isdir(full_path) and not os.path.islink(full_path):
                total_size = 0
                for walk_root, _, files in os.walk(full_path):
                    for fn in files:
                        fp = os.path.join(walk_root, fn)
                        if not os.path.islink(fp):
                            try:
                                total_size += os.path.getsize(fp)
                            except OSError:
                                pass
                results.append({"name": name, "size": total_size})
    except OSError as e:
        return False, str(e), []

    results.sort(key=lambda x: x["size"], reverse=True)
    return True, "OK", results[:limit]


def safely_unmount_disk(file_system_root):
    """
    Fuerza el sincronizado de datos y desmonta el disco de forma segura.
    """
    subprocess.run(['sync'])
    res = subprocess.run(['sudo', 'umount', file_system_root], capture_output=True, text=True)

    if res.returncode == 0:
        return True, "Disco desconectado con seguridad. Ya puedes retirar el cable USB."
    else:
        return False, "El disco está en uso y no se puede expulsar. Detén cualquier descarga o transferencia primero."
