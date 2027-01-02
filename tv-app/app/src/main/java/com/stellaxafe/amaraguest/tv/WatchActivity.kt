// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * WatchActivity.kt: where "Exit app" leads: TV channels, HDMI, and the apps on
 * this TV, in one list for the remote. Back returns to Amara Guest.
 *
 * The last button, For hotel staff, opens the same page with what a guest has
 * no business with: TV settings, the Play Store, Set as home (Anthony,
 * 2026-12-30: "You are putting Play Store. Do they watch Play Store?").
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
import android.widget.Space
import android.widget.TextView

private const val ACROSS = 4

private const val FOR_STAFF = "staff"

// On every Google TV, and nothing a guest came to watch.
private val STAFF_APPS = setOf("com.android.vending", "com.google.android.play.games")

class WatchActivity : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        setContentView(R.layout.watch)
        val grid = findViewById<GridLayout>(R.id.ways)
        grid.columnCount = ACROSS
        val staff = intent.getBooleanExtra(FOR_STAFF, false)
        if (staff) findViewById<TextView>(R.id.title).setText(R.string.staff)
        val ways = if (staff) staffWays() else guestWays()
        ways.forEach { (name, way) -> grid.addView(tile(name, way, !staff)) }
        // Empty places keep every button one size, and start a new row for staff.
        while (grid.childCount % ACROSS != 0) grid.addView(Space(this), place(0))
        if (!staff) {
            val more = Intent(this, WatchActivity::class.java).putExtra(FOR_STAFF, true)
            grid.addView(tile(getString(R.string.staff), more, false))
        }
        grid.getChildAt(0)?.requestFocus()
    }

    // ===== 1. What this TV has ================================================
    private fun guestWays(): List<Pair<String, Intent>> {
        val list = mutableListOf<Pair<String, Intent>>()
        val inputs = (getSystemService(TV_INPUT_SERVICE) as? TvInputManager)?.tvInputList.orEmpty()
        val channels = Intent(Intent.ACTION_VIEW, TvContract.Channels.CONTENT_URI)
        if (inputs.any { !it.isPassthroughInput } && channels.resolveActivity(packageManager) != null)
            list += getString(R.string.channels) to channels
        inputs.filter { it.type == TvInputInfo.TYPE_HDMI && it.isPassthroughInput }.forEach {
            val uri = TvContract.buildChannelUriForPassthroughInput(it.id)
            // The name the hotel gave it in the TV's settings, when it gave one.
            val name = it.loadCustomLabel(this) ?: it.loadLabel(this)
            list += name.toString() to Intent(Intent.ACTION_VIEW, uri)
        }
        val settings = Intent(Settings.ACTION_SETTINGS).resolveActivity(packageManager)?.packageName
        return list + apps { it != settings && it !in STAFF_APPS }
    }

    private fun staffWays(): List<Pair<String, Intent>> {
        val list = mutableListOf(getString(R.string.settings) to Intent(Settings.ACTION_SETTINGS))
        // Gone once it is done.
        if (!HomeButton.isOurs(this))
            list += getString(R.string.make_home) to Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        return list + apps { it in STAFF_APPS }
    }

    private fun apps(wanted: (String) -> Boolean): List<Pair<String, Intent>> {
        val shown = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
        return packageManager.queryIntentActivities(shown, 0)
            .filter { it.activityInfo.packageName != packageName && wanted(it.activityInfo.packageName) }
            .map { it.loadLabel(packageManager).toString() to it.activityInfo }
            .sortedBy { it.first.lowercase() }
            .map { (name, app) ->
                name to Intent(shown)
                    .setClassName(app.packageName, app.name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
    }

    // ===== 2. One button =======================================================
    private fun tile(name: String, way: Intent, leave: Boolean) = Button(this, null, 0, R.style.Way).apply {
        text = name
        layoutParams = place(LayoutParams.WRAP_CONTENT)
        setOnClickListener {
            try {
                startActivity(way)
                if (leave) finish()
            } catch (_: ActivityNotFoundException) {
                refused()
            } catch (_: SecurityException) {
                refused()
            }
        }
    }

    private fun place(tall: Int): GridLayout.LayoutParams {
        val gap = resources.getDimensionPixelSize(R.dimen.gap)
        return GridLayout.LayoutParams(
            GridLayout.spec(GridLayout.UNDEFINED),
            GridLayout.spec(GridLayout.UNDEFINED, 1f),
        ).apply {
            width = 0
            height = tall
            setMargins(gap, gap, gap, gap)
        }
    }

    private fun refused() {
        findViewById<TextView>(R.id.line).setText(R.string.refused)
    }
}
