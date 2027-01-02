// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * AmaraView.kt: our page, filling the screen. The home screen and the
 * screensaver both show it, so they look the same and stay paired together
 * (the page keeps the TV's pairing in this app's own storage).
 *
 * Why: everything a guest sees is the web page /tv, so a change to the display
 * reaches every TV with no new app to install.
 *
 * Never: open any address but ours; show the TV's own "page not found"; leave
 * a TV with no internet and no way to its channels.
 */
package com.stellaxafe.amaraguest.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView

private const val PAGE = BuildConfig.SITE + "/tv/"
private const val RETRY_MS = 10_000L
private val LEAVE =
    setOf(KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER)
private const val BACK =
    "(document.activeElement||document.body).dispatchEvent(" +
        "new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))"

@SuppressLint("ViewConstructor", "SetJavaScriptEnabled")
class AmaraView(
    context: Context,
    words: Int,
    private val onLeave: () -> Unit,
) : FrameLayout(context) {
    private val timer = Handler(Looper.getMainLooper())
    private val host = Uri.parse(BuildConfig.SITE).host
    private var web: WebView? = null
    private var failed = false
    private val waiting = TextView(context).apply {
        setText(words)
        setTextColor(context.getColor(R.color.ivory))
        textSize = 24f
        gravity = Gravity.CENTER
    }

    init {
        setBackgroundColor(context.getColor(R.color.night))
        addView(waiting, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        open()
    }

    // ===== 1. The page =======================================================
    private fun open() {
        val view = WebView(context)
        view.setBackgroundColor(Color.TRANSPARENT)
        view.visibility = View.INVISIBLE
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            // The welcome's chime, with no press first.
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            // The page knows by this that Exit app can really leave.
            userAgentString += " AmaraGuestTV/" + BuildConfig.VERSION_NAME
        }
        view.webViewClient = Client()
        addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        web = view
        load()
    }

    private fun load() {
        failed = false
        web?.loadUrl(PAGE)
    }

    private inner class Client : WebViewClient() {
        // Our page only. "/tv/leave" is its Exit app button (web/app/tv/page.tsx).
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val to = request.url
            if (to.scheme != "https" || to.host != host) return true
            if (to.path != "/tv/leave") return false
            onLeave()
            return true
        }

        // ===== 2. No internet, or the site is not answering: wait, try again ===
        override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
            if (r.isForMainFrame) again()
        }

        override fun onReceivedHttpError(v: WebView, r: WebResourceRequest, e: WebResourceResponse) {
            if (r.isForMainFrame) again()
        }

        // A secure line that cannot be trusted, most often because the TV's own
        // date is wrong. Never let it through; wait for the date to be put right.
        override fun onReceivedSslError(v: WebView, h: SslErrorHandler, e: SslError) {
            h.cancel()
            again()
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (failed) return
            view.visibility = View.VISIBLE
            view.requestFocus()
        }

        // The TV ran out of memory and closed the page: open a fresh one,
        // instead of the whole app closing.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (view !== web) return true
            removeView(view)
            view.destroy()
            web = null
            timer.postDelayed({ if (web == null) open() }, 1000)
            return true
        }
    }

    private fun again() {
        failed = true
        web?.visibility = View.INVISIBLE
        timer.removeCallbacksAndMessages(null)
        timer.postDelayed({ load() }, RETRY_MS)
    }

    // ===== 3. The remote ======================================================
    // The page hears the arrows by itself. The middle button is sent as Enter, and
    // Back, which a web view never passes on, as Escape (shared/src/remote.ts).
    // Before the page is open, OK and Back both leave: with no internet, a TV must
    // still reach its channels and its own Wi-Fi settings.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val view = web
        if (view == null || view.visibility != View.VISIBLE) {
            val leave = event.keyCode in LEAVE
            if (leave && event.action == KeyEvent.ACTION_UP) onLeave()
            return leave
        }
        return when (event.keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0)
                    view.evaluateJavascript(BACK, null)
                true
            }
            KeyEvent.KEYCODE_DPAD_CENTER -> view.dispatchKeyEvent(
                KeyEvent(
                    event.downTime, event.eventTime, event.action, KeyEvent.KEYCODE_ENTER,
                    event.repeatCount, event.metaState, event.deviceId, event.scanCode,
                    event.flags, event.source,
                ),
            )
            else -> super.dispatchKeyEvent(event)
        }
    }

    // ===== 4. Behind another app, and gone ====================================
    fun pause() = web?.onPause()

    fun resume() {
        web?.onResume()
        if (failed) again()
    }

    fun close() {
        timer.removeCallbacksAndMessages(null)
        web?.let {
            removeView(it)
            it.destroy()
        }
        web = null
    }
}
