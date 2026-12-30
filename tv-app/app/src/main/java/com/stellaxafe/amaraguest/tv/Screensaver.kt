// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * Screensaver.kt: the same page as the TV's screensaver, for a TV left idle in
 * another app. Any button closes it and the guest is back where they were.
 *
 * Why: Anthony, 2026-12-30: "sideload it for it to show in screensaver."
 *
 * Never: keep the page running once the screensaver has closed.
 */
package com.stellaxafe.amaraguest.tv

import android.service.dreams.DreamService

class Screensaver : DreamService() {
    private var page: AmaraView? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = false
        isFullscreen = true
        isScreenBright = true
        page = AmaraView(this, R.string.waiting_quiet) { finish() }.also { setContentView(it) }
    }

    override fun onDetachedFromWindow() {
        page?.close()
        page = null
        super.onDetachedFromWindow()
    }
}
