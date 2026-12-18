# Read-only ability and training calculations for one sheet.
class SheetAbilities
  SCORES = %w[strength dexterity constitution intelligence wisdom charisma].freeze

  # @param character [Character] - Character with the classes, training and features to use for this read.
  def initialize(character)
    @character = character
  end

  def abilities
    SCORES.map do |column|
      ability = column.first(3)
      { ability: ability, score: @character[column], modifier: modifier(ability) }
    end
  end

  # @param ability [String] - Three-letter ability key, such as dex.
  def modifier(ability)
    score = @character[SCORES.find { |column| column.start_with?(ability) }]
    (score - 10).div(2) if score
  end

  def proficiency_bonus
    level = @character.total_level
    2 + (level - 1).div(4) if level.positive?
  end
end
