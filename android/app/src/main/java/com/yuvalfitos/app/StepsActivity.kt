package com.yuvalfitos.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.lifecycle.lifecycleScope
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** Proof-of-concept screen: shows what Health Connect returns. Stores, logs and sends nothing. */
class StepsActivity : ComponentActivity() {

    private val permission = HealthPermission.getReadPermission(StepsRecord::class)
    private lateinit var output: TextView
    private lateinit var grantButton: Button
    private var readJob: Job? = null

    private val requestPermission =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
            refresh()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (20 * resources.displayMetrics.density).toInt()

        output = TextView(this).apply {
            typeface = Typeface.MONOSPACE
            textSize = 15f
            setTextIsSelectable(true)
            setPadding(0, pad, 0, pad)
        }
        grantButton = button("Allow reading steps") { requestPermission.launch(setOf(permission)) }

        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(TextView(context).apply {
                text = getString(R.string.steps_name)
                textSize = 24f
            })
            addView(output)
            addView(grantButton)
            addView(button("Refresh") { refresh() })
            addView(button("Health Connect settings") { openHealthConnect() })
            addView(button("Privacy") {
                startActivity(Intent(context, PrivacyActivity::class.java))
            })
        }
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(column)
        })
    }

    // Also covers returning from Health Connect after changing access or priorities.
    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        readJob?.cancel()
        readJob = lifecycleScope.launch {
            grantButton.isEnabled = false
            output.text = "Reading…"
            output.text = try {
                load()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                "Read failed: ${e.javaClass.simpleName}\n${e.message.orEmpty()}"
            }
        }
    }

    private suspend fun load(): String {
        val status = HealthConnectClient.getSdkStatus(this)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            return "Health Connect is not available (status $status)."
        }
        val client = HealthConnectClient.getOrCreate(this)
        if (permission !in client.permissionController.getGrantedPermissions()) {
            grantButton.isEnabled = true
            return "Step access is not allowed yet.\n\n" +
                "If the button does nothing, Android has stopped showing the request. " +
                "Open Health Connect settings and allow Steps for Fit OS there."
        }
        return format(readDailySteps(client))
    }

    private fun format(days: List<DailySteps>): String {
        val dayFormat = DateTimeFormatter.ofPattern("EEE dd MMM", Locale.ENGLISH)
        val rows = days.reversed().joinToString("\n\n") { day ->
            val count = day.count?.let { String.format(Locale.ENGLISH, "%,d", it) } ?: "no data"
            val sources = day.sources.map(::sourceLabel).distinct().sorted().joinToString()
            "${dayFormat.format(day.date)}  ${count.padStart(8)}" +
                if (sources.isEmpty()) "" else "\n  $sources"
        }
        val time = LocalTime.now().truncatedTo(ChronoUnit.SECONDS)
        return "$rows\n\nRead at $time, ${ZoneId.systemDefault()}\nToday is still counting."
    }

    private fun openHealthConnect() {
        try {
            startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        } catch (_: ActivityNotFoundException) {
            output.text = "Could not open it. Search for Health Connect in Settings."
        }
    }

    private fun button(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        setOnClickListener { onClick() }
    }
}
