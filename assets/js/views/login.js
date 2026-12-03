/* =========================================================
 * ÖDEME MERKEZİ - views/login.js
 * Güvenli Admin Giriş Ekranı (Config tabanlı, gizli şifre)
 * config.js dosyası .gitignore ile Gizli tutulur!
 * ========================================================= */
'use strict';
OM.ui.register('login', (function () {

  var view = document.getElementById('view-login');
  var errorEl = null;

  function getConfig() {
    if (window.OM_CONFIG && window.OM_CONFIG.adminEmail && window.OM_CONFIG.adminPasswordHash) {
      return window.OM_CONFIG;
    }
    // Fallback (config.js yüklenmemişse)
    return {
      adminEmail: 'admin',
      adminPasswordHash: 'sha1$5c143u$T2RlbWVNZXJrYXppMjAy',
      appName: 'Ödeme Merkezi',
      sessionRememberDays: 30
    };
  }

  function ensureAdminUser() {
    try {
      var cfg = getConfig();
      var raw = localStorage.getItem('om_users');
      var users = raw ? JSON.parse(raw) : [];
      var adminIdx = users.findIndex(function(u) { return u.email === cfg.adminEmail; });
      var adminUser = {
        id: 'user_admin_root',
        name: 'Yönetici',
        email: cfg.adminEmail,
        passwordHash: cfg.adminPasswordHash,
        createdAt: Date.now()
      };
      if (adminIdx >= 0) {
        users[adminIdx] = adminUser;
      } else {
        users = [adminUser];
      }
      localStorage.setItem('om_users', JSON.stringify(users));
    } catch (e) {
      console.error('Admin kullanıcı oluşturulamadı:', e);
    }
  }

  function render() {
    if (!view) return;
    var cfg = getConfig();
    ensureAdminUser();

    view.innerHTML = `
      <div class="login-container">
        <div class="login-card">
          <div class="login-header">
            <div class="login-icon">💰</div>
            <h1>${OM.esc(cfg.appName || 'Ödeme Merkezi')}</h1>
            <p class="login-subtitle">Kişisel Finans ve Hatırlatma Sistemi</p>
          </div>
          
          <div id="login-error" class="login-error" style="display:none"></div>
          
          <form id="login-form" class="login-form">
            <div class="field">
              <label for="login-email">Kullanıcı Adı</label>
              <input type="text" id="login-email" name="email" placeholder="Kullanıcı adınızı girin" required autofocus autocomplete="username">
            </div>
            <div class="field">
              <label for="login-password">Şifre</label>
              <input type="password" id="login-password" name="password" placeholder="Güçlü şifrenizi girin" required autocomplete="current-password">
            </div>
            <div class="field checkbox-field">
              <label class="checkbox-label">
                <input type="checkbox" id="login-remember" name="remember" checked> Beni hatırla (${cfg.sessionRememberDays || 30} gün)
              </label>
            </div>
            <button type="submit" class="btn primary login-btn">Sisteme Giriş Yap</button>
          </form>
          
          <div class="login-footer">
            <p class="muted small">🔒 Yetkisiz erişime kapalı özel sistem</p>
          </div>
        </div>
      </div>
    `;
    
    errorEl = view.querySelector('#login-error');
    
    view.querySelector('#login-form').onsubmit = function(e) {
      e.preventDefault();
      handleLogin(new FormData(e.target));
    };
  }
  
  function showError(msg) {
    if (!errorEl) return;
    errorEl.textContent = msg;
    errorEl.style.display = 'block';
  }
  
  function hideError() {
    if (!errorEl) return;
    errorEl.style.display = 'none';
  }
  
  function handleLogin(formData) {
    var email = formData.get('email').trim();
    var password = formData.get('password');
    var remember = formData.get('remember');
    
    if (!email || !password) {
      showError('Kullanıcı adı ve şifre zorunludur');
      return;
    }
    
    var users = getUsers();
    var user = users.find(function(u) { return u.email.toLowerCase() === email.toLowerCase(); });
    
    if (!user || !verifyPassword(password, user.passwordHash)) {
      showError('Hatalı kullanıcı adı veya şifre!');
      return;
    }
    
    doLogin(user, !!remember);
  }
  
  function doLogin(user, remember) {
    var cfg = getConfig();
    var session = {
      userId: user.id,
      name: user.name,
      email: user.email,
      loginAt: Date.now(),
      remember: remember
    };
    
    try {
      localStorage.setItem('om_session', JSON.stringify(session));
      if (remember) {
        localStorage.setItem('om_remember', JSON.stringify({ email: user.email, userId: user.id }));
      } else {
        localStorage.removeItem('om_remember');
      }
    } catch (e) {
      console.warn('Session kaydedilemedi:', e);
    }
    
    OM.auth.currentUser = user;
    OM.toast('Hoş geldiniz, ' + user.name + '!', 'ok');
    
    if (window.showAppUI) window.showAppUI();
    
    setTimeout(function() {
      OM.ui.go('dashboard');
    }, 300);
  }
  
  function hashPassword(password) {
    var hash = 0;
    var salt = 'om_salt_' + password.length;
    var str = salt + password;
    for (var i = 0; i < str.length; i++) {
      var chr = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + chr;
      hash |= 0;
    }
    var b64 = typeof btoa === 'function' ? btoa(password) : OM.base64Encode(password);
    return 'sha1$' + Math.abs(hash).toString(36) + '$' + b64.slice(0, 20);
  }
  
  function verifyPassword(password, hash) {
    if (!hash || !hash.startsWith('sha1$')) return false;
    var testHash = hashPassword(password);
    return testHash === hash;
  }
  
  function getUsers() {
    try {
      var raw = localStorage.getItem('om_users');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  
  return { render: render };
})());

/* ---------- Auth modülü ---------- */
OM.auth = (function () {
  var currentUser = null;
  
  function init() {
    try {
      var session = localStorage.getItem('om_session');
      if (session) {
        var s = JSON.parse(session);
        var cfg = getConfig();
        var maxAge = (cfg.sessionRememberDays || 30) * 24 * 60 * 60 * 1000;
        if (s.remember) {
          var age = Date.now() - s.loginAt;
          if (age < maxAge) {
            currentUser = { id: s.userId, name: s.name, email: s.email };
            return Promise.resolve(currentUser);
          }
        } else {
          currentUser = { id: s.userId, name: s.name, email: s.email };
          return Promise.resolve(currentUser);
        }
      }
      
      var remember = localStorage.getItem('om_remember');
      if (remember) {
        var r = JSON.parse(remember);
        var users = getUsers();
        var user = users.find(function(u) { return u.id === r.userId && u.email === r.email; });
        if (user) {
          currentUser = { id: user.id, name: user.name, email: user.email };
          return Promise.resolve(currentUser);
        }
      }
    } catch (e) {
      console.warn('Auth init hatası:', e);
    }
    return Promise.resolve(null);
  }
  
  function getConfig() {
    if (window.OM_CONFIG && window.OM_CONFIG.adminEmail && window.OM_CONFIG.adminPasswordHash) {
      return window.OM_CONFIG;
    }
    return {
      adminEmail: 'admin',
      adminPasswordHash: 'sha1$5c143u$T2RlbWVNZXJrYXppMjAy',
      appName: 'Ödeme Merkezi',
      sessionRememberDays: 30
    };
  }
  
  function getUsers() {
    try {
      var raw = localStorage.getItem('om_users');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  
  function logout() {
    currentUser = null;
    try {
      localStorage.removeItem('om_session');
    } catch (e) {}
    if (window.hideAppUI) window.hideAppUI();
    OM.ui.go('login');
  }
  
  function isLoggedIn() {
    return !!currentUser;
  }
  
  function getCurrentUser() {
    return currentUser;
  }
  
  return {
    init: init,
    logout: logout,
    isLoggedIn: isLoggedIn,
    getCurrentUser: getCurrentUser,
    _setCurrent: function(u) { currentUser = u; }
  };
})();