package com.shahab.waterreminder.wear

import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Test

class MoodTest {
    private val zone = ZoneId.of("Asia/Kolkata")
    private fun at(day: Int, hour: Int, minute: Int = 0, second: Int = 0) =
        ZonedDateTime.of(2026, 10, day, hour, minute, second, 0, zone).toInstant().toEpochMilli()

    @Test fun aTileMadeAtMidnightKnowsWhenMochiWakesAndSleeps() {
        assertEquals(listOf(at(20, 5), at(20, 22)), Mood.changes(at(20, 0, 0, 1), at(21, 0), zone))
    }
    @Test fun onlyMomentsAheadCount() {
        assertEquals(listOf(at(20, 22)), Mood.changes(at(20, 5), at(21, 0), zone))
        assertEquals(emptyList<Long>(), Mood.changes(at(20, 22), at(21, 0), zone))
        assertEquals(emptyList<Long>(), Mood.changes(at(20, 9), at(20, 12), zone))
    }
    @Test fun theMoodReallyTurnsAtThoseMoments() {
        assertEquals(Mood.SLEEP, Mood.of(0, 2000, LocalTime.of(4, 59)))
        assertEquals(Mood.WAVE, Mood.of(0, 2000, LocalTime.of(5, 0)))
        assertEquals(Mood.HELLO, Mood.of(500, 2000, LocalTime.of(21, 59)))
        assertEquals(Mood.SLEEP, Mood.of(500, 2000, LocalTime.of(22, 0)))
    }
}
