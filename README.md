# Wohrx BDC

Prototipo de evaluación y desarrollo del desempeño (*Business Development Conversation*) del **Wohrx Global Internship Program**, conectado a **Firebase Firestore** (datos compartidos sin login de Google) en el proyecto `wohrxdbc-p1`.

## Requisitos locales

- Node.js 22+ (definido en `.nvmrc`)

```bash
npm install
npm run dev
```

Build de producción:

```bash
npm run build
```

## Configuración única en Firebase (`wohrxdbc-p1`)

No hace falta configurar Authentication ni dominios autorizados. Solo 1 paso en [console.firebase.google.com](https://console.firebase.google.com):

1. **Firestore Database:** entrá a `wohrxdbc-p1` → **Firestore Database** (base `ai-studio-wohrxbdc-081562d0-770c-4de4-930f-f029b497d50d`) → pestaña **Reglas**, pegá el contenido del archivo `firestore.rules` de este repositorio y hacé clic en **Publicar**.
2. **Inicialización en 1 clic:** abrí la app (en local o en Netlify) y elegí **"Cargar con 3 meses de ejemplo"** o **"Arrancar en limpio"** para poblar la base compartida una sola vez.

> **Nota de seguridad:** este prototipo funciona sin autenticación de usuarios para agilizar pruebas internas. Antes de usarlo con datos reales sensibles o compartirlo fuera del equipo, activá autenticación y restringí `firestore.rules` por usuario/rol.

## Despliegue en Netlify (desde GitHub)

El repositorio incluye `netlify.toml` preconfigurado para SPA con Vite:

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Node version:** `22`
- **Variables de entorno:** opcionales (el proyecto `wohrxdbc-p1` ya está preconfigurado; si querés sobreescribirlo por entorno, revisá `.env.example`).
