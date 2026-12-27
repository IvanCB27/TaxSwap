# Boletas para Android (Capacitor + ML Kit)

| Carpeta | Contenido |
|---|---|
| `web/` | La app. Es lo que se edita. También funciona en el navegador (con Tesseract) |
| `web/nativo.js` | Unión entre la web y Android |
| `android/` | Proyecto Android. El código propio está en `BoletasPlugin.java` |
| `scripts/` | Preparación de archivos y prueba en el emulador |
| `.github/workflows/apk.yml` | Compila el APK y lo prueba en un emulador |

## 1. Subir a GitHub (repositorio nuevo y privado)

    git init -b main
    git add .
    git commit -m "Primera versión"
    git remote add origin https://github.com/USUARIO/boletas.git
    git push -u origin main

Usa git, no la subida por la web: la web omite con facilidad la carpeta oculta `.github`.

## 2. Ver el resultado (pestaña Actions)
- `boletas-apk`: el instalador.
- `prueba-emulador`: capturas y aciertos de ML Kit con 24 boletas ficticias.

## 3. Firma propia (antes de usarla con gastos reales)
Sin firma propia, cada APK lleva una firma distinta y Android no permite actualizar sin desinstalar, lo que borra los datos.

    keytool -genkeypair -v -keystore firma.jks -alias boletas -keyalg RSA -keysize 4096 -validity 10000
    base64 -w0 firma.jks > firma.txt

En GitHub: Settings > Secrets and variables > Actions, crea:
- `FIRMA_BASE64`: contenido de `firma.txt`
- `FIRMA_CLAVE`: la contraseña elegida

Guarda `firma.jks` y la contraseña fuera del repositorio. Si se pierden, no podrás actualizar la app instalada.

## Decisiones
- **Sin permiso de internet.** La compilación falla si alguna librería lo vuelve a agregar.
- **Gastos en un archivo privado de la app**, sin copia automática a la nube. No tiene cifrado propio: lo protegen el aislamiento y el cifrado de Android.
- **Las fotos se borran** después de leerlas.
- **ZXing lee el código** en la app; ML Kit lee el texto.
