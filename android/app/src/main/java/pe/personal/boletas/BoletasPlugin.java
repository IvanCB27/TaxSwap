package pe.personal.boletas;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Environment;
import android.util.AtomicFile;
import android.util.Base64;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Puente entre la web y Android. Hace solo lo que el WebView no puede: leer texto con ML Kit,
 * guardar en un archivo privado y exportar.
 *
 * POR QUÉ un plugin propio: el plugin público de ML Kit incluye los modelos chino, japonés, coreano y
 * devanagari, que solo suman peso. Aquí va únicamente el latino, dentro del APK, sin descargas.
 */
@CapacitorPlugin(name = "Boletas")
public class BoletasPlugin extends Plugin {

    private TextRecognizer lector; // se crea una vez: cargar el modelo es lo más lento

    private AtomicFile archivo() {
        // AtomicFile: si la app se cierra a mitad de una escritura, se conserva la versión anterior
        return new AtomicFile(new File(getContext().getFilesDir(), "boletas.json"));
    }

    /** Recibe un JPEG en base64 y devuelve cada palabra con su posición y confianza (0 a 100). */
    @PluginMethod
    public void leer(PluginCall call) {
        String b64 = call.getString("imagen");
        if (b64 == null) {
            call.reject("Falta la imagen");
            return;
        }
        byte[] datos;
        try {
            datos = Base64.decode(b64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Imagen no válida", e);
            return;
        }
        final Bitmap bm = BitmapFactory.decodeByteArray(datos, 0, datos.length);
        if (bm == null) {
            call.reject("Imagen no válida");
            return;
        }
        if (lector == null) lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        lector
            .process(InputImage.fromBitmap(bm, 0))
            .addOnSuccessListener((texto) -> {
                JSArray palabras = new JSArray();
                for (Text.TextBlock bloque : texto.getTextBlocks()) {
                    for (Text.Line linea : bloque.getLines()) {
                        for (Text.Element e : linea.getElements()) {
                            Rect r = e.getBoundingBox();
                            if (r == null) continue;
                            JSObject o = new JSObject();
                            o.put("t", e.getText());
                            o.put("c", Math.round(e.getConfidence() * 100));
                            o.put("x0", r.left);
                            o.put("y0", r.top);
                            o.put("x1", r.right);
                            o.put("y1", r.bottom);
                            palabras.put(o);
                        }
                    }
                }
                call.resolve(new JSObject().put("palabras", palabras));
            })
            .addOnFailureListener((e) -> call.reject("No se pudo leer el texto", e))
            .addOnCompleteListener((t) -> bm.recycle());
    }

    @PluginMethod
    public void cargar(PluginCall call) {
        AtomicFile a = archivo();
        JSObject r = new JSObject();
        // Se comprueba también la copia de AtomicFile, por si quedó una escritura a medias
        try {
            r.put("datos", new String(a.readFully(), StandardCharsets.UTF_8));
        } catch (java.io.FileNotFoundException e) {
            // primera vez: todavía no hay datos
        } catch (IOException e) {
            call.reject("No se pudieron leer los gastos", e);
            return;
        }
        call.resolve(r);
    }

    @PluginMethod
    public void guardar(PluginCall call) {
        String datos = call.getString("datos");
        if (datos == null) {
            call.reject("Faltan los datos");
            return;
        }
        AtomicFile a = archivo();
        FileOutputStream s = null;
        try {
            s = a.startWrite();
            s.write(datos.getBytes(StandardCharsets.UTF_8));
            a.finishWrite(s);
            call.resolve();
        } catch (IOException e) {
            if (s != null) a.failWrite(s);
            call.reject("No se pudo guardar", e);
        }
    }

    /** El usuario elige dónde guardar. No hace falta permiso de almacenamiento. */
    @PluginMethod
    public void exportar(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(call.getString("mime", "text/plain"));
        i.putExtra(Intent.EXTRA_TITLE, call.getString("nombre", "boletas.txt"));
        startActivityForResult(call, i, "alExportar");
    }

    @ActivityCallback
    private void alExportar(PluginCall call, ActivityResult res) {
        if (call == null) return;
        Uri uri = res.getData() == null ? null : res.getData().getData();
        if (res.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("ok", false));
            return;
        }
        try (OutputStream s = getContext().getContentResolver().openOutputStream(uri)) {
            if (s == null) throw new IOException("sin acceso al destino");
            s.write(call.getString("texto", "").getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            call.reject("No se pudo exportar", e);
            return;
        }
        call.resolve(new JSObject().put("ok", true));
    }

    /** Capacitor deja cada foto de la cámara en la carpeta de la app. Se borra después de leerla. */
    @PluginMethod
    public void borrarFotos(PluginCall call) {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] fotos = dir == null ? null : dir.listFiles((d, n) -> n.startsWith("JPEG_"));
        if (fotos != null) for (File f : fotos) if (!f.delete()) Log.w("Boletas", "Quedó una foto temporal sin borrar");
        call.resolve();
    }

    /** Solo para la prueba automática del emulador: deja el resultado en el registro del sistema. */
    @PluginMethod
    public void registrar(PluginCall call) {
        Log.i("BOLETAS_PRUEBA", call.getString("texto", ""));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (lector != null) lector.close();
        lector = null;
    }
}
