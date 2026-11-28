/**
 * Stream Configuration - AlternaTV
 * URLs de streaming: H.264 FFmpeg y HEVC
 */
(function() {
  'use strict';
  var STREAMS = {
    h264_ffmpeg: {
      url: 'https://tv.alterna.ar/web/live.m3u8',
      codec: 'avc1.4d401f',
      description: 'H.264 FFmpeg'
    },
    hevc: {
      url: 'https://tv.alterna.ar/live.m3u8',
      codec: 'hev1.1.6.L93.B0',
      description: 'HEVC SRS'
    }
  };
  console.log('[Stream Config] ✅ Loaded');
  console.log('  Primary: ' + STREAMS.h264_ffmpeg.url);
  console.log('  Fallback: ' + STREAMS.hevc.url);
  function selectStream() {
    return {
      selected: STREAMS.h264_ffmpeg,
      codec: 'H.264',
      fallbackUrl: STREAMS.hevc.url
    };
  }
  function getFallbackUrl() {
    return STREAMS.hevc.url;
  }
  window.StreamConfig = {
    selectStream: selectStream,
    getFallbackUrl: getFallbackUrl,
    STREAMS: STREAMS
  };
})();
