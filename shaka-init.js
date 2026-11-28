// Inicialización de Shaka Player con soporte Chromecast y controles pro

function showCastStatus(msg, color) {
  var container = document.getElementById('shaka-player-container');
  var diag = document.getElementById('cast-diagnose-msg');
  if (!diag) {
    diag = document.createElement('div');
    diag.id = 'cast-diagnose-msg';
    diag.style.margin = '8px 0 0 0';
    diag.style.fontSize = '15px';
    diag.style.textAlign = 'center';
    diag.style.color = color || '#fff';
    container.parentNode.appendChild(diag);
  }
  diag.textContent = msg;
}

function addUniversalCastButton(player, video, container, streamUrl, retries) {
  var bar = container.querySelector('.shaka-controls-container .shaka-control-bar');
  if (!bar) {
    // Si la barra no está lista, reintentar hasta 10 veces
    if ((retries || 0) < 10) setTimeout(function() {
      addUniversalCastButton(player, video, container, streamUrl, (retries || 0) + 1);
    }, 300);
    return;
  }
  if (bar.querySelector('.universal-cast-btn')) return;
  var btn = document.createElement('button');
  btn.className = 'universal-cast-btn';
  btn.title = 'Enviar a TV (Chromecast)';
  btn.setAttribute('aria-label', 'Enviar a TV (Chromecast)');
  btn.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" fill="currentColor"/></svg>';
  bar.appendChild(btn);

  // Estado visual
  function setActive(active) {
    btn.style.color = active ? '#4fc3f7' : '#fff';
    if (active) btn.classList.add('cast-active');
    else btn.classList.remove('cast-active');
  }

  // Click: abrir diálogo Cast y enviar stream
  btn.addEventListener('click', function () {
    if (window.cast && window.cast.framework) {
      var ctx = cast.framework.CastContext.getInstance();
      ctx.requestSession().then(function () {
        var session = ctx.getCurrentSession();
        if (!session) return;
        var mediaInfo = new chrome.cast.media.MediaInfo(streamUrl, 'application/vnd.apple.mpegurl');
        mediaInfo.streamType = chrome.cast.media.StreamType.LIVE;
        var meta = new chrome.cast.media.GenericMediaMetadata();
        meta.title = 'AlternaTV · En vivo';
        meta.images = [{ url: location.origin + '/logoalternatv.png' }];
        mediaInfo.metadata = meta;
        var req = new chrome.cast.media.LoadRequest(mediaInfo);
        req.autoplay = true;
        session.loadMedia(req).then(function () {
          setActive(true);
          if (player) player.pause && player.pause();
        }).catch(function(err){
          console.error('Cast: error loading media on session:', err);
          showCastStatus('Error al iniciar reproducción en el tele: ' + (err && err.message ? err.message : String(err)), '#ffb3b3');
        });
      }).catch(function(e){
        console.warn('Cast: requestSession failed', e);
      });
    } else {
      alert('No se detectó el SDK de Google Cast. Usá Chrome o Chromium.');
    }
  });

  // Cambiar color si hay sesión activa
  if (window.cast && window.cast.framework) {
    var ctx = cast.framework.CastContext.getInstance();
    ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, function (e) {
      setActive(e.sessionState === cast.framework.SessionState.SESSION_STARTED || e.sessionState === cast.framework.SessionState.SESSION_RESUMED);
      if (e.sessionState === cast.framework.SessionState.SESSION_ENDED && player) player.play && player.play();
    });
  }
}

function injectFloatingCastButton(streamUrl) {
  var container = document.getElementById('shaka-player-container');
  if (!container || document.getElementById('floating-cast-btn')) return;
  var btn = document.createElement('button');
  btn.id = 'floating-cast-btn';
  btn.className = 'floating-cast-btn';
  btn.title = 'Enviar a TV (Chromecast)';
  btn.setAttribute('aria-label', 'Enviar a TV (Chromecast)');
  btn.innerHTML = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" fill="currentColor"/></svg>';
  // El posicionamiento y estilos están en CSS (style.css)
  container.style.position = 'relative';
  container.appendChild(btn);

  btn.addEventListener('click', function () {
    if (window.cast && window.cast.framework) {
      var ctx = cast.framework.CastContext.getInstance();
      ctx.requestSession().then(function () {
        var session = ctx.getCurrentSession();
        if (!session) return;
        var mediaInfo = new chrome.cast.media.MediaInfo(streamUrl, 'application/vnd.apple.mpegurl');
        mediaInfo.streamType = chrome.cast.media.StreamType.LIVE;
        var meta = new chrome.cast.media.GenericMediaMetadata();
        meta.title = 'AlternaTV · En vivo';
        meta.images = [{ url: location.origin + '/logoalternatv.png' }];
        mediaInfo.metadata = meta;
        var req = new chrome.cast.media.LoadRequest(mediaInfo);
        req.autoplay = true;
        session.loadMedia(req).then(function(){
          // ok
        }).catch(function(err){
          console.error('Cast floating btn error loading media:', err);
          showCastStatus('Error en reproducción remota: ' + (err && err.message ? err.message : String(err)), '#ffb3b3');
        });
      }).catch(function(e){
        console.warn('Cast: requestSession failed', e);
      });
    } else {
      alert('No se detectó el SDK de Google Cast. Usá Chrome o Chromium.');
    }
  });
}

function isCastSupportedBrowser() {
  var ua = navigator.userAgent;
  // Chrome, Chromium, Edge (no Safari, no Firefox)
  return /Chrome\//.test(ua) && !/EdgA|OPR|YaBrowser|SamsungBrowser|CriOS|FxiOS|Version\/.*Safari/.test(ua);
}

function setCastButtonVisibility(visible) {
  // Si el navegador no es compatible, nunca mostrar el botón
  if (!isCastSupportedBrowser()) visible = false;
  var btn = document.getElementById('floating-cast-btn');
  var barBtn = document.querySelector('.universal-cast-btn');
  if (btn) btn.style.display = visible ? 'flex' : 'none';
  if (barBtn) barBtn.style.display = visible ? 'inline-flex' : 'none';

  // Diagnóstico visual fuera del player
  var legend = document.getElementById('cast-legend-diagnose');
  if (!legend) {
    // Insertar después de 'live-sub'
    var liveSub = document.querySelector('.live-sub');
    if (liveSub && !document.getElementById('cast-legend-diagnose')) {
      legend = document.createElement('div');
      legend.id = 'cast-legend-diagnose';
      legend.style.margin = '8px 0 0 0';
      legend.style.fontSize = '13px';
      legend.style.color = '#fff';
      legend.style.background = 'rgba(0,0,0,0.65)';
      legend.style.borderRadius = '8px';
      legend.style.padding = '4px 10px';
      legend.style.display = 'none';
      liveSub.parentNode.insertBefore(legend, liveSub.nextSibling);
    }
  }
  // Ocultar la leyenda si los controles están ocultos
  var container = document.getElementById('shaka-player-container');
  var controls = container && container.querySelector('.shaka-controls-container');
  var controlsVisible = controls && !controls.classList.contains('shaka-hidden');
  if (!controlsVisible) {
    if (legend) legend.style.display = 'none';
  } else if (!visible) {
    if (!isCastSupportedBrowser()) {
      if (legend) { legend.textContent = 'Cast oculto: navegador no compatible'; legend.style.display = 'block'; }
    } else if (!window.__castDevicesAvailable) {
      if (legend) { legend.textContent = 'Cast oculto: no hay dispositivos'; legend.style.display = 'block'; }
    } else {
      if (legend) { legend.textContent = 'Cast oculto: controles ocultos'; legend.style.display = 'block'; }
    }
  } else {
    if (legend) legend.style.display = 'none';
  }
}

// Ocultar Cast si los controles están ocultos
function syncCastWithControls() {
  var container = document.getElementById('shaka-player-container');
  var controls = container && container.querySelector('.shaka-controls-container');
  if (!controls) return;
  var visible = !controls.classList.contains('shaka-hidden');
  // Solo mostrar Cast si hay dispositivos y los controles están visibles
  if (window.__castDevicesAvailable) {
    setCastButtonVisibility(visible);
  } else {
    setCastButtonVisibility(false);
  }
}

// Escuchar cambios de disponibilidad de dispositivos Cast
function monitorCastAvailability() {
  if (window.cast && window.cast.framework) {
    var ctx = cast.framework.CastContext.getInstance();
    function update() {
      var state = ctx.getCastState();
      // Devices available if state is not NO_DEVICES_AVAILABLE
      var available = (state !== cast.framework.CastState.NO_DEVICES_AVAILABLE);
      window.__castDevicesAvailable = available;
      syncCastWithControls();
    }
    ctx.addEventListener(cast.framework.CastContextEventType.CAST_STATE_CHANGED, update);
    update();
  } else {
    window.__castDevicesAvailable = false;
    setCastButtonVisibility(false);
  }
}

// Hook para visibilidad de controles
function monitorControlsVisibility() {
  var container = document.getElementById('shaka-player-container');
  var controls = container && container.querySelector('.shaka-controls-container');
  if (!controls) return;
  var observer = new MutationObserver(syncCastWithControls);
  observer.observe(controls, { attributes: true, attributeFilter: ['class'] });
}

function initShakaPlayer() {
  if (!window.shaka) {
    alert('No se pudo cargar el reproductor de video.');
    return;
  }

  var video = document.getElementById('shaka-player');
  var container = document.getElementById('shaka-player-container');

  // ──────────────────────────────────────────────────────────────
  // SELECCIONAR STREAM CON DETECCIÓN DE COMPATIBILIDAD HEVC
  // ──────────────────────────────────────────────────────────────

  if (!window.StreamConfig) {
    console.error('StreamConfig no cargado');
    alert('Error de configuración del reproductor.');
    return;
  }

  var streamSelection = window.StreamConfig.selectStream();
  var manifestUri = streamSelection.selected.url;
  var fallbackUri = window.StreamConfig.getFallbackUrl();

  console.log('[Player Init] Stream seleccionado:', streamSelection.codec);
  console.log('[Player Init] URL primaria:', manifestUri);
  console.log('[Player Init] URL fallback:', fallbackUri);
  console.log('[Player Init] Razón:', streamSelection.reason);

  // Quitar controles nativos si los hubiera
  video.removeAttribute('controls');

  // Inicializar Shaka Player (nuevo método)
  shaka.polyfill.installAll();
  if (!shaka.Player.isBrowserSupported()) {
    alert('Tu navegador no soporta video streaming moderno.');
    return;
  }

  // Crear el player y la UI Overlay
  var player = new shaka.Player();
  player.attach(video);

  // Solo una instancia de UI Overlay
  var ui;
  if (!container.classList.contains('shaka-initialized')) {
    ui = new shaka.ui.Overlay(player, container, video);
    container.classList.add('shaka-initialized');
    ui.configure({
      addBigPlayButton: true,
      controlPanelElements: [
        'play_pause', 'time_and_duration', 'mute', 'volume', 'spacer',
        'fullscreen', 'overflow_menu' // quitamos 'cast' nativo
      ],
      seekBarColors: {
        base: 'rgba(255,255,255,0.2)',
        buffered: 'rgba(255,255,255,0.4)',
        played: '#d20000'
      }
    });
  } else {
    ui = container.querySelector('.shaka-controls-container');
  }

  // Inyectar botón Cast universal SIEMPRE visible (pero su visibilidad real depende de availability)
  addUniversalCastButton(player, video, container, manifestUri, 0);

  // Inyectar botón Cast flotante arriba a la derecha del reproductor
  injectFloatingCastButton(manifestUri);

  // Monitor de disponibilidad de dispositivos Cast
  setTimeout(monitorCastAvailability, 1200);
  // Monitor de visibilidad de controles
  setTimeout(monitorControlsVisibility, 1500);

  // Diagnóstico Cast (opcional)
  setTimeout(function() {
    var castBtn = container.querySelector('.universal-cast-btn');
    if (castBtn) {
      castBtn.title = 'Enviar a TV (Chromecast)';
    }
  }, 2000);

  // ──────────────────────────────────────────────────────────────
  // CARGAR STREAM CON RECUPERACIÓN DE ERRORES
  // ──────────────────────────────────────────────────────────────

  var fallbackAttempts = {
    primary: streamSelection.selected.url,     // H.264 FFmpeg
    fallback1: streamSelection.additionalFallback, // HEVC
    fallback2: window.StreamConfig.STREAMS.h264_legacy.url  // H.264 Legacy
  };

  console.log('[Player] Configuración de fallbacks:');
  console.log('  Primary:', fallbackAttempts.primary);
  console.log('  Fallback 1:', fallbackAttempts.fallback1);
  console.log('  Fallback 2:', fallbackAttempts.fallback2);

  function loadStream(url, isFallback, fallbackLevel) {
    fallbackLevel = fallbackLevel || 0;

    console.log('[Player] Intentando cargar stream (nivel ' + fallbackLevel + '):', url);

    return player.load(url).then(function() {
      video.style.background = 'black';
      var streamType;
      if (fallbackLevel === 0) streamType = 'primario (H.264 FFmpeg)';
      else if (fallbackLevel === 1) streamType = 'fallback 1 (HEVC)';
      else if (fallbackLevel === 2) streamType = 'fallback 2 (H.264 Legacy)';
      else streamType = 'fallback (' + streamSelection.codec + ')';

      console.log('[Player] ✅ Stream ' + streamType + ' cargado exitosamente: ' + url);
    }).catch(function(error) {
      console.error('[Player] ❌ Error cargando stream (nivel ' + fallbackLevel + ')');
      console.error('  URL:', url);
      console.error('  Error:', error.message);

      // Si es H.264 FFmpeg y falló, intentar HEVC
      if (fallbackLevel === 0 && fallbackAttempts.fallback1) {
        console.log('[Player] H.264 FFmpeg falló. Intentando fallback 1 (HEVC)...');
        video.style.background = '#333';
        showCastStatus('Intentando conexión alternativa HEVC...', '#999');
        return loadStream(fallbackAttempts.fallback1, true, 1);
      }

      // Si es HEVC y falló, intentar H.264 Legacy
      if (fallbackLevel === 1 && fallbackAttempts.fallback2) {
        console.log('[Player] HEVC falló. Intentando fallback 2 (H.264 Legacy)...');
        video.style.background = '#333';
        showCastStatus('Intentando segunda alternativa H.264 Legacy...', '#999');
        return loadStream(fallbackAttempts.fallback2, true, 2);
      }

      // Si todo falló
      console.error('[Player] ❌ Todos los streams fallaron');
      video.style.background = '#300';
      showCastStatus('No se pudo cargar ningún stream. Verificá conexión y servidor.', '#ffb3b3');
    });
  }

  loadStream(manifestUri, false);
}

document.addEventListener('DOMContentLoaded', initShakaPlayer);
