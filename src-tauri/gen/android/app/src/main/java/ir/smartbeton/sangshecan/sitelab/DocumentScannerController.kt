package ir.smartbeton.sangshecan.sitelab

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.lang.ref.WeakReference
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.roundToInt

class DocumentScannerController(private val activity: MainActivity) {

  companion object {
    private const val SCANS_SUBDIR = "mlkit_scans"
    private const val MAX_DIMENSION = 1600
    private const val JPEG_QUALITY = 85
    private const val STALE_TTL_MS = 60L * 60L * 1000L // 1 hour
    private val TOKEN_REGEX = Regex("^[a-zA-Z0-9_-]{8,64}$")
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val executor: ExecutorService = Executors.newSingleThreadExecutor()
  private val lock = Any()

  private var webViewRef: WeakReference<WebView>? = null
  private var activeRequestId: String? = null

  private val launcher: ActivityResultLauncher<IntentSenderRequest> =
    activity.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
      val reqId = synchronized(lock) {
        val current = activeRequestId
        activeRequestId = null
        current
      } ?: return@registerForActivityResult

      if (result.resultCode == Activity.RESULT_CANCELED) {
        emitJson(
          JSONObject()
            .put("requestId", reqId)
            .put("status", "cancelled")
        )
        return@registerForActivityResult
      }

      if (result.resultCode != Activity.RESULT_OK) {
        emitError(reqId, "SCANNER_FAILED", "Document scan did not complete (code=${result.resultCode}).")
        return@registerForActivityResult
      }

      val scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.data)
      val imageUri = scanResult?.pages?.firstOrNull()?.imageUri
      if (imageUri == null) {
        emitError(reqId, "SCANNER_FAILED", "No scanned page image was returned.")
        return@registerForActivityResult
      }

      processScannedUri(reqId, imageUri)
    }

  val bridge: OrbitDocumentScannerBridge = OrbitDocumentScannerBridge(this)

  fun attachWebView(webView: WebView) {
    webViewRef = WeakReference(webView)
  }

  fun isAvailable(): Boolean {
    return try {
      GoogleApiAvailability.getInstance()
        .isGooglePlayServicesAvailable(activity) == ConnectionResult.SUCCESS
    } catch (_: Throwable) {
      false
    }
  }

  fun startScan(requestId: String) {
    val cleanRequestId = requestId.trim()
    if (cleanRequestId.isEmpty()) return

    synchronized(lock) {
      if (activeRequestId != null) {
        emitError(cleanRequestId, "BUSY", "Another document scan is already in progress.")
        return
      }
      if (!isAvailable()) {
        emitError(cleanRequestId, "UNAVAILABLE", "Google Play Services is not available on this device.")
        return
      }
      activeRequestId = cleanRequestId
    }

    mainHandler.post {
      try {
        val options = GmsDocumentScannerOptions.Builder()
          .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
          .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
          .setPageLimit(1)
          .setGalleryImportAllowed(true)
          .build()

        val scanner = GmsDocumentScanning.getClient(options)
        scanner.getStartScanIntent(activity)
          .addOnSuccessListener { intentSender ->
            try {
              launcher.launch(IntentSenderRequest.Builder(intentSender).build())
            } catch (launchErr: Throwable) {
              clearActiveRequest()
              emitError(cleanRequestId, "SCANNER_FAILED", launchErr.localizedMessage ?: "Failed to launch scanner.")
            }
          }
          .addOnFailureListener { err ->
            clearActiveRequest()
            emitError(cleanRequestId, "SCANNER_FAILED", err.localizedMessage ?: "ML Kit scanner unavailable.")
          }
      } catch (err: Throwable) {
        clearActiveRequest()
        emitError(cleanRequestId, "SCANNER_FAILED", err.localizedMessage ?: "Failed to initialize scanner.")
      }
    }
  }

  fun consumeScanBase64(scanToken: String): String? {
    if (!TOKEN_REGEX.matches(scanToken)) {
      return null
    }
    val scansDir = File(activity.cacheDir, SCANS_SUBDIR)
    val file = File(scansDir, "$scanToken.jpg")
    if (!file.exists() || !file.isFile) {
      return null
    }
    return try {
      val bytes = file.readBytes()
      Base64.encodeToString(bytes, Base64.NO_WRAP)
    } catch (_: Throwable) {
      null
    } finally {
      file.delete()
    }
  }

  fun destroy() {
    clearActiveRequest()
    webViewRef?.clear()
    webViewRef = null
    executor.shutdownNow()
  }

  private fun clearActiveRequest() {
    synchronized(lock) {
      activeRequestId = null
    }
  }

  private fun processScannedUri(requestId: String, imageUri: Uri) {
    executor.execute {
      try {
        val scansDir = File(activity.cacheDir, SCANS_SUBDIR)
        if (!scansDir.exists()) {
          scansDir.mkdirs()
        }
        pruneStaleFiles(scansDir)

        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        activity.contentResolver.openInputStream(imageUri)?.use { stream ->
          BitmapFactory.decodeStream(stream, null, bounds)
        } ?: run {
          emitError(requestId, "SCANNER_FAILED", "Unable to open scanned image stream.")
          return@execute
        }

        val srcWidth = bounds.outWidth
        val srcHeight = bounds.outHeight
        if (srcWidth <= 0 || srcHeight <= 0) {
          emitError(requestId, "SCANNER_FAILED", "Invalid scanned image dimensions.")
          return@execute
        }

        var sampleSize = 1
        while (max(srcWidth / sampleSize, srcHeight / sampleSize) > MAX_DIMENSION * 2) {
          sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val decoded = activity.contentResolver.openInputStream(imageUri)?.use { stream ->
          BitmapFactory.decodeStream(stream, null, decodeOpts)
        } ?: run {
          emitError(requestId, "SCANNER_FAILED", "Unable to decode scanned image.")
          return@execute
        }

        val longest = max(decoded.width, decoded.height)
        val finalBitmap: Bitmap = if (longest > MAX_DIMENSION) {
          val scale = MAX_DIMENSION.toFloat() / longest.toFloat()
          val targetW = max(1, (decoded.width * scale).roundToInt())
          val targetH = max(1, (decoded.height * scale).roundToInt())
          Bitmap.createScaledBitmap(decoded, targetW, targetH, true).also { scaled ->
            if (scaled !== decoded) {
              decoded.recycle()
            }
          }
        } else {
          decoded
        }

        val token = UUID.randomUUID().toString().replace("-", "")
        val outFile = File(scansDir, "$token.jpg")
        val finalWidth = finalBitmap.width
        val finalHeight = finalBitmap.height

        try {
          FileOutputStream(outFile).use { out ->
            finalBitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)
          }
        } finally {
          finalBitmap.recycle()
        }

        emitJson(
          JSONObject()
            .put("requestId", requestId)
            .put("status", "ok")
            .put("scanToken", token)
            .put("mimeType", "image/jpeg")
            .put("width", finalWidth)
            .put("height", finalHeight)
            .put("sizeBytes", outFile.length())
        )
      } catch (err: Throwable) {
        emitError(requestId, "SCANNER_FAILED", err.localizedMessage ?: "Failed to process scanned document.")
      }
    }
  }

  private fun pruneStaleFiles(scansDir: File) {
    val cutoff = System.currentTimeMillis() - STALE_TTL_MS
    scansDir.listFiles()?.forEach { file ->
      if (file.isFile && file.lastModified() < cutoff) {
        file.delete()
      }
    }
  }

  private fun emitError(requestId: String, code: String, message: String?) {
    emitJson(
      JSONObject()
        .put("requestId", requestId)
        .put("status", "error")
        .put("code", code)
        .put("message", message ?: "Unknown scanner error")
    )
  }

  private fun emitJson(payload: JSONObject) {
    val jsonLiteral = payload.toString()
    mainHandler.post {
      val webView = webViewRef?.get() ?: return@post
      val script = "window.__orbitNativeScannerCallback && window.__orbitNativeScannerCallback($jsonLiteral);"
      webView.evaluateJavascript(script, null)
    }
  }
}

class OrbitDocumentScannerBridge(private val controller: DocumentScannerController) {
  @JavascriptInterface
  fun isAvailable(): Boolean = controller.isAvailable()

  @JavascriptInterface
  fun startScan(requestId: String) {
    controller.startScan(requestId)
  }

  @JavascriptInterface
  fun consumeScanBase64(scanToken: String): String? {
    return controller.consumeScanBase64(scanToken)
  }
}
