# Lector de boletas (prototipo)

| Archivo | Función |
|---|---|
| `index.html`, `app.js` | Pantallas, guardado, exportación JSON/CSV y dashboard |
| `manifest.json`, `sw.js` | Instalación como PWA y caché offline de librerías |
| `motor.js` | Une los pasos: foto, código, texto y boleta |
| `imagen.js` | Recorte, sombras, inclinación y lectura de QR/PDF417 |
| `lector.js` | Ordena el texto en productos, total, fecha y RUC, y verifica |
| `lib/` | Tesseract.js 7.0.0, idioma español y ZXing |
| `pruebas/` | Pruebas unitarias en Node, boletas ficticias y medición de aciertos |

## Abrir la app
No funciona con doble clic: el navegador bloquea la carga de `lib/`. En esta carpeta:

    python -m http.server 8000

y abre http://localhost:8000. También funciona en GitHub Pages.

## Pruebas unitarias rápidas (Node.js)

    node pruebas/test_lector.js

## Repetir las pruebas con imágenes (requiere Google Chrome)

    pip install segno opencv-python numpy playwright
    cd pruebas
    python generar_boletas.py 3
    python medir_lectura.py 3

La medición original usó las semillas 3, 11, 12 y 13, más tres boletas reales que no se incluyen porque tienen datos personales.

## Cambio hecho en una librería
`lib/worker.min.js` tiene una corrección: `t.data` por `t.code` al unir los idiomas.
Sin ella, Tesseract.js no inicia cuando el idioma se carga desde un archivo propio. Si actualizas la librería, vuelve a aplicarla.
