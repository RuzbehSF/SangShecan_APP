package ir.smartbeton.sangshecan.sitelab

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private lateinit var scannerController: DocumentScannerController
  private lateinit var printBridge: OrbitPrintBridge

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    scannerController = DocumentScannerController(this)
    printBridge = OrbitPrintBridge(this)
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    scannerController.attachWebView(webView)
    webView.addJavascriptInterface(scannerController.bridge, "OrbitNativeScanner")
    webView.addJavascriptInterface(printBridge, "OrbitNativePrint")
  }

  override fun onDestroy() {
    if (::scannerController.isInitialized) {
      scannerController.destroy()
    }
    super.onDestroy()
  }
}
