# The active conditions, with every effect that applies each one. Exhaustion has its own place on the sheet.
class SheetConditions
  # The triggers behind each end choice that has no round count, sorted because their order means nothing.
  END_TRIGGERS = {
    "by_hand" => [],
    "any_rest" => %w[long_rest short_rest],
    "long_rest" => %w[long_rest],
  }.freeze

  # @param character [Character] - The character whose effects to read.
  def initialize(character)
    @character = character
  end

  # @return [Array<Hash>] - One entry per condition in the order they were first applied.
  def conditions
    # Custom conditions have only a display name in common. A name never joins them to a catalog condition.
    groups = active_effects.group_by { |effect| effect.condition || effect.name.squish.downcase }
    groups.values.map do |effects|
      first = effects.first
      {
        # An effect_key can read like an SRD key, as Mudge's seeded "poisoned" does. A row id never can.
        key: Srd.key(first.condition) || first.id.to_s,
        name: (first.condition || first).name,
        instances: effects.size,
        effects: effects.map { |effect| effect_row(effect) },
      }
    end
  end

  # Finds only what the sheet lists as a condition, so not exhaustion or the spell being concentrated on.
  #
  # @param id [String] - An effect's id, exactly as the sheet sends it.
  # @return [Array(CharacterEffect, String), nil] - The effect and the source the sheet shows for it.
  def find(id)
    effect = active_effects.find { |row| row.id.to_s == id }
    [ effect, source(effect) ] if effect
  end

  private

  # Exhaustion and forms carry state. An unlinked effect is a condition only if the player added it, so
  # spell effects such as Bless stay out.
  def active_effects
    effects = @character.character_effects.select do |effect|
      !effect.is_concentration && effect.state.empty? && (effect.condition_id || effect.source_kind == "manual")
    end
    effects.sort_by(&:id)
  end

  def effect_row(effect)
    source = source(effect)
    { id: effect.id.to_s, source: source, source_name: (effect.source_name if source == "other"), ends: ends(effect) }
  end

  def source(effect)
    return "player" if effect.source_kind == "manual"

    # Dropping to 0 hit points is the only thing that has a character make itself unconscious until healed.
    own = effect.source_kind == "character" && effect.source_character_id == @character.id
    own && effect.expiry_triggers.include?("hit_points_regained") ? "zero_hit_points" : "other"
  end

  def ends(effect)
    return { kind: "rounds", rounds: effect.remaining_rounds } if effect.remaining_rounds

    { kind: END_TRIGGERS.key(effect.expiry_triggers.sort) || "automatic", rounds: nil }
  end
end
