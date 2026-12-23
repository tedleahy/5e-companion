# Shared wording for counts in sheet summary lines, so every tab spells numbers the same way.
module SheetText
  NUMBER_WORDS = %w[zero one two three four five six seven eight nine ten].freeze

  module_function

  # @param count [Integer] - The number to write.
  # @return [String] - The count as a word up to ten, otherwise as digits.
  def count_word(count)
    NUMBER_WORDS[count] || count.to_s
  end

  # @param count [Integer] - How many there are.
  # @param noun [String] - Singular noun, pluralized to match the count.
  # @return [String] - Such as `two uses` or `eleven slot levels`.
  def quantity(count, noun)
    "#{count_word(count)} #{noun.pluralize(count)}"
  end

  # @param challenge_rating [Rational] - A challenge rating, such as 1/2 or 2.
  # @return [String] - Such as `1/2` or `2`.
  def challenge_rating(challenge_rating)
    challenge_rating.denominator == 1 ? challenge_rating.to_i.to_s : challenge_rating.to_s
  end

  # @param count [Integer] - Uses per rest.
  # @param noun [String] - Singular noun for one use, such as `use` or `3rd-level slot`.
  # @param rest [String] - The rest that refills it, such as `short rest`.
  # @return [String] - A per-rest uses line, such as `Two uses, short rest`.
  def uses_line(count, noun, rest)
    "#{quantity(count, noun).upcase_first}, #{rest}"
  end
end
