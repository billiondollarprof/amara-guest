// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * HomeButton.kt: one switch in the TV's Accessibility settings that makes Amara
 * Guest the home screen: the Home button opens it, and so does the TV's own home
 * screen whenever it comes up (at start up, or when another app is closed).
 *
 * Why: most TVs refuse to change their home screen from their own menu. This is
 * how Projectivy does it, with no laptop (docs/product/TV-APP.md section 3).
 *
 * Never: read what is on the screen, or hear of any app but the TV's home screen.
 */
package com.stellaxafe.amaraguest.tv

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent

class HomeButton : AccessibilityService() {
    private var theirs = emptySet<String>()

    override fun onServiceConnected() {
        // The TV's settings also call themselves a home screen, for a moment at
        // start up. They are left alone, or nobody could open them.
        val settings = Intent(Settings.ACTION_SETTINGS).resolveActivity(packageManager)?.packageName
        theirs = packageManager.queryIntentActivities(HOME, 0)
            .map { it.activityInfo.packageName }
            .filter { it != packageName && it != settings }
            .toSet()
        if (theirs.isEmpty()) return
        serviceInfo = serviceInfo.apply { packageNames = theirs.toTypedArray() }
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode != KeyEvent.KEYCODE_HOME) return false
        if (event.action == KeyEvent.ACTION_UP) open()
        return true
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (event.packageName?.toString() in theirs) open()
    }

    override fun onInterrupt() = Unit

    private fun open() = startActivity(
        Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )

    companion object {
        private val HOME = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)

        // Is the Home button ours already, by the TV's own choice or by the switch?
        fun isOurs(context: Context): Boolean {
            val packages = context.packageManager
            if (HOME.resolveActivity(packages)?.packageName == context.packageName) return true
            val on = Settings.Secure.getString(
                context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
            ).orEmpty()
            val us = ComponentName(context, HomeButton::class.java)
            return on.split(':').any { ComponentName.unflattenFromString(it) == us }
        }
    }
}
