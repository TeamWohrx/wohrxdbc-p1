# Guía rápida del repositorio — Wohrx BDC

Guía de referencia técnica para conectarse al repositorio desde **Google AI Studio** (o entorno local) y trabajar libremente con **Firebase** y **Netlify**.

## 1. Conexión desde Google AI Studio o local

1. Aceptá la invitación de colaborador en el repositorio de GitHub.
2. En [aistudio.google.com](https://aistudio.google.com), elegí **Import from GitHub** y seleccioná este repositorio (o clonalo localmente con `git clone`).
3. Creá la rama que consideres necesaria para tus cambios o trabajá según el flujo que acuerde el equipo, y abrí un Pull Request o mergeá a `main` cuando corresponda.

## 2. Comandos útiles

```bash
npm install
npm run dev      # servidor local en puerto 3000
npm run lint     # verificación TypeScript (tsc --noEmit)
npm run build    # build de producción en dist/
```

## 3. Firebase compartido (`wohrxdbc-p1`)

- La app apunta por defecto a **`wohrxdbc-p1`** (base Firestore `ai-studio-wohrxbdc-081562d0-770c-4de4-930f-f029b497d50d`, sin Google Auth en modo prototipo).
- Si necesitás apuntar a otro proyecto o base para pruebas aisladas, podés sobreescribir las variables `VITE_FIREBASE_*` en un `.env.local` (ver `.env.example`, ignorado por Git).
- Si modificás `firestore.rules`, recordá validar con `npx eslint firestore.rules` y publicar las reglas en Firebase Console.

## 4. Despliegue en Netlify

- `netlify.toml` ya configura Node 22, `npm run build`, carpeta `dist` y redirect SPA (`/* -> /index.html`).
- Cada Pull Request genera automáticamente un **Deploy Preview** en Netlify y cada push/merge a `main` actualiza producción.
