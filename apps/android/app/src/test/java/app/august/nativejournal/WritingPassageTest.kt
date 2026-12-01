package app.august.nativejournal

import app.august.nativejournal.data.*
import org.junit.Assert.*
import org.junit.Test

class WritingPassageTest {
    @Test fun unfinishedSentencesAreHighlightedWhileTyping() {
        val text = "I feel grateful today"
        val passage = writingPassages(text).single()
        assertEquals(PassageKind.Reflection, passage.kind)
        assertEquals(text, text.substring(passage.start, passage.end))
    }

    @Test fun plansEventsAndFeelingsKeepTheirOwnAccurateRanges() {
        val text = "  Need to finish my portfolio.\nDentist appointment tomorrow. I feel proud"
        val passages = writingPassages(text)
        assertEquals(listOf(PassageKind.Task, PassageKind.Event, PassageKind.Reflection), passages.map { it.kind })
        passages.forEach { assertEquals(it.text, text.substring(it.start, it.end)) }
        assertTrue(writingPassages("I cancelled the meeting").isEmpty())
        assertTrue(writingPassages("").isEmpty())
    }
}
