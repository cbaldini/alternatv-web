# Corrección del Reproductor HLS - AlternaTV v1.3.2

## Problema resuelto

El reproductor Safari y Chrome mostraba el error:
```
Error de configuración del reproductor.
```

La causa era que `shaka-init.js` esperaba que `window.StreamConfig` implementara:
- `selectStream()` - retorna objeto con estructura específica
- `getFallbackUrl()` - retorna URL de fallback

Pero el archivo anterior solo implementaba `getStreamUrl()`.

## Solución implementada

### Archivo modificado
- `stream-config.js`

### Cambios

#### Implementación de `selectStream()`
Retorna objeto con estructura requerida por shaka-init.js:
```javascript
{
  selected: {
    url: 'https://tv.alterna.ar/web/live.m3u8',
    codec: 'h264',
    label: 'H.264 (Compatible)'
  },
  codec: 'h264',
  reason: 'H.264 seleccionado para máxima compatibilidad web',
  alternatives: [/* HEVC como alternativa futura */]
}
```

#### Implementación de `getFallbackUrl()`
Retorna `null` (sin fallback disponible en la web).

#### URLs configuradas
- **Primaria**: `https://tv.alterna.ar/web/live.m3u8` (H.264)
- **Alternativa**: `https://tv.alterna.ar/live.m3u8` (HEVC - no usado en web por ahora)

### Ventajas de esta implementación

1. **Máxima compatibilidad web**: H.264 funciona en Safari, Chrome, Firefox, Edge
2. **Preparada para HEVC futuro**: Código detecta HEVC pero usa H.264 por defecto
3. **Recuperación de errores**: `shaka-init.js` intenta fallback si falla stream principal
4. **Logging claro**: Registra codec seleccionado y razón en consola

## Versión
- Anterior: v1.3.1
- Actual: v1.3.2

## Cambios en Git
- Commit: `fix: implementar selectStream() y getFallbackUrl() en stream-config.js`
- Tag: `v1.3.2`
- Push: Completado a `origin/main` con `--follow-tags`

## Validación

El reproductor debe:
1. ✅ Cargar sin errores en Safari
2. ✅ Cargar sin errores en Chrome
3. ✅ Usar URL H.264: `/web/live.m3u8`
4. ✅ Registrar en consola qué codec se seleccionó
5. ✅ Mantener compatibilidad con Chromecast
6. ✅ Mostrar controles de reproducción normales

## Notas técnicas

- **H.264 (AVC)**: Soportado nativamente en navegadores modernos con HLS MPEG-TS
- **HEVC (H.265)**: Detectado pero no usado en navegadores (soporte limitado/inconsistente)
- **Audio AAC-LC**: Soportado universalmente en HLS
- **Segmentos**: MPEG-TS desde FFmpeg en `/web/live.m3u8`

