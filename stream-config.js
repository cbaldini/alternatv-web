/**
 * Stream Configuration - AlternaTV
 * Detección de compatibilidad HEVC y selección automática de stream
 */
(function() {
  'use strict';

  // URLs de streaming disponibles
  var STREAMS = {
    h264: {
      url: 'https://tv.alterna.ar/web/live.m3u8',
      codec: 'h264',
      label: 'H.264 (Compatible)'
    },
    hevc: {
      url: 'https://tv.alterna.ar/live.m3u8',
      codec: 'hevc',
      label: 'HEVC H.265 (Óptimo)'
    }
  };

  /**
   * Detecta si el navegador soporta HLS con video HEVC
   * Retorna true si puede reproducir HEVC, false si solo soporta H.264
   */
  function canPlayHEVC() {
    // Verificación de Canvas para detectar HEVC
    // HEVC es nativo en Safari y algunos navegadores con soporte HW
    var video = document.createElement('video');
    if (!video.canPlayType) return false;

    // Cheque para HEVC con different codecs y perfiles
    var hevcVariants = [
      'video/mp2t;codecs="hev1.1.6.L93.B0"', // HEVCv1 Main profile
      'video/mp2t;codecs="hevc"',             // HEVCv1 (generic)
      'application/vnd.apple.mpegurl;codecs="hevc"'
    ];

    for (var i = 0; i < hevcVariants.length; i++) {
      var support = video.canPlayType(hevcVariants[i]);
      if (support === 'probably' || support === 'maybe') {
        console.log('[Stream Config] ✅ HEVC soportado:', hevcVariants[i]);
        return true;
      }
    }

    console.log('[Stream Config] ⚠️ HEVC no soportado por este navegador');
    return false;
  }

  /**
   * Selecciona el stream más compatible
   * Retorna un objeto con estructura esperada por shaka-init.js
   */
  function selectStream() {
    var selected;
    var reason;

    // Siempre usar H.264 para máxima compatibilidad
    // (HEVC aún no funciona confiablemente en navegadores)
    selected = STREAMS.h264;
    reason = 'H.264 seleccionado para máxima compatibilidad web';

    console.log('[Stream Config] ✅ Loaded');
    console.log('[Stream Config] Stream seleccionado:', selected.label);
    console.log('[Stream Config] Razón:', reason);

    return {
      selected: selected,
      codec: selected.codec,
      reason: reason,
      alternatives: [STREAMS.hevc]
    };
  }

  /**
   * Retorna URL de fallback si el stream principal falla
   */
  function getFallbackUrl() {
    // Si el primario es H.264, no hay fallback disponible
    // (HEVC está disponible pero no es estable para web)
    return null;
  }

  /**
   * Retorna el stream actual para compatibilidad hacia atrás
   */
  function getStreamUrl() {
    return selectStream().selected.url;
  }

  // Exportar al contexto global
  window.StreamConfig = {
    selectStream: selectStream,
    getFallbackUrl: getFallbackUrl,
    getStreamUrl: getStreamUrl
  };

})();
