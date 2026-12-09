package ir.smartbeton.sangshecan.sitelab

import android.app.Activity
import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

class OrbitPrintBridge(private val activity: Activity) {
  private var activePrintWebView: WebView? = null

  @JavascriptInterface
  fun printHtml(html: String, jobName: String) {
    val safeName = jobName.ifBlank { "ORBIT-LAB-Report" }
    activity.runOnUiThread {
      if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread

      val webView = WebView(activity)
      webView.settings.javaScriptEnabled = false
      webView.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(
          view: WebView?,
          request: WebResourceRequest?,
        ): Boolean = false

        override fun onPageFinished(view: WebView?, url: String?) {
          if (view == null || activity.isFinishing || activity.isDestroyed) return
          val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
          val adapter = view.createPrintDocumentAdapter(safeName)
          val attrs = PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
            .build()
          printManager.print(safeName, adapter, attrs)
        }
      }

      activePrintWebView = webView
      webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
    }
  }
}
