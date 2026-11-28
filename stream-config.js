/**
 * Stream Configuration and HEVC Compatibility Detection
 *
 * Este módulo maneja:
 * - Detección de compatibilidad HEVC en el navegador
 * - Selección automática de stream (HEVC primario o H.264 fallback)
 * - URLs de streaming con soporte CORS
 */

(function() {
  'use strict';

  // ────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE STREAMS
  // ────────────────────────────────────────────────────────────────

  var STREAMS = {
    // Stream HEVC desde SRS 6 (punto de entrada público Nginx)
    // NOTA: Usando como fallback hasta verificar que SRS genera video HEVC
    hevc: {
      url: (location.protocol === 'file:' ? 'https://tv.alterna.ar' : location.origin) + '/live.m3u8',
      mimeType: 'application/vnd.apple.mpegurl',
      codec: 'hev1.1.6.L93.B0',  // HEVC Main Profile
      description: 'HLS HEVC (SRS)',
      fallback: true  // Ahora es fallback
    },
    // Stream H.264 generado por FFmpeg desde SRS (compatible con navegadores)
    h264_ffmpeg: {
      url: (location.protocol === 'file:' ? 'https://tv.alterna.ar' : location.origin) + '/web/live.m3u8',
      mimeType: 'application/vnd.apple.mpegurl',
      codec: 'avc1.4d401f',  // H.264 High Profile
      description: 'HLS H.264 (FFmpeg)',
      fallback: false  // Ahora es primario
    },
    // Stream H.264 anterior (Nginx-RTMP) - fallback adicional
    h264_legacy: {
      url: (location.protocol === 'file:' ? 'https://tv.alterna.ar' : location.origin) + '/stream/hls/live.m3u8',
      mimeType: 'application/vnd.apple.mpegurl',
      codec: 'avc1.4d401f',  // H.264 High Profile
      description: 'HLS H.264 (Nginx-RTMP)',
      fallback: true
    }
  };

  // Log URLs al inicializar
  console.log('[Stream Config] URLs configuradas:');
  console.log('  HEVC:', STREAMS.hevc.url);
  console.log('  H.264 FFmpeg:', STREAMS.h264_ffmpeg.url);
  console.log('  H.264 Legacy:', STREAMS.h264_legacy.url);

  // ────────────────────────────────────────────────────────────────
  // DETECCIÓN DE COMPATIBILIDAD
  // ────────────────────────────────────────────────────────────────

  /**
   * Verifica si el navegador puede reproducir un codec específico en HLS
   * @param {string} codec - Código MIME del codec (ej: 'hev1.1.6.L93.B0')
   * @returns {boolean} true si el codec es soportado
   */
  function isCodecSupported(codec) {
    if (!window.MediaSource) {
      console.warn('[Stream Config] MediaSource API no disponible');
      return false;
    }

    // Construir MIME type completo para validación
    var mimeType = 'application/vnd.apple.mpegurl; codecs="' + codec + '"';

    try {
      var supported = MediaSource.isTypeSupported(mimeType);
      console.log('[Stream Config] Codec ' + codec + ': ' + (supported ? 'SOPORTADO' : 'NO SOPORTADO'));
      return supported;
    } catch (e) {
      console.warn('[Stream Config] Error verificando codec ' + codec + ':', e.message);
      return false;
    }
  }

  /**
   * Detecta compatibilidad HEVC del navegador
   * Considera: navegador, SO, disponibilidad de hardware
   * @returns {Object} { supported: boolean, reason: string }
   */
  function detectHEVCSupport() {
    var ua = navigator.userAgent;
    var platform = navigator.platform || '';
    var supported;
    var reason;

    // Safari en macOS, iOS, iPadOS (Apple tiene soporte HEVC nativo)
    if (/Safari/.test(ua) && /Mac|iPhone|iPad/.test(platform)) {
      supported = isCodecSupported(STREAMS.hevc.codec);
      reason = supported
        ? 'Safari en Apple (soporte HEVC nativo)'
        : 'Safari en Apple (codec no disponible)';
    }
    // Chrome en macOS (soporte limitado, depende de disponibilidad del SO)
    else if (/Chrome/.test(ua) && /Mac/.test(platform)) {
      supported = isCodecSupported(STREAMS.hevc.codec);
      reason = supported
        ? 'Chrome/macOS con soporte HEVC'
        : 'Chrome/macOS sin soporte HEVC';
    }
    // Chrome en Windows (raro, Windows típicamente no soporta HEVC sin extensión)
    else if (/Chrome/.test(ua) && /Windows/.test(platform)) {
      supported = false;
      reason = 'Chrome/Windows: soporte HEVC limitado';
    }
    // Chrome en Android (depende del dispositivo y versión)
    else if (/Chrome/.test(ua) && /Android/.test(ua)) {
      supported = isCodecSupported(STREAMS.hevc.codec);
      reason = supported
        ? 'Chrome/Android con soporte HEVC'
        : 'Chrome/Android sin soporte HEVC';
    }
    // Firefox (soporte limitado en algunos SO)
    else if (/Firefox/.test(ua)) {
      supported = isCodecSupported(STREAMS.hevc.codec);
      reason = supported
        ? 'Firefox con soporte HEVC'
        : 'Firefox sin soporte HEVC';
    }
    // Otros navegadores
    else {
      supported = isCodecSupported(STREAMS.hevc.codec);
      reason = 'Navegador desconocido; soporte HEVC: ' + (supported ? 'SÍ' : 'NO');
    }

    return {
      supported: supported,
      reason: reason
    };
  }

  /**
   * Selecciona el stream más apropiado según soporte del navegador
   * @returns {Object} Stream seleccionado con URL y metadata
   */
  function selectStream() {
    console.log('[Stream Config] Usando stream H.264 FFmpeg como primario');
    return {
      selected: STREAMS.h264_ffmpeg,
      codec: 'H.264',
      reason: 'H.264 FFmpeg (primario - compatible en navegadores)',
      fallbackAvailable: true,
      additionalFallback: STREAMS.h264_legacy.url  // Fallback adicional es H.264 Legacy
    };
  }

  /**
   * Obtiene la URL del stream alternativo (fallback)
   * @returns {string} URL del stream alternativo (HEVC)
   */
  function getFallbackStreamUrl() {
    return STREAMS.hevc.url;  // Fallback primero es HEVC
  }

  /**
   * Obtiene todas las URLs de stream disponibles
   * @returns {Object} Objeto con URLs: { primary: string, fallback: string }
   */
  function getStreamUrls() {
    var selection = selectStream();
    return {
      primary: selection.selected.url,
      fallback: getFallbackStreamUrl(),
      codec: selection.codec,
      reason: selection.reason
    };
  }

  // ────────────────────────────────────────────────────────────────
  // EXPORTAR API GLOBAL
  // ────────────────────────────────────────────────────────────────

  window.StreamConfig = {
    selectStream: selectStream,
    getFallbackUrl: getFallbackStreamUrl,
    detectHEVC: detectHEVCSupport,
    STREAMS: STREAMS
  };

  console.log('[Stream Config] Módulo cargado. Uso: window.StreamConfig');
})();

