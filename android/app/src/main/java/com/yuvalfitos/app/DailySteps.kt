package com.yuvalfitos.app

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.LocalDate
import java.time.Period

const val DAYS = 7

/** One local calendar day. [count] is null when Health Connect has no data, which is not zero. */
data class DailySteps(val date: LocalDate, val count: Long?, val sources: Set<String>)

/**
 * Daily totals for the last [DAYS] days, today included, oldest first.
 *
 * This must stay an aggregate read with no data-origin filter: that is what makes Health
 * Connect de-duplicate phone, watch and Samsung Health steps by the user's source priority.
 * Summing raw StepsRecords would double count.
 */
suspend fun readDailySteps(
    client: HealthConnectClient,
    today: LocalDate = LocalDate.now(),
): List<DailySteps> {
    val first = today.minusDays(DAYS - 1L)
    val buckets = client.aggregateGroupByPeriod(
        AggregateGroupByPeriodRequest(
            metrics = setOf(StepsRecord.COUNT_TOTAL),
            // Ends at the next midnight so every bucket is a whole local day.
            timeRangeFilter = TimeRangeFilter.between(
                first.atStartOfDay(),
                today.plusDays(1).atStartOfDay(),
            ),
            timeRangeSlicer = Period.ofDays(1),
        ),
    )
    return fillDays(
        first,
        buckets.map { bucket ->
            DailySteps(
                date = bucket.startTime.toLocalDate(),
                count = bucket.result[StepsRecord.COUNT_TOTAL],
                sources = bucket.result.dataOrigins.map { it.packageName }.toSet(),
            )
        },
    )
}

/** Health Connect may omit empty days, so match buckets by date and never by position. */
internal fun fillDays(first: LocalDate, found: List<DailySteps>): List<DailySteps> {
    val byDate = found.associateBy { it.date }
    return List(DAYS) { offset ->
        val date = first.plusDays(offset.toLong())
        byDate[date] ?: DailySteps(date, null, emptySet())
    }
}

internal fun sourceLabel(packageName: String): String = when {
    packageName == "com.sec.android.app.shealth" -> "Samsung Health"
    // On-device counting: "android" before June 2026, a per-device synthetic name after.
    packageName == "android" || packageName.startsWith("com.android.healthconnect.phone.") -> "This phone"
    else -> packageName
}
