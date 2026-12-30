// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * MainActivity.kt: the TV's home screen. It opens when the TV starts, when
 * somebody presses Home, and from the app's icon.
 *
 * Why: Android lets no ordinary app open itself when a TV starts, but it always
 * opens the home screen (docs/product/TV-APP.md section 2).
 *
 * Never: let the TV sleep or start another screensaver over a welcome.
 */
package com.stellaxafe.amaraguest.tv

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import android.view.WindowManager

class MainActivity : Activity() {
    private lateinit var page: AmaraView

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        page = AmaraView(this, R.string.waiting) { startActivity(Intent(this, WatchActivity::class.java)) }
        setContentView(page)
    }

    // Every button goes to the page, Back too: the page lights "Exit app".
    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        page.dispatchKeyEvent(event) || event.keyCode == KeyEvent.KEYCODE_BACK

    override fun onResume() {
        super.onResume()
        page.resume()
    }

    override fun onPause() {
        page.pause()
        super.onPause()
    }

    override fun onDestroy() {
        page.close()
        super.onDestroy()
    }
}
