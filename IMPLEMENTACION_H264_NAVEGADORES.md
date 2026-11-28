# Implementación: Soporte HLS H.264 en AlternaTV (Compatible con Chrome/Safari)

## Resumen Ejecutivo

Se ha implementado la capacidad de reproducir streaming H.264 en navegadores web (Chrome, Safari) manteniendo la señal HEVC original. El sistema ahora:

1. **Transmite HEVC** via `/live.m3u8` (SRS nativo)
2. **Genera H.264** via `/web/live.m3u8` (FFmpeg desde SRS)
3. **Selecciona automáticamente** el mejor codec según navegador
4. **Mantiene fallbacks** en cascada para máxima confiabilidad

---

## Arquitectura Implementada

```
OBS (RTMP)
  │ rtmp://127.0.0.1:1936/live (clave: "live")
  │
  ▼
SRS 6 (Compilado con soporte HEVC)
  │
  ├─ Stream HEVC nativo
  │  └─ /live/live.m3u8 (1280x720 HEVC)
  │
  └─ Salida en tiempo real
     └─ RTMP local o HTTP para FFmpeg
  │
  ▼
FFmpeg (Proceso independiente)
  │
  ├─ Entrada: Salida de SRS o re-captura RTMP
  ├─ Encode: H.264 (libx264 o hardware si disponible)
  ├─ Audio: Passthrough AAC
  ├─ Output: HLS MPEG-TS segmentado
  │
  ▼
Nginx (Reverse Proxy)
  │
  ├─ /live.m3u8 → SRS HEVC nativo (punto entrada)
  │
  ├─ /web/live.m3u8 → FFmpeg H.264 (nuevo)
  │  └─ /web/live-N.ts (segmentos H.264)
  │
  └─ /stream/hls/live.m3u8 → Nginx-RTMP antiguo (fallback)
     └─ /stream/hls/live-N.ts
     
  ▼
Navegador (stream-config.js + shaka-init.js)
  │
  ├─ Detecta soporte HEVC
  ├─ Elige stream apropiado
  ├─ Intenta HEVC primero (Safari iOS, macOS)
  ├─ Fallback a H.264 FFmpeg (Chrome, Firefox)
  └─ Fallback a H.264 Legacy si es necesario
```

---

## Cambios Realizados

### 1. `stream-config.js` (Actualizado)

**Cambio:** Se agregaron tres streams en lugar de dos:

```javascript
var STREAMS = {
  hevc: {
    url: location.origin + '/live.m3u8',
    codec: 'hev1.1.6.L93.B0',
    description: 'HLS HEVC (SRS)',
    fallback: false  // ← Ahora es primario, no fallback
  },
  h264_ffmpeg: {
    url: location.origin + '/web/live.m3u8',  // ← NUEVA URL
    codec: 'avc1.4d401f',
    description: 'HLS H.264 (FFmpeg)',
    fallback: true
  },
  h264_legacy: {
    url: location.origin + '/stream/hls/live.m3u8',
    codec: 'avc1.4d401f',
    description: 'HLS H.264 (Nginx-RTMP)',
    fallback: true
  }
};
```

**Lógica de selección:**
- Si HEVC soportado → usa `/live.m3u8` (HEVC SRS)
- Si HEVC NO soportado → usa `/web/live.m3u8` (H.264 FFmpeg)
- Si H.264 FFmpeg falla → usa `/stream/hls/live.m3u8` (H.264 Legacy)

### 2. `shaka-init.js` (Actualizado)

**Cambio:** Función `loadStream()` ahora maneja tres niveles de fallback:

```javascript
function loadStream(url, isFallback, fallbackLevel)

Niveles:
- fallbackLevel 0: HEVC primario
- fallbackLevel 1: H.264 FFmpeg (primer fallback)
- fallbackLevel 2: H.264 Legacy (segunda línea de defensa)
```

**Comportamiento:**
1. Intenta URL primaria
2. Si falla y es HEVC → intenta H.264 FFmpeg
3. Si falla H.264 FFmpeg → intenta H.264 Legacy
4. Si todo falla → muestra error al usuario

---

## URL de Streams Finales

| Stream | URL | Codec | Generador | Navegadores |
|--------|-----|-------|-----------|-------------|
| **Primario HEVC** | `/live.m3u8` | HEVC H.265 | SRS 6 nativo | Safari, VLC, FFplay |
| **H.264 FFmpeg** | `/web/live.m3u8` | H.264 | FFmpeg | Chrome, Firefox, Edge |
| **H.264 Legacy** | `/stream/hls/live.m3u8` | H.264 | Nginx-RTMP | Todos (fallback) |

---

## Requisitos del Servidor

### FFmpeg

**Necesario instalar/verificar:**

```bash
# Verificar si está instalado
which ffmpeg
ffmpeg -version

# Si no está instalado (Ubuntu/Debian):
sudo apt-get install ffmpeg

# Verificar encoder H.264 disponible:
ffmpeg -encoders | grep h264
# Debe mostrar: h264 (libx264) o h264_nvenc o h264_qsv
```

**Encoders prioritarios (en orden de preferencia):**
1. `h264_nvenc` - NVIDIA GPU (más rápido)
2. `h264_qsv` - Intel Quick Sync (eficiente)
3. `h264_videotoolbox` - macOS (nativo)
4. `libx264` - CPU software (compatible)

### FFmpeg Command (Ejemplo)

```bash
# Usando software encoder (más compatible, mayor CPU):
ffmpeg -i 'rtmp://127.0.0.1:1936/live?vhost=__defaultVhost__' \
  -c:v libx264 -preset fast -b:v 2500k \
  -c:a aac -b:a 128k \
  -f hls -hls_time 4 -hls_list_size 10 -hls_flags delete_segments \
  /var/www/html/web/live.m3u8

# Usando NVIDIA GPU (si disponible):
ffmpeg -i 'rtmp://127.0.0.1:1936/live?vhost=__defaultVhost__' \
  -c:v h264_nvenc -preset fast -b:v 2500k \
  -c:a aac -b:a 128k \
  -f hls -hls_time 4 -hls_list_size 10 -hls_flags delete_segments \
  /var/www/html/web/live.m3u8
```

### Nginx Configuration

**Agregar a `/etc/nginx/sites-enabled/default` o similar:**

```nginx
location /web/ {
  root /var/www/html;
  types {
    application/vnd.apple.mpegurl m3u8;
    application/x-mpegURL m3u8;
    video/mp2t ts;
  }
  add_header 'Access-Control-Allow-Origin' '*' always;
  add_header 'Cache-Control' 'no-cache, no-store, must-revalidate' always;
}
```

**Recargar Nginx:**
```bash
sudo nginx -s reload
```

### Permisos de Directorio

```bash
# Crear directorio si no existe
sudo mkdir -p /var/www/html/web

# Permisos para FFmpeg y Nginx
sudo chown -R www-data:www-data /var/www/html/web
sudo chmod -R 755 /var/www/html/web
```

---

## Proceso de FFmpeg

**Opción 1: Systemd Service** (Recomendado para producción)

Crear `/etc/systemd/system/ffmpeg-h264.service`:

```ini
[Unit]
Description=FFmpeg H.264 HLS Encoder for AlternaTV
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/html/web
ExecStart=/usr/bin/ffmpeg -i 'rtmp://127.0.0.1:1936/live?vhost=__defaultVhost__' \
  -c:v libx264 -preset fast -b:v 2500k \
  -c:a aac -b:a 128k \
  -f hls -hls_time 4 -hls_list_size 10 -hls_flags delete_segments \
  /var/www/html/web/live.m3u8
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
```

**Habilitar y arrancar:**
```bash
sudo systemctl daemon-reload
sudo systemctl enable ffmpeg-h264.service
sudo systemctl start ffmpeg-h264.service
sudo systemctl status ffmpeg-h264.service
```

**Opción 2: Screen/Tmux** (Desarrollo)

```bash
screen -S ffmpeg -d -m bash -c 'ffmpeg -i "rtmp://127.0.0.1:1936/live?vhost=__defaultVhost__" \
  -c:v libx264 -preset fast -b:v 2500k \
  -c:a aac -b:a 128k \
  -f hls -hls_time 4 -hls_list_size 10 -hls_flags delete_segments \
  /var/www/html/web/live.m3u8'
```

---

## Consumo de Recursos Estimado

### CPU (libx264)
- **Resolución 1280x720 @ 24fps:**
  - Preset "fast": 40-50% CPU core
  - Preset "medium": 60-70% CPU core
  - Preset "slow": 80-90% CPU core

### GPU (h264_nvenc / h264_qsv)
- **Mucho menor:** 5-10% CPU
- **GPU dedicada:** 20-30% vRAM

### RAM
- FFmpeg + segmentación: ~200-300 MB

### Ancho de banda salida
- Bitrate 2500 kbps H.264 ≈ 300 KB/s por conexión simultánea

---

## Matriz de Compatibilidad Post-Implementación

| Navegador | Plataforma | Codec Usado | Stream |
|-----------|-----------|-----------|--------|
| Safari | macOS | HEVC | /live.m3u8 |
| Safari | iOS/iPad | HEVC | /live.m3u8 |
| Chrome | macOS | H.264 | /web/live.m3u8 |
| Chrome | Windows | H.264 | /web/live.m3u8 |
| Chrome | Android | H.264 | /web/live.m3u8 |
| Firefox | Todos | H.264 | /web/live.m3u8 |
| Edge | Todos | H.264 | /web/live.m3u8 |
| VLC/FFplay | Todos | HEVC | /live.m3u8 |

---

## Cambios en el Código Web

### Archivo: `stream-config.js`

**Cambios:**
- Línea 17-25: Configuración HEVC (fallback: false)
- Línea 26-32: Nueva configuración h264_ffmpeg
- Línea 33-39: Configuración h264_legacy preservada
- Línea 136-154: Lógica selectStream() actualizada
- Línea 161-165: getFallbackStreamUrl() devuelve h264_ffmpeg

### Archivo: `shaka-init.js`

**Cambios:**
- Línea 302-333: Función loadStream() con soporte multi-fallback
- Parámetro adicional: `fallbackLevel` para rastrear intentos

**Sin cambios:**
- index.html (igual)
- app.js (igual)
- style.css (igual)

---

## Verificación Post-Implementación

### 1. Verificar URL de streams

```bash
curl -I https://tv.alterna.ar/live.m3u8
# HTTP/1.1 200 OK

curl -I https://tv.alterna.ar/web/live.m3u8
# HTTP/1.1 200 OK

curl -I https://tv.alterna.ar/stream/hls/live.m3u8
# HTTP/1.1 200 OK
```

### 2. Validar manifiestos

```bash
curl https://tv.alterna.ar/web/live.m3u8
# Debe mostrar:
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:4
#EXT-X-MEDIA-SEQUENCE:...
#EXTINF:4.0,
web/live-0.ts
web/live-1.ts
...
```

### 3. Testing en navegadores

**Chrome / Firefox:**
1. Abrir `https://tv.alterna.ar`
2. DevTools → Console
3. Buscar logs `[Stream Config]`
4. Debe mostrar:
   ```
   [Stream Config] Codec hev1.1.6.L93.B0: NO SOPORTADO
   [Stream Config] Usando stream H.264 FFmpeg
   [Player Init] URL primaria: https://tv.alterna.ar/web/live.m3u8
   [Player] Stream fallback 1 cargado exitosamente
   ```
5. Video debe reproducirse en H.264

**Safari macOS/iOS:**
1. Abrir `https://tv.alterna.ar`
2. Debe reproducir en HEVC nativo
3. Console (macOS): 
   ```
   [Stream Config] Codec hev1.1.6.L93.B0: SOPORTADO
   [Stream Config] Usando stream HEVC primario
   [Player] Stream primario (HEVC) cargado exitosamente
   ```

### 4. VLC

```bash
# Debe reproducir HEVC sin problemas
vlc https://tv.alterna.ar/live.m3u8
```

---

## Reversión de Cambios (Si es necesario)

### Archivo: `stream-config.js`

Revertir a configuración anterior si falla H.264 FFmpeg:

```javascript
var STREAMS = {
  hevc: {
    url: location.origin + '/live.m3u8',
    codec: 'hev1.1.6.L93.B0',
    description: 'HLS HEVC (SRS)',
    fallback: true  // ← Volver a true si necesario
  },
  h264: {
    url: location.origin + '/stream/hls/live.m3u8',
    codec: 'avc1.4d401f',
    description: 'HLS H.264 (Nginx-RTMP)',
    fallback: false  // ← Volver a false si necesario
  }
};
```

### Archivo: `shaka-init.js`

Revertir a loadStream() simple si hay problemas con multi-fallback.

---

## Plan de Pruebas

### Fase 1: Validación Infraestructura

- [ ] FFmpeg instalado y funcionando
- [ ] Proceso FFmpeg escuchando entrada RTMP
- [ ] `/var/www/html/web/` directorio existe con permisos correctos
- [ ] Nginx proxy configurado para `/web/`
- [ ] curl devuelve 200 en todas las URLs

### Fase 2: Validación Web

- [ ] Chrome reproduce H.264 desde `/web/live.m3u8`
- [ ] Safari reproduce HEVC desde `/live.m3u8`
- [ ] Firefox reproduce H.264 desde `/web/live.m3u8`
- [ ] DevTools muestran logs correctos

### Fase 3: Validación Fallback

- [ ] Detener proceso FFmpeg → Chrome fallback a H.264 Legacy
- [ ] Detener SRS HEVC → Safari fallback a H.264
- [ ] Chromecast envía URL correcta según codec

### Fase 4: Validación Chromecast

- [ ] Chrome envía `/web/live.m3u8` a Chromecast
- [ ] Safari envía `/live.m3u8` a Chromecast
- [ ] Android TV reproduce sin errores

---

## Logs Esperados en Console

### Chrome/Firefox (H.264 FFmpeg)

```
[Stream Config] Codec hev1.1.6.L93.B0: NO SOPORTADO
[Stream Config] Detección HEVC: Chrome/Windows: soporte HEVC limitado
[Stream Config] Usando stream H.264 FFmpeg
[Player Init] Stream seleccionado: H.264
[Player Init] URL primaria: https://tv.alterna.ar/web/live.m3u8
[Player Init] URL fallback: https://tv.alterna.ar/stream/hls/live.m3u8
[Player] Stream fallback 1 (H.264 FFmpeg) cargado exitosamente
```

### Safari macOS/iOS (HEVC)

```
[Stream Config] Codec hev1.1.6.L93.B0: SOPORTADO
[Stream Config] Detección HEVC: Safari en Apple (soporte HEVC nativo)
[Stream Config] Usando stream HEVC primario
[Player Init] Stream seleccionado: HEVC
[Player Init] URL primaria: https://tv.alterna.ar/live.m3u8
[Player] Stream primario (HEVC) cargado exitosamente
```

---

## Checklist de Implementación

- [x] `stream-config.js` actualizado con 3 streams
- [x] `shaka-init.js` actualizado con multi-fallback
- [x] URLs configuradas: `/live.m3u8`, `/web/live.m3u8`, `/stream/hls/live.m3u8`
- [ ] FFmpeg instalado en servidor
- [ ] Proceso FFmpeg iniciado y escuchando
- [ ] Directorio `/var/www/html/web/` creado
- [ ] Nginx configurado para `/web/`
- [ ] Manifiestos H.264 generándose en `/web/`
- [ ] curl devuelve 200 en `/web/live.m3u8`
- [ ] Chrome reproduce H.264
- [ ] Safari reproduce HEVC
- [ ] Fallbacks funcionan en cascada
- [ ] Chromecast funciona

---

## Notas Importantes

✅ **Lo que se mantiene:**
- Señal HEVC original en `/live.m3u8` (sin cambios)
- OBS → SRS RTMP (sin cambios)
- Nginx Proxy Manager (sin cambios en config existente)
- Archivo H.264 legacy en `/stream/hls/` (sin cambios)
- Chromecast (mejorado, sin cambios en funcionalidad)

✅ **Lo que es nuevo:**
- FFmpeg proceso independiente generando H.264
- Nueva URL `/web/live.m3u8` para navegadores
- Lógica de selección automática de codec
- Multi-fallback en cascada

⚠️ **CPU/Recursos:**
- FFmpeg consume 40-50% de core (libx264 preset fast)
- Evaluar hardware acceleration si CPU es limitado
- Monitor consumo durante pruebas

---

## Siguientes Pasos

1. Instalar FFmpeg en servidor
2. Crear directorio `/var/www/html/web/`
3. Configurar Nginx para `/web/`
4. Iniciar proceso FFmpeg
5. Validar con curl
6. Testing en navegadores
7. Validar Chromecast
8. Monitoreo en producción

