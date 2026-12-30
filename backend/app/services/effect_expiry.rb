# The one way to end an effect on a character. Ending the character's concentration also ends what that spell
# put on them. Use it inside CharacterWrite.call, whose block gives you `rows`.
class EffectExpiry
  # The SRD keys of the conditions that end concentration, the same ones as
  # contracts/character-sheet/catalog/conditions.json. A custom condition has no key, whatever its name.
  ENDS_CONCENTRATION = %w[incapacitated paralyzed petrified stunned unconscious].freeze

  # @param character [Character] - The character whose effects may end.
  def initialize(character)
    @character = character
  end

  # Changes nothing, so a rest can preview with it.
  #
  # @param events [Array<String>] - What just happened, from the values expiry_triggers allows. Pass
  #   "hit_points_regained" only when current hit points rise above 0.
  # @return [Array<CharacterEffect>] - What those events end, with what ends along with it.
  def due_on(*events)
    with_linked(effects.select { |effect| effect.expiry_triggers.intersect?(events) })
  end

  # @param rows [CharacterWrite] - The write that removes them.
  # @param ending [Array<CharacterEffect>] - Effects on this character, such as one the player removed or
  #   everything from due_on. Empty ends nothing.
  def end_effects(rows, ending)
    with_linked(ending).each { |effect| rows.destroy(effect) }
  end

  # Saves a new effect. A condition that ends concentration does so here, so no caller has to remember to.
  #
  # @param rows [CharacterWrite] - The write that saves it.
  # @param effect [CharacterEffect] - An unsaved effect on this character.
  def add(rows, effect)
    rows.save(effect)
    end_effects(rows, effects.select(&:is_concentration)) if ENDS_CONCENTRATION.include?(Srd.key(effect.condition))
  end

  private

  # Read again each time, because an earlier change in the same write may have ended some.
  def effects = @character.character_effects.order(:id).to_a

  # A spell's effects share its activation key. An effect without the trigger outlasts the concentration.
  def with_linked(ending)
    casts = ending.select(&:is_concentration).map(&:source_instance_key)
    linked = effects.select do |effect|
      casts.include?(effect.source_instance_key) && effect.expiry_triggers.include?("concentration_end")
    end
    ending | linked
  end
end
