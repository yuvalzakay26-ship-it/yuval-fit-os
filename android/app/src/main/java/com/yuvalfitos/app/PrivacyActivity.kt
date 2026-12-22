package com.yuvalfitos.app

import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

/** Explains the step permission. Opened from the diagnostics screen and by Health Connect. */
class PrivacyActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (20 * resources.displayMetrics.density).toInt()
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(TextView(context).apply {
                setText(R.string.privacy_text)
                textSize = 17f
                setPadding(pad, pad, pad, pad)
            })
        })
    }
}
