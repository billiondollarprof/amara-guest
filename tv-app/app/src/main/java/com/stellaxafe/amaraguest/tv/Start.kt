// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * Start.kt: brings Amara Guest forward when the TV starts and when its screen
 * comes on, whatever was open before it slept.
 *
 * Why: Anthony's plan: the TV shows Amara Guest when it is switched on.
 *
 * Never: come forward while somebody is watching. Only a start or a wake does.
 */
package com.stellaxafe.amaraguest.tv

import android.app.Application
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.provider.Settings

// Android 10 and newer stops an app opening itself, unless it may "display over
// other apps". setup-tv.sh gives that once.
private fun comeForward(context: Context) {
    if (!Settings.canDrawOverlays(context)) return
    context.startActivity(
        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
}

class TvApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Android sends this only to an app already running, so it is listened
        // for here and not in the manifest.
        registerReceiver(
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) = comeForward(context)
            },
            IntentFilter(Intent.ACTION_SCREEN_ON),
        )
    }
}

class StartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) comeForward(context)
    }
}
