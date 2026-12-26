package se.auroramedia.honsgarden;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** Öppnar Androids delningsmeny för text, länkar och PNG-bilder. Anropas från src/lib/androidShare.ts. */
@CapacitorPlugin(name = "NativeShare")
public class NativeSharePlugin extends Plugin {

    private boolean leftApp;

    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, call.getString("title"))
            .putExtra(Intent.EXTRA_TEXT, call.getString("text"));
        try {
            String png = call.getString("png");
            if (png != null) {
                Uri image = saveToCache(call.getString("name", "honsgarden.png"), png);
                send.setType("image/png").putExtra(Intent.EXTRA_STREAM, image).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri(null, image));
            }
            leftApp = false;
            startActivityForResult(call, Intent.createChooser(send, null), "shareClosed");
        } catch (IOException | IllegalArgumentException | ActivityNotFoundException error) {
            call.reject("Delningen kunde inte öppnas.", error);
        }
    }

    /** Menyn svarar alltid "avbruten". Bara den som valt en app har lämnat Hönsgården. */
    @ActivityCallback
    private void shareClosed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_CANCELED && !leftApp) {
            call.reject("Delningen avbröts.", "CANCELLED");
        } else {
            call.resolve();
        }
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        leftApp = true;
    }

    /** Appens FileProvider ger den valda appen läsrätt till cachemappen. */
    private Uri saveToCache(String name, String base64) throws IOException {
        File folder = new File(getContext().getCacheDir(), "delning");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Cachemappen kunde inte skapas.");
        File image = new File(folder, new File(name).getName());
        try (FileOutputStream out = new FileOutputStream(image)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
        }
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", image);
    }
}
