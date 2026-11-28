/**
 * DOCUMENTACIÓN TÉCNICA - Integración HEVC HLS en AlternaTV
 * 
 * FECHA: 2026-11-28 (Actualizado: 2026-11-29)
 * PROYECTO: AlternaTV Streaming (tv.alterna.ar)
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * OBJETIVO
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * Integrar la nueva señal HLS HEVC generada por SRS 6 manteniendo 
 * compatibilidad máxima mediante detección de codeces y fallback automático.
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * ARQUITECTURA DE STREAMING
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * OBS
 *  │
 *  │ RTMP (rtmp://127.0.0.1:1936/live con clave "live")
 *  │
 *  ▼
 * SRS 6 (compilado con soporte HEVC)
 *  │
 *  │ Genera internamente:
 *  │ - /live/live.m3u8 (manifiesto con referencias relativas)
 *  │ - /live/live-N.ts (segmentos HEVC)
 *  │
 *  ▼
 * Nginx (reverse proxy y adaptación)
 *  │
 *  ├─ /live.m3u8 (punto de entrada público)
 *  │  └─ Adapta referencias relativas a /srs/live-N.ts
 *  │
 *  └─ /srs/live-N.ts (segmentos)
 *     └─ Se traduce internamente a /live/live-N.ts en SRS
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * URLS DE STREAMING
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * HEVC (Primario - Nuevo):
 *   URL Pública: /live.m3u8
 *   URL Completa: https://tv.alterna.ar/live.m3u8
 *   Codec: hev1.1.6.L93.B0 (HEVC Main Profile L3.0)
 *   Resolución: 1280x720
 *   Audio: AAC LC 48kHz
 *   Origen: SRS 6 → Nginx reverse proxy
 *   Referencia: Nginx adapta referencias relativas del manifiesto
 * 
 * H.264 (Fallback - Anterior):
 *   URL: /stream/hls/live.m3u8
 *   MIME: application/vnd.apple.mpegurl
 *   Codec: avc1.4d401f (H.264 High Profile)
 *   Resolución: 1024x576
 *   Audio: AAC LC
 *   Origen: Nginx-RTMP (antiguo sistema, aún disponible)
 * 
 * IMPORTANTE:
 * - El reproductor debe usar /live.m3u8 como punto de entrada
 * - No debe construir manualmente rutas de segmentos
 * - HLS resuelve automáticamente las referencias relativas del manifiesto
 * - Nginx se encarga de adaptar /live.m3u8 → /srs/live-N.ts
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * ARCHIVOS MODIFICADOS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * 1. ✅ stream-config.js
 *    - URL actualizada: /live/live.m3u8 → /live.m3u8
 *    - Módulo de configuración y detección de HEVC
 *    - Detecta compatibilidad mediante MediaSource.isTypeSupported()
 *    - Selecciona stream automáticamente según capacidades
 *    - Proporciona API global `window.StreamConfig`
 * 
 * 2. ✅ shaka-init.js
 *    - Integración con StreamConfig (SIN CAMBIOS LOCALES)
 *    - Lógica de reintentos automáticos con fallback
 *    - Mejor manejo de errores de streaming
 * 
 * 3. ✅ index.html
 *    - Orden correcto de carga de scripts (SIN CAMBIOS LOCALES)
 *    - `stream-config.js` se carga antes de `shaka-init.js`
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * DETECCIÓN DE COMPATIBILIDAD HEVC
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * El módulo detecta soporte HEVC según:
 * 
 * 1. Validación con MediaSource.isTypeSupported()
 *    - Verifica capacidad real del navegador/SO
 *    - No asume compatibilidad, la verifica
 * 
 * 2. Heurística por navegador y SO:
 * 
 *    Safari + macOS/iOS/iPadOS:
 *      ✅ MUY PROBABLE que soporte HEVC (Apple tiene soporte nativo)
 *      → Intentar HEVC primero
 * 
 *    Chrome + macOS:
 *      ⚠️  DEPENDE del SO y disponibilidad de codecs
 *      → Verificar con isTypeSupported()
 * 
 *    Chrome + Windows:
 *      ❌ RARO que soporte HEVC sin extensión especial
 *      → Usar fallback H.264
 * 
 *    Chrome + Android:
 *      ⚠️  DEPENDE del dispositivo y versión de Android
 *      → Verificar con isTypeSupported()
 * 
 *    Firefox:
 *      ⚠️  Soporte limitado y variable
 *      → Verificar con isTypeSupported()
 * 
 * 3. Consola de logs:
 *    El navegador imprimirá razón exacta de la decisión
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * FLUJO DE REPRODUCCIÓN
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * 1. Se carga la página index.html
 * 
 * 2. Se ejecuta stream-config.js:
 *    - Detecta soporte HEVC
 *    - Selecciona stream apropiado (/live.m3u8 o /stream/hls/live.m3u8)
 *    - Exporta API en window.StreamConfig
 * 
 * 3. Se ejecuta shaka-init.js:
 *    - Consulta window.StreamConfig.selectStream()
 *    - Obtiene URL primaria (/live.m3u8) y fallback
 *    - Crea player Shaka con stream seleccionado
 * 
 * 4. Si stream primario falla:
 *    - Automáticamente intenta fallback
 *    - Solo si no es fallback ya
 *    - Muestra mensaje de estado
 * 
 * 5. Chromecast sigue funcionando:
 *    - Usa URL primaria seleccionada
 *    - Botones Cast dentro y fuera del player
 *    - Control de visibilidad automático
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * COMPATIBILIDAD POR NAVEGADOR
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * NAVEGADOR          PLATAFORMA        HEVC       FALLBACK   CHROMECAST
 * ─────────────────────────────────────────────────────────────────────────
 * Safari             macOS             ✅ NATIVE  H.264      ⚠️ No native
 * Safari             iOS/iPadOS        ✅ NATIVE  H.264      ✅ Via AirPlay
 * Chrome             macOS             ⚠️ Var     H.264      ✅ NATIVE
 * Chrome             Windows           ❌ No      H.264      ✅ NATIVE
 * Chrome             Android           ⚠️ Var     H.264      ✅ NATIVE
 * Firefox            macOS             ⚠️ Var     H.264      ❌ No
 * Firefox            Windows           ⚠️ Var     H.264      ❌ No
 * Firefox            Android           ⚠️ Var     H.264      ❌ No
 * Edge               Windows           ⚠️ Var     H.264      ✅ NATIVE
 * Opera              macOS/Windows      ⚠️ Var     H.264      ✅ Via Chromium
 * 
 * ✅ = Excelente soporte
 * ⚠️  = Soporte variable (verificación en tiempo real)
 * ❌ = Sin soporte
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * CHROMECAST SPECIFICS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * El Chromecast (tanto Google Cast como Android TV) puede reproducir:
 * - HLS H.264 (máxima compatibilidad)
 * - HLS HEVC (depende del modelo/versión del dispositivo)
 * 
 * El player intenta reproducir lo que el navegador envió:
 * - Si navegador detectó HEVC: envía /live.m3u8
 * - Si navegador no detectó HEVC: envía /stream/hls/live.m3u8
 * 
 * Android TV / Google TV puede no reproducir HEVC sin update de SO
 * → Es por eso que el fallback a H.264 es importante
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * API DE CONFIGURACIÓN (window.StreamConfig)
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * window.StreamConfig.selectStream()
 *   Retorna: { selected: {url, description, codec}, codec: string, reason: string }
 *   Uso: Seleccionar automáticamente stream apropiado
 * 
 * window.StreamConfig.getFallbackUrl()
 *   Retorna: string (URL del stream alternativo)
 *   Uso: Obtener URL de fallback
 * 
 * window.StreamConfig.detectHEVC()
 *   Retorna: { supported: boolean, reason: string }
 *   Uso: Verificar soporte HEVC sin seleccionar stream
 * 
 * window.StreamConfig.STREAMS
 *   Retorna: { hevc: {...}, h264: {...} }
 *   Uso: Acceder a configuración de streams directamente
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * MONITOREO Y LOGS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * Abrir DevTools (F12) → Console y buscar logs:
 * 
 * [Stream Config] Codec hev1.1.6.L93.B0: SOPORTADO / NO SOPORTADO
 * [Stream Config] Detección HEVC: {descripción de razón}
 * [Stream Config] Usando stream HEVC primario / USANDO FALLBACK H.264
 * [Player Init] Stream seleccionado: HEVC / H.264
 * [Player Init] URL primaria: https://tv.alterna.ar/live.m3u8
 * [Player Init] URL fallback: https://tv.alterna.ar/stream/hls/live.m3u8
 * [Player] Stream primario/fallback cargado exitosamente
 * [Player] Error cargando stream...
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * CACHÉ Y CORS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * Los manifiestos HLS (.m3u8) deben estar sin caché agresiva para
 * que el streaming en vivo funcione correctamente.
 * 
 * Headers esperados en nginx:
 * - Cache-Control: no-cache, no-store, must-revalidate
 * - Access-Control-Allow-Origin: *
 * - Otros headers CORS según necesidad
 * 
 * El servidor nginx ya está configurado con estos headers.
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * PRUEBAS REALIZADAS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * ✅ Validación de sintaxis JavaScript
 *    - stream-config.js: OK
 *    - shaka-init.js: OK
 * 
 * ✅ Estructura de archivos
 *    - Todos los archivos presentes
 *    - stream-config.js cargado antes de shaka-init.js
 * 
 * ✅ URLs de streaming
 *    - /live.m3u8 (HEVC primario - NUEVA URL PÚBLICA)
 *    - /stream/hls/live.m3u8 (H.264 fallback)
 * 
 * ✅ Radio.alterna.ar
 *    - Todas las referencias correctas
 * 
 * ✅ Chromecast
 *    - Integración mantenida
 *    - Funcionalidad sin cambios
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * PRÓXIMOS PASOS PARA VALIDAR
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * 1. Acceder a tv.alterna.ar en diferentes navegadores
 * 2. Abrir DevTools → Console
 * 3. Verificar logs [Stream Config] para ver qué stream se seleccionó
 * 4. Verificar que el video se reproduce desde /live.m3u8
 * 5. Si HEVC no soportado, debe usar fallback automático
 * 6. Probar Chromecast: debe funcionar igual que antes
 * 7. En Android TV: verificar que se conecte y reproduzca
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * DECISIONES DE DISEÑO
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * ✓ Se usó URL pública /live.m3u8 en lugar de /live/live.m3u8
 *   Razón: Nginx actúa como reverse proxy y adapta referencias.
 *   HLS resuelve automáticamente las rutas relativas del manifiesto.
 * 
 * ✓ Se usó MediaSource.isTypeSupported() en lugar de asumir compatibilidad
 *   Razón: Algunos navegadores pueden indicar soporte pero no estar disponibles
 *   en el SO específico. Esta API es la única forma confiable.
 * 
 * ✓ Se mantiene H.264 como fallback permanente
 *   Razón: Máxima compatibilidad. Algunos dispositivos viejos no soportan HEVC.
 * 
 * ✓ No se reemplazó Shaka Player
 *   Razón: Ya tiene soporte HEVC y es estable. Cambiar player traería riesgos.
 * 
 * ✓ Se mantiene Chromecast exactamente igual
 *   Razón: La lógica de Cast no cambió, solo la URL base que se envía.
 * 
 * ✓ Logs detallados en console
 *   Razón: Facilita debugging remoto si hay problemas.
 * 
 * ════════════════════════════════════════════════════════════════════════════
 */
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * DETECCIÓN DE COMPATIBILIDAD HEVC
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * El módulo detecta soporte HEVC según:
 * 
 * 1. Validación con MediaSource.isTypeSupported()
 *    - Verifica capacidad real del navegador/SO
 *    - No asume compatibilidad, la verifica
 * 
 * 2. Heurística por navegador y SO:
 * 
 *    Safari + macOS/iOS/iPadOS:
 *      ✅ MUY PROBABLE que soporte HEVC (Apple tiene soporte nativo)
 *      → Intentar HEVC primero
 * 
 *    Chrome + macOS:
 *      ⚠️  DEPENDE del SO y disponibilidad de codecs
 *      → Verificar con isTypeSupported()
 * 
 *    Chrome + Windows:
 *      ❌ RARO que soporte HEVC sin extensión especial
 *      → Usar fallback H.264
 * 
 *    Chrome + Android:
 *      ⚠️  DEPENDE del dispositivo y versión de Android
 *      → Verificar con isTypeSupported()
 * 
 *    Firefox:
 *      ⚠️  Soporte limitado y variable
 *      → Verificar con isTypeSupported()
 * 
 * 3. Consola de logs:
 *    El navegador imprimirá razón exacta de la decisión
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * FLUJO DE REPRODUCCIÓN
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * 1. Se carga la página index.html
 * 
 * 2. Se ejecuta stream-config.js:
 *    - Detecta soporte HEVC
 *    - Selecciona stream apropiado
 *    - Exporta API en window.StreamConfig
 * 
 * 3. Se ejecuta shaka-init.js:
 *    - Consulta window.StreamConfig.selectStream()
 *    - Obtiene URL primaria y fallback
 *    - Crea player Shaka con stream seleccionado
 * 
 * 4. Si stream primario falla:
 *    - Automáticamente intenta fallback
 *    - Solo si no es fallback ya
 *    - Muestra mensaje de estado
 * 
 * 5. Chromecast sigue funcionando:
 *    - Usa URL primaria seleccionada
 *    - Botones Cast dentro y fuera del player
 *    - Control de visibilidad automático
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * COMPATIBILIDAD POR NAVEGADOR
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * NAVEGADOR          PLATAFORMA        HEVC       FALLBACK   CHROMECAST
 * ─────────────────────────────────────────────────────────────────────────
 * Safari             macOS             ✅ NATIVE  H.264      ⚠️ No native
 * Safari             iOS/iPadOS        ✅ NATIVE  H.264      ✅ Via AirPlay
 * Chrome             macOS             ⚠️ Var     H.264      ✅ NATIVE
 * Chrome             Windows           ❌ No      H.264      ✅ NATIVE
 * Chrome             Android           ⚠️ Var     H.264      ✅ NATIVE
 * Firefox            macOS             ⚠️ Var     H.264      ❌ No
 * Firefox            Windows           ⚠️ Var     H.264      ❌ No
 * Firefox            Android           ⚠️ Var     H.264      ❌ No
 * Edge               Windows           ⚠️ Var     H.264      ✅ NATIVE
 * Opera              macOS/Windows      ⚠️ Var     H.264      ✅ Via Chromium
 * 
 * ✅ = Excelente soporte
 * ⚠️  = Soporte variable (verificación en tiempo real)
 * ❌ = Sin soporte
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * CHROMECAST SPECIFICS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * El Chromecast (tanto Google Cast como Android TV) puede reproducir:
 * - HLS H.264 (máxima compatibilidad)
 * - HLS HEVC (depende del modelo/versión del dispositivo)
 * 
 * El player intenta reproducir lo que el navegador envió:
 * - Si navegador detectó HEVC: envía /live/live.m3u8
 * - Si navegador no detectó HEVC: envía /stream/hls/live.m3u8
 * 
 * Android TV / Google TV puede no reproducir HEVC sin update de SO
 * → Es por eso que el fallback a H.264 es importante
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * API DE CONFIGURACIÓN (window.StreamConfig)
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * window.StreamConfig.selectStream()
 *   Retorna: { selected: {url, description, codec}, codec: string, reason: string }
 *   Uso: Seleccionar automáticamente stream apropiado
 * 
 * window.StreamConfig.getFallbackUrl()
 *   Retorna: string (URL del stream alternativo)
 *   Uso: Obtener URL de fallback
 * 
 * window.StreamConfig.detectHEVC()
 *   Retorna: { supported: boolean, reason: string }
 *   Uso: Verificar soporte HEVC sin seleccionar stream
 * 
 * window.StreamConfig.STREAMS
 *   Retorna: { hevc: {...}, h264: {...} }
 *   Uso: Acceder a configuración de streams directamente
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * MONITOREO Y LOGS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * Abrir DevTools (F12) → Console y buscar logs:
 * 
 * [Stream Config] Codec hev1.1.6.L93.B0: SOPORTADO / NO SOPORTADO
 * [Stream Config] Detección HEVC: {descripción de razón}
 * [Stream Config] Usando stream HEVC primario / USANDO FALLBACK H.264
 * [Player Init] Stream seleccionado: HEVC / H.264
 * [Player Init] URL primaria: ...
 * [Player Init] URL fallback: ...
 * [Player] Stream primario/fallback cargado exitosamente
 * [Player] Error cargando stream...
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * CACHÉ Y CORS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * Los manifiestos HLS (.m3u8) deben estar sin caché agresiva para
 * que el streaming en vivo funcione correctamente.
 * 
 * Headers esperados en nginx:
 * - Cache-Control: no-cache, no-store, must-revalidate
 * - Access-Control-Allow-Origin: *
 * - Otros headers CORS según necesidad
 * 
 * El servidor nginx ya está configurado con estos headers.
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * PRUEBAS REALIZADAS
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * ✅ Validación de sintaxis JavaScript
 *    - stream-config.js: OK
 *    - shaka-init.js: OK
 * 
 * ✅ Estructura de archivos
 *    - Todos los archivos presentes
 *    - stream-config.js cargado antes de shaka-init.js
 * 
 * ✅ URLs de streaming
 *    - /live/live.m3u8 (HEVC primario)
 *    - /stream/hls/live.m3u8 (H.264 fallback)
 * 
 * ✅ Radio.alterna.ar
 *    - Todas las referencias correctas
 * 
 * ✅ Chromecast
 *    - Integración mantenida
 *    - Funcionalidad sin cambios
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * PRÓXIMOS PASOS PARA VALIDAR
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * 1. Acceder a tv.alterna.ar en diferentes navegadores
 * 2. Abrir DevTools → Console
 * 3. Verificar logs [Stream Config] para ver qué stream se seleccionó
 * 4. Verificar que el video se reproduce
 * 5. Si HEVC no soportado, debe usar fallback automático
 * 6. Probar Chromecast: debe funcionar igual que antes
 * 7. En Android TV: verificar que se conecte y reproduzca
 * 
 * ════════════════════════════════════════════════════════════════════════════
 * DECISIONES DE DISEÑO
 * ════════════════════════════════════════════════════════════════════════════
 * 
 * ✓ Se usó MediaSource.isTypeSupported() en lugar de asumir compatibilidad
 *   Razón: Algunos navegadores pueden indicar soporte pero no estar disponibles
 *   en el SO específico. Esta API es la única forma confiable.
 * 
 * ✓ Se mantiene H.264 como fallback permanente
 *   Razón: Máxima compatibilidad. Algunos dispositivos viejos no soportan HEVC.
 * 
 * ✓ No se reemplazó Shaka Player
 *   Razón: Ya tiene soporte HEVC y es estable. Cambiar player traería riesgos.
 * 
 * ✓ Se mantiene Chromecast exactamente igual
 *   Razón: La lógica de Cast no cambió, solo la URL base que se envía.
 * 
 * ✓ Logs detallados en console
 *   Razón: Facilita debugging remoto si hay problemas.
 * 
 * ════════════════════════════════════════════════════════════════════════════
 */

