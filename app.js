(function () {
  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  // Chat
  var chatForm = document.getElementById('chat-form');
  if (chatForm) {
    var chatMessages = document.getElementById('chat-messages');
    var chatInput = document.getElementById('chat-input');
    var chatAccount = document.getElementById('chat-account');
    var chatWelcome = document.getElementById('chat-nickname');
    var emojiButton = document.getElementById('chat-emoji');
    var emojiMenu = document.getElementById('chat-emoji-menu');
    var token = localStorage.getItem('alternatv_chat_token') || '';
    var savedGuest = localStorage.getItem('alternatv_chat_guest') || '';
    var guest = savedGuest || ('Invitado' + Math.floor(1000 + Math.random() * 9000));
    var currentUser = null;
    var apiOrigin = window.location.port === '63342'
      ? 'http://127.0.0.1:8765'
      : '';

    if (!savedGuest) localStorage.setItem('alternatv_chat_guest', guest);

    function api(path, options) {
      options = options || {};
      options.headers = Object.assign({'Content-Type': 'application/json'}, options.headers || {});
      if (token) options.headers.Authorization = 'Bearer ' + token;
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timeout = null;
      if (controller) {
        options.signal = controller.signal;
        timeout = window.setTimeout(function () { controller.abort(); }, 8000);
      }
      return fetch(apiOrigin + path, options).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (body) {
          if (!response.ok) throw new Error(body.error || 'Error de conexión');
          return body;
        });
      }).catch(function (error) {
        if (error && error.name === 'AbortError') throw new Error('El chat tardó demasiado en responder');
        throw error;
      }).finally(function () {
        if (timeout) window.clearTimeout(timeout);
      });
    }

    function setNickname(name) {
      chatWelcome.textContent = name;
    }

    function escapeHtml(value) {
      var div = document.createElement('div');
      div.textContent = value;
      return div.innerHTML;
    }

    function appendMessage(message) {
      if (message.id) {
        var existing = chatMessages.querySelector('[data-message-id="' + String(message.id).replace(/[^0-9]/g, '') + '"]');
        if (existing) return;
      }
      var empty = chatMessages.querySelector('.chat-empty');
      if (empty) empty.remove();
      var item = document.createElement('div');
      item.className = 'chat-message';
      if (message.id) item.dataset.messageId = String(message.id);
      var time = '';
      if (message.created_at) {
        var date = new Date(message.created_at + 'Z');
        if (!isNaN(date.getTime())) {
          time = date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
        }
      }
      item.innerHTML =
        '<div class="chat-message-head"><strong>' + escapeHtml(message.nickname) + '</strong>' +
        (time ? '<time>' + escapeHtml(time) + '</time>' : '') + '</div>' +
        '<div class="chat-message-body">' + escapeHtml(message.body) + '</div>';
      chatMessages.appendChild(item);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function loadMessages() {
      api('/api/chat/messages').then(function (body) {
        chatMessages.innerHTML = '';
        if (!body.messages.length) {
          chatMessages.innerHTML = '<div class="chat-empty">Todavía no hay mensajes.</div>';
          return;
        }
        body.messages.forEach(appendMessage);
      }).catch(function (error) {
        chatMessages.innerHTML =
          '<div class="chat-empty">' + escapeHtml(error.message || 'Chat no disponible') + '</div>';
      });
    }

    function openAccount() {
      var mode = currentUser ? 'logout' : 'menu';
      if (mode === 'logout') {
        if (confirm('¿Querés cerrar la sesión?')) {
          token = '';
          currentUser = null;
          localStorage.removeItem('alternatv_chat_token');
          setNickname(guest);
          chatAccount.textContent = 'Registrarse';
        }
        return;
      }

      var modal = document.createElement('div');
      modal.className = 'chat-modal';
      modal.innerHTML =
        '<div class="chat-modal__backdrop"></div>' +
        '<div class="chat-modal__dialog" role="dialog" aria-modal="true" aria-label="Cuenta de chat">' +
          '<button class="chat-modal__close" type="button" aria-label="Cerrar">×</button>' +
          '<div class="chat-tabs"><button type="button" class="is-active" data-tab="register">Registrarse</button><button type="button" data-tab="login">Iniciar sesión</button></div>' +
          '<form id="chat-register" class="chat-account-form">' +
            '<label>Nombre<input name="first_name" autocomplete="given-name" required></label>' +
            '<label>Apellido<input name="last_name" autocomplete="family-name" required></label>' +
            '<label>Nombre de usuario (nickname)<input name="nickname" minlength="3" maxlength="24" pattern="[A-Za-z0-9_-]+" autocomplete="username" required></label>' +
            '<label>Mail<input name="email" type="email" autocomplete="email" required></label>' +
            '<label>Contraseña<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>' +
            '<button type="submit">Crear cuenta</button><p class="chat-form-error" role="alert"></p>' +
          '</form>' +
          '<form id="chat-login" class="chat-account-form" hidden>' +
            '<label>Nickname o mail<input name="login" autocomplete="username" required></label>' +
            '<label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>' +
            '<button type="submit">Iniciar sesión</button><p class="chat-form-error" role="alert"></p>' +
          '</form>' +
        '</div>';
      document.body.appendChild(modal);

      function closeModal() { modal.remove(); }
      modal.querySelector('.chat-modal__backdrop').addEventListener('click', closeModal);
      modal.querySelector('.chat-modal__close').addEventListener('click', closeModal);
      var tabs = modal.querySelectorAll('[data-tab]');
      var registerForm = modal.querySelector('#chat-register');
      var loginForm = modal.querySelector('#chat-login');
      tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
          tabs.forEach(function (item) { item.classList.remove('is-active'); });
          tab.classList.add('is-active');
          registerForm.hidden = tab.dataset.tab !== 'register';
          loginForm.hidden = tab.dataset.tab !== 'login';
        });
      });

      registerForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var form = new FormData(registerForm);
        var payload = {
          first_name: form.get('first_name'),
          last_name: form.get('last_name'),
          nickname: form.get('nickname'),
          email: form.get('email'),
          password: form.get('password')
        };
        api('/api/auth/register', {method: 'POST', body: JSON.stringify(payload)})
          .then(function (body) {
            token = body.token;
            currentUser = body.user;
            localStorage.setItem('alternatv_chat_token', token);
            setNickname(currentUser.nickname);
            chatAccount.textContent = 'Salir';
            closeModal();
          }).catch(function (error) {
            registerForm.querySelector('.chat-form-error').textContent = error.message;
          });
      });

      loginForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var form = new FormData(loginForm);
        api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({login: form.get('login'), password: form.get('password')})
        }).then(function (body) {
          token = body.token;
          currentUser = body.user;
          localStorage.setItem('alternatv_chat_token', token);
          setNickname(currentUser.nickname);
          chatAccount.textContent = 'Salir';
          closeModal();
        }).catch(function (error) {
          loginForm.querySelector('.chat-form-error').textContent = error.message;
        });
      });
    }

    chatAccount.addEventListener('click', openAccount);

    emojiButton.addEventListener('click', function () {
      emojiMenu.hidden = !emojiMenu.hidden;
    });
    emojiMenu.addEventListener('click', function (event) {
      var emoji = event.target.dataset && event.target.dataset.emoji;
      if (!emoji) return;
      chatInput.value += emoji;
      chatInput.focus();
      emojiMenu.hidden = true;
    });

    chatForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var body = chatInput.value.trim();
      if (!body) return;
      api('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({body: body, nickname: guest})
      }).then(function (result) {
        appendMessage(result.message);
        chatInput.value = '';
      }).catch(function (error) {
        alert(error.message);
      });
    });

    if (token) {
      api('/api/auth/me').then(function (body) {
        currentUser = body.user;
        setNickname(currentUser.nickname);
        chatAccount.textContent = 'Salir';
      }).catch(function () {
        token = '';
        localStorage.removeItem('alternatv_chat_token');
        setNickname(guest);
      });
    } else {
      setNickname(guest);
    }

    loadMessages();
    if (typeof EventSource !== 'undefined') {
      var stream = new EventSource(apiOrigin + '/api/chat/stream');
      stream.onmessage = function (event) {
        try { appendMessage(JSON.parse(event.data)); } catch (_) {}
      };
    }
  }

  function ensureOverlay() {
    var overlay = document.querySelector('.nav-overlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.className = 'nav-overlay';
    overlay.hidden = true;
    document.body.appendChild(overlay);
    return overlay;
  }

  ready(function () {
    // Menú hamburguesa
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.getElementById('site-nav');
    var overlay = ensureOverlay();

    function setOpenState(isOpen) {
      if (!toggle) return;
      toggle.classList.toggle('is-open', !!isOpen);
    }

    function openNav() {
      if (!nav || !toggle) return;
      nav.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      setOpenState(true);
      overlay.hidden = false;
      document.body.classList.add('nav-open');
    }

    function closeNav() {
      if (!nav || !toggle) return;
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      setOpenState(false);
      overlay.hidden = true;
      document.body.classList.remove('nav-open');
    }

    if (toggle && nav) {
      toggle.addEventListener('click', function () {
        var isOpen = nav.classList.contains('is-open');
        if (isOpen) closeNav();
        else openNav();
      });

      // Cerrar al hacer click en un link (mobile)
      nav.addEventListener('click', function (e) {
        if (e.target && e.target.matches && e.target.matches('a')) closeNav();
      });

      // Cerrar tocando fuera
      overlay.addEventListener('click', function () {
        closeNav();
      });

      // Cerrar con Escape
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeNav();
      });

      // Cerrar si se pasa a desktop
      window.addEventListener('resize', function () {
        if (window.innerWidth > 720) closeNav();
      });
    }

    // Switch de logo (index y también el resto)
    var a = document.getElementById('site-logo-a');
    var b = document.getElementById('site-logo-b');
    if (a && b) {
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduceMotion) {
        var preload = new Image();
        preload.src = b.getAttribute('src');

        var showingB = false;
        window.setInterval(function () {
          showingB = !showingB;
          if (showingB) {
            b.classList.add('is-active');
            a.classList.remove('is-active');
          } else {
            a.classList.add('is-active');
            b.classList.remove('is-active');
          }
        }, 5000);
      }
    }

    // ── Player ─────────────────────────────────────────────────────────────
    var STREAM_URL = 'https://tv.alterna.ar/web/live.m3u8';
    var vjsPlayer = null;

    if (window.videojs && document.getElementById('alternatv')) {
      vjsPlayer = window.videojs('alternatv', {
        autoplay: true,
        muted: false,
        playsinline: true,
        responsive: true,
        fluid: true,
        techOrder: ['html5'],
        html5: {
          vhs: {
            enableLowInitialPlaylist: true,
            smoothQualityChange: true,
            overrideNative: true,
            allowSeeksWithinUnsafeLiveWindow: true
          }
        }
      });

      vjsPlayer.on('error', function () {
        console.error('[Player] Error:', vjsPlayer.error());
      });

      var playPromise = vjsPlayer.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(function (err) {
          console.log('[Player] Autoplay bloqueado:', err);
        });
      }

      // --- Botón Cast dentro de la barra de controles ---
      function createCastControl(player) {
        var bar = player && player.controlBar && player.controlBar.el && player.controlBar.el();
        if (!bar) return null;
        var btn = document.createElement('button');
        btn.className = 'vjs-cast-control vjs-control vjs-button';
        btn.type = 'button';
        btn.title = 'Enviar a TV';
        btn.setAttribute('aria-label', 'Enviar a TV');
        btn.style.display = 'none';
        btn.innerHTML =
          '<span class="vjs-icon-placeholder" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"></path></svg>' +
          '</span>';
        bar.appendChild(btn);
        return btn;
      }

      var castBtn = createCastControl(vjsPlayer);
      function setCastVisible(visible) {
        if (castBtn) castBtn.style.display = visible ? 'inline-flex' : 'none';
      }
      function castWithFramework() {
        if (!(window.cast && window.cast.framework)) return Promise.reject(new Error('Cast framework unavailable'));
        var ctx = cast.framework.CastContext.getInstance();
        return ctx.requestSession().then(function () {
          var session = ctx.getCurrentSession();
          if (!session) throw new Error('No active cast session');
          var mediaInfo = new chrome.cast.media.MediaInfo(STREAM_URL, 'application/x-mpegURL');
          mediaInfo.streamType = chrome.cast.media.StreamType.LIVE;
          var req = new chrome.cast.media.LoadRequest(mediaInfo);
          req.autoplay = true;
          return session.loadMedia(req).then(function () {
            if (vjsPlayer && !vjsPlayer.paused()) vjsPlayer.pause();
            if (castBtn) castBtn.classList.add('vjs-cast-control--active');
          });
        });
      }
      function castWithRemotePlayback() {
        var videoEl = document.getElementById('alternatv');
        if (videoEl && videoEl.remote && typeof videoEl.remote.prompt === 'function') {
          return videoEl.remote.prompt();
        }
        return Promise.reject(new Error('Remote playback unavailable'));
      }
      if (castBtn) {
        castBtn.addEventListener('click', function () {
          castWithFramework()
            .catch(function () { return castWithRemotePlayback(); })
            .catch(function () {
              alert('No se encontraron dispositivos para compartir en este momento.');
            });
        });
      }
      // Cast SDK (desktop)
      window.__castReady = function (isAvailable) {
        if (!isAvailable || !(window.cast && window.cast.framework)) return;
        setCastVisible(true);
        var ctx = cast.framework.CastContext.getInstance();
        ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, function (e) {
          if (e.sessionState === cast.framework.SessionState.SESSION_ENDED) {
            if (castBtn) castBtn.classList.remove('vjs-cast-control--active');
            if (vjsPlayer) vjsPlayer.play();
          }
        });
      };
      // Remote Playback (mobile)
      (function () {
        var videoEl = document.getElementById('alternatv');
        if (!videoEl || !videoEl.remote || typeof videoEl.remote.watchAvailability !== 'function') return;
        videoEl.remote.watchAvailability(function (available) {
          setCastVisible(!!available);
        }).catch(function () {});
      })();
    }
  });
})();
