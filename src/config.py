import os
from datetime import timedelta
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

PORT = int(os.getenv("PORT", "6061"))
_fs_root_env = os.getenv("FILE_SYSTEM_ROOT")
FILE_SYSTEM_ROOT = os.path.abspath(_fs_root_env) if _fs_root_env else None
SECRET_KEY = os.getenv("SECRET_KEY")
DEBUG = os.getenv("FLASK_DEBUG", "False").lower() in ("true", "1", "yes")

# Credenciales de administrador (soporta hash Werkzeug o contraseña en texto plano por compatibilidad)
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD")
ADMIN_PASSWORD_HASH = os.getenv("ADMIN_PASSWORD_HASH")

# Seguridad de cookies de sesión (en LAN HTTP SESSION_COOKIE_SECURE queda en False por defecto)
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "False").lower() in ("true", "1", "yes")
PERMANENT_SESSION_LIFETIME = timedelta(days=7)

# Configuración opcional de Transmission RPC
TRANSMISSION_HOST = os.getenv("TRANSMISSION_HOST", "127.0.0.1")
TRANSMISSION_PORT = int(os.getenv("TRANSMISSION_PORT", "9091"))
TRANSMISSION_USER = os.getenv("TRANSMISSION_USER") or None
TRANSMISSION_PASSWORD = os.getenv("TRANSMISSION_PASSWORD") or None
