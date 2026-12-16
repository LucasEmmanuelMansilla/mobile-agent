package dev.baqueano.agentos.core

/** Prepares text for the voice: what TextToSpeech would read badly is removed or rephrased. */
object SpeechText {
  const val MAX_LENGTH = 400

  private val markdown = Regex("[*_`#]+")
  private val breadcrumb = Regex("\\s*›\\s*")
  private val whitespace = Regex("\\s+")

  /** Clean text to speak, or null when there is nothing worth saying. */
  fun clean(raw: String): String? {
    val text = raw
      .replace(markdown, "")
      .replace(breadcrumb, ", ")
      .replace(whitespace, " ")
      .trim()
    if (text.isEmpty()) return null
    return if (text.length <= MAX_LENGTH) text else cut(text)
  }

  /** Cuts at the last sentence end within the limit, else at the last word. */
  private fun cut(text: String): String {
    val head = text.take(MAX_LENGTH)
    val sentenceEnd = head.lastIndexOfAny(charArrayOf('.', '!', '?'))
    if (sentenceEnd > MAX_LENGTH / 2) return head.take(sentenceEnd + 1)
    val wordEnd = head.lastIndexOf(' ')
    return if (wordEnd > 0) head.take(wordEnd) else head
  }
}
