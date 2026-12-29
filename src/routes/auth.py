import hmac
import secrets
import time
from collections import defaultdict
from flask import Blueprint, render_template, request, redirect, url_for, session, flash, current_app
from werkzeug.security import check_password_hash

auth_bp = Blueprint('auth', __name__)

# Rate limiting ligero en memoria: máx. 5 intentos fallidos cada 5 minutos por IP
_FAILED_ATTEMPTS = defaultdict(list)
MAX_LOGIN_ATTEMPTS = 5
LOGIN_WINDOW_SECONDS = 300


def _prune_attempts(client_ip, now):
    cutoff = now - LOGIN_WINDOW_SECONDS
    attempts = [ts for ts in _FAILED_ATTEMPTS[client_ip] if ts > cutoff]
    if attempts:
        _FAILED_ATTEMPTS[client_ip] = attempts
    else:
        _FAILED_ATTEMPTS.pop(client_ip, None)
    return attempts


def _verify_credentials(username, password):
    admin_user = current_app.config.get('ADMIN_USERNAME') or ''
    admin_pass = current_app.config.get('ADMIN_PASSWORD')
    admin_pass_hash = current_app.config.get('ADMIN_PASSWORD_HASH')

    if not username or not password:
        return False

    user_ok = hmac.compare_digest(username, admin_user)
    if admin_pass_hash:
        pass_ok = check_password_hash(admin_pass_hash, password)
    elif admin_pass:
        pass_ok = hmac.compare_digest(password, admin_pass)
    else:
        pass_ok = False

    return user_ok and pass_ok


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        client_ip = request.remote_addr or 'unknown'
        now = time.monotonic()
        recent_attempts = _prune_attempts(client_ip, now)

        if len(recent_attempts) >= MAX_LOGIN_ATTEMPTS:
            wait_seconds = int(LOGIN_WINDOW_SECONDS - (now - recent_attempts[0]))
            flash(f"Demasiados intentos fallidos. Espera {max(wait_seconds, 1)} segundos.", "danger")
            return render_template('login.html'), 429

        username = request.form.get('username', '')
        password = request.form.get('password', '')

        if _verify_credentials(username, password):
            _FAILED_ATTEMPTS.pop(client_ip, None)
            session.clear()
            session['logged_in'] = True
            session['csrf_token'] = secrets.token_hex(32)
            session.permanent = True
            return redirect(url_for('browse.browse_directory'))
        else:
            _FAILED_ATTEMPTS[client_ip].append(now)
            flash("Usuario o contraseña incorrectos.", "danger")

    return render_template('login.html')


@auth_bp.route('/logout')
def logout():
    session.clear()
    flash("Has cerrado sesión.", "info")
    return redirect(url_for('auth.login'))
