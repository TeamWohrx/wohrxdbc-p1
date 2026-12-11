# Wohrx BDC

Plataforma interna de evaluación y desarrollo del desempeño (*Business Development Conversation*) del **Wohrx Global Internship Program**.

## Requisitos locales

- Node.js 22+ (definido en `.nvmrc`)

```bash
npm install
npm run dev
```

Para generar el build de producción:

```bash
npm run build
```

## Despliegue en Netlify (desde GitHub)

El repositorio incluye `netlify.toml` preconfigurado para SPA con Vite:

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Node version:** `22`
- **Variables de entorno:** no requiere ninguna (no usa APIs externas ni claves privadas).

Al conectar el repositorio de GitHub en Netlify (*Add new site → Import an existing project*), Netlify detecta automáticamente la configuración de `netlify.toml` y publica cada push a `main`.

> **Nota sobre los datos:** esta versión utiliza persistencia local en el navegador (`localStorage`). Cada persona verá y guardará cambios únicamente en su propio navegador hasta que se conecte una base de datos compartida.
