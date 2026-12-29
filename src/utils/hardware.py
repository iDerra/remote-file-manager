import json
import os
import re
import shutil
import subprocess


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
        if attr_id == 5 or name == 'Reallocated_Sector_Ct':
            if raw_val is not None:
                info['reallocated_sectors'] = int(raw_val)
        elif (attr_id == 9 or name == 'Power_On_Hours') and 'power_on_hours' not in info:
            if raw_val is not None:
                info['power_on_hours'] = int(raw_val)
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

    device_path = "Desconocido"
    fs_type = "Desconocido"
    raw_device = ""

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

    power_status = "Desconocido"
    temperature = "N/A"
    health = "Desconocido"
    model_name = "Desconocido"
    power_on_hours = None
    reallocated_sectors = None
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

    return pi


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
