import hmac
import os
import secrets
import sys
from flask import Flask, request, redirect, url_for, session, jsonify, flash, abort
import mimetypes
import config

from routes.browse import browse_bp
from routes.files import files_bp
from routes.actions import actions_bp
from routes.torrents import torrents_bp
from routes.media_server import media_server_bp
from routes.auth import auth_bp

# --- Configuration ---
app = Flask(__name__)
app.config.from_object(config)
mimetypes.init()

if not app.config.get('ADMIN_USERNAME') or not (
    app.config.get('ADMIN_PASSWORD') or app.config.get('ADMIN_PASSWORD_HASH')
):
    print("CRITICAL ERROR: Administrator credentials are not set.")
    print("Please set ADMIN_USERNAME and ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH) in your .env file.")
    print("The application will not start to prevent unauthenticated access (CWE-798).")
    sys.exit(1)

if not app.config.get('SECRET_KEY'):
    print("CRITICAL ERROR: SECRET_KEY is not set in your .env file.")
    print("Please generate a strong random SECRET_KEY before starting the application.")
    sys.exit(1)

if len(app.config['SECRET_KEY']) < 16:
    print("WARNING: SECRET_KEY is shorter than 16 characters. Consider replacing it with a stronger random value.")

if not app.config.get('FILE_SYSTEM_ROOT'):
    print("CRITICAL ERROR: FILE_SYSTEM_ROOT is not set in your .env file.")
    sys.exit(1)

app.register_blueprint(auth_bp)
app.register_blueprint(browse_bp)
app.register_blueprint(files_bp)
app.register_blueprint(actions_bp)
app.register_blueprint(torrents_bp)
app.register_blueprint(media_server_bp)


def get_csrf_token():
    token = session.get('csrf_token')
    if not token:
        token = secrets.token_hex(32)
        session['csrf_token'] = token
    return token


@app.context_processor
def inject_csrf_token():
    return {'csrf_token': get_csrf_token}


# --- MIDDLEWARE GLOBAL DE SEGURIDAD ---
@app.before_request
def require_login_and_csrf():
    # Rutas a las que se puede acceder sin estar logueado
    allowed_routes = {'auth.login', 'static'}

    # Si no hay sesión activa y no está en una ruta permitida, redirigir o devolver 401
    if not session.get('logged_in'):
        if request.endpoint not in allowed_routes:
            if request.path.startswith('/api/') or request.is_json:
                return jsonify({"success": False, "message": "Sesión expirada. Vuelve a iniciar sesión."}), 401
            return redirect(url_for('auth.login'))

    # Protección CSRF para todas las peticiones que modifican estado
    if request.method in ('POST', 'PUT', 'PATCH', 'DELETE'):
        expected_token = session.get('csrf_token')
        submitted_token = request.headers.get('X-CSRF-Token') or request.form.get('csrf_token')

        if not expected_token or not submitted_token or not hmac.compare_digest(str(submitted_token), str(expected_token)):
            if request.path.startswith('/api/') or request.is_json or request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                return jsonify({"success": False, "message": "Token CSRF inválido o caducado. Recarga la página."}), 400
            flash("La sesión del formulario ha caducado (CSRF). Por favor, inténtalo de nuevo.", "danger")
            if request.endpoint == 'auth.login':
                return redirect(url_for('auth.login'))
            abort(400, "Invalid CSRF token.")


@app.after_request
def add_security_headers(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'SAMEORIGIN')
    response.headers.setdefault('Referrer-Policy', 'same-origin')
    return response


if __name__ == '__main__':
    fs_root = app.config['FILE_SYSTEM_ROOT']
    if not os.path.isdir(fs_root):
        print(f"WARNING: The root path '{fs_root}' does not exist or the external disk is not mounted.")

    print(f"Serving and managing the directory: {fs_root}")
    print(f"Access the application at: http://localhost:{app.config['PORT']}")
    app.run(host='0.0.0.0', port=app.config['PORT'], debug=app.config['DEBUG'])
