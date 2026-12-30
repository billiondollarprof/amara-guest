// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * WatchActivity.kt: where "Exit app" leads: TV channels, HDMI, and every app on
 * this TV, in one list for the remote. Back returns to Amara Guest.
 *
 * Why: when Amara Guest is the home screen, the TV's own home is hidden behind
 * it, so a guest who wants to watch must have a way there in one press.
 *
 * Never: show a way in that this TV does not have.
 */
package com.stellaxafe.amaraguest.tv

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.media.tv.TvContract
import android.media.tv.TvInputInfo
import android.media.tv.TvInputManager
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup.LayoutParams
import android.widget.Button
import android.widget.GridLayout
import android.widget.TextView

private const val ACROSS = 4

class WatchActivity : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        setContentView(R.layout.watch)
        val grid = findViewById<GridLayout>(R.id.ways)
        grid.columnCount = ACROSS
        ways().forEach { (name, intent) -> grid.addView(tile(name, intent)) }
        grid.getChildAt(0)?.requestFocus()
    }

    // ===== 1. What this TV has ================================================
    private fun ways(): List<Pair<String, Intent>> {
        val list = mutableListOf<Pair<String, Intent>>()
        val inputs = (getSystemService(TV_INPUT_SERVICE) as? TvInputManager)?.tvInputList.orEmpty()
        val channels = Intent(Intent.ACTION_VIEW, TvContract.Channels.CONTENT_URI)
        if (inputs.any { !it.isPassthroughInput } && channels.resolveActivity(packageManager) != null)
            list += getString(R.string.channels) to channels
        inputs.filter { it.type == TvInputInfo.TYPE_HDMI && it.isPassthroughInput }.forEach {
            val uri = TvContract.buildChannelUriForPassthroughInput(it.id)
            list += it.loadLabel(this).toString() to Intent(Intent.ACTION_VIEW, uri)
        }
        // The TV's settings are the last button, so they are not listed twice.
        val settings = Intent(Settings.ACTION_SETTINGS)
        val theirs = settings.resolveActivity(packageManager)?.packageName
        val shown = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
        packageManager.queryIntentActivities(shown, 0)
            .filter { it.activityInfo.packageName !in listOf(packageName, theirs) }
            .map { it.loadLabel(packageManager).toString() to it.activityInfo }
            .sortedBy { it.first.lowercase() }
            .forEach { (name, app) ->
                list += name to Intent(shown)
                    .setClassName(app.packageName, app.name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        list += getString(R.string.settings) to settings
        // Shown to whoever sets the TV up, and gone once it is done.
        if (!HomeButton.isOurs(this))
            list += getString(R.string.make_home) to Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        return list
    }

    // ===== 2. One button =======================================================
    private fun tile(name: String, intent: Intent) = Button(this, null, 0, R.style.Way).apply {
        text = name
        val gap = resources.getDimensionPixelSize(R.dimen.gap)
        layoutParams = GridLayout.LayoutParams(
            GridLayout.spec(GridLayout.UNDEFINED),
            GridLayout.spec(GridLayout.UNDEFINED, 1f),
        ).apply {
            width = 0
            height = LayoutParams.WRAP_CONTENT
            setMargins(gap, gap, gap, gap)
        }
        setOnClickListener {
            try {
                startActivity(intent)
                finish()
            } catch (_: ActivityNotFoundException) {
                refused()
            } catch (_: SecurityException) {
                refused()
            }
        }
    }

    private fun refused() {
        findViewById<TextView>(R.id.line).setText(R.string.refused)
    }
}
