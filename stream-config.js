/**
 * Stream Configuration - AlternaTV
 * URL principal de streaming HLS H.264
 */
(function() {
  'use strict';

  var STREAM_URL = 'https://tv.alterna.ar/web/live.m3u8';

  console.log('[Stream Config] ✅ Loaded');
  console.log('  URL: ' + STREAM_URL);

  window.StreamConfig = {
    getStreamUrl: function() {
      return STREAM_URL;
    }
  };
})();
