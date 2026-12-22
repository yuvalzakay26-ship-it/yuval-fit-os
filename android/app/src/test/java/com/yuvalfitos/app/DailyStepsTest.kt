package com.yuvalfitos.app

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class DailyStepsTest {
    @Test
    fun omittedDaysStayNullAndDoNotShiftOthers() {
        val first = LocalDate.of(2026, 12, 28) // window crosses a year boundary
        val found = listOf(
            DailySteps(LocalDate.of(2027, 1, 3), 900, setOf("android")),
            DailySteps(LocalDate.of(2026, 12, 29), 5000, setOf("android")),
            DailySteps(LocalDate.of(2026, 12, 31), 0, emptySet()),
        )

        val days = fillDays(first, found)

        assertEquals(List(7) { first.plusDays(it.toLong()) }, days.map { it.date })
        assertEquals(listOf(null, 5000L, null, 0L, null, null, 900L), days.map { it.count })
    }
}
