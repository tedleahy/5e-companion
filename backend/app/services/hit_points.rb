# Damage and healing, with what reaching 0 and rising above it cause. Use it inside CharacterWrite.call, whose
# block gives you both arguments. An unknown value is refused with CharacterWrite::Invalid, never guessed.
class HitPoints
  # @param character [Character] - The character to change.
  # @param rows [CharacterWrite, nil] - The write that saves the effects that start or end. `healed` needs none.
  def initialize(character, rows = nil)
    @character = character
    @rows = rows
    @expiry = EffectExpiry.new(character)
  end

  # Takes temporary hit points first and stops at 0, where the character falls unconscious.
  def damage(amount)
    before = current("Damage")
    absorbed = [ amount, @character.temporary_hit_points ].min
    @character.temporary_hit_points -= absorbed
    @character.current_hit_points = [ before - (amount - absorbed), 0 ].max
    # Not when already at 0, because the first drop added it.
    @expiry.add(@rows, unconscious) if before.positive? && @character.current_hit_points.zero?
  end

  # Changes nothing, so a rest can preview with it.
  #
  # @return [Integer] - Current hit points after healing, which stops at the maximum.
  def healed(amount)
    before = current("Healing")
    maximum = @character.maximum_hit_points
    raise CharacterWrite::Invalid, "Healing needs a maximum, and this character's isn't recorded." unless maximum

    [ before + amount, maximum ].min
  end

  # Rising above 0 wakes the character. A short rest heals through this too.
  def heal(amount)
    before = @character.current_hit_points
    @character.current_hit_points = healed(amount)
    return unless before.zero? && @character.current_hit_points.positive?

    @character.assign_attributes(death_save_successes: 0, death_save_failures: 0)
    @expiry.end_effects(@rows, @expiry.due_on("hit_points_regained"))
  end

  # @param change [String] - What needs the value, to start the refusal with.
  # @return [Integer] - Current hit points, which are never guessed.
  # @raise [CharacterWrite::Invalid] - When they aren't recorded.
  def current(change)
    @character.current_hit_points ||
      raise(CharacterWrite::Invalid, "#{change} needs current hit points, and this character's aren't recorded.")
  end

  private

  # SheetConditions#source recognises this source and trigger as the automatic one.
  def unconscious
    condition = Condition.srd("unconscious")
    CharacterEffect.new(character: @character, condition: condition, name: condition.name, effect_key: SecureRandom.uuid,
      source_kind: "character", source_character: @character, expiry_triggers: %w[hit_points_regained])
  end
end
