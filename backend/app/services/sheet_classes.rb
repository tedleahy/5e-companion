# Class rows, their SRD level tables and the class-feature numbers that several tabs show.
class SheetClasses
  # @param sheet [CharacterSheet] - The sheet read whose classes and feature keys to use.
  def initialize(sheet)
    @sheet = sheet
    @character = sheet.character
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [String, nil] - SRD catalog key such as wizard, or nil for manual and homebrew classes.
  def srd_class_key(character_class)
    Srd.key(character_class&.catalog_class)
  end

  # @param srd_key [String] - SRD class key such as fighter.
  # @return [CharacterClass, nil] - The character's class row for that SRD class, or nil without one.
  def srd_class(srd_key)
    @srd_classes ||= @character.character_classes.index_by { |klass| srd_class_key(klass) }
    @srd_classes[srd_key]
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Boolean] - Whether the class uses Warlock Pact magic instead of shared spell slots.
  def pact_magic_class?(character_class)
    srd_class_key(character_class) == "warlock"
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Hash, nil] - The catalog level-table row for the class's current level, capped at 20.
  def level_row(character_class)
    levels = character_class&.catalog_class&.data&.dig("levels")
    levels&.find { |row| row["level"] == [ character_class.level, 20 ].min }
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Hash, nil] - Class-specific counts at the current level, such as `action_surges`.
  def class_specific(character_class)
    level_row(character_class)&.dig("class_specific")
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect, normally the SRD Warlock.
  # @return [Array(Integer, Integer), nil] - [slot level, slot count] from the class table, or nil without slots.
  def pact_magic_entry(character_class)
    slots = level_row(character_class)&.dig("spellcasting") || {}
    (1..5).map { |level| [ level, slots["spell_slots_level_#{level}"] ] }.find { |_, count| count&.positive? }
  end

  # @param character_class [CharacterClass, nil] - Class row to inspect.
  # @return [Integer, nil] - Current Pact magic slot level (1..5), or nil for any class but the SRD Warlock.
  def pact_magic_slot_level(character_class)
    pact_magic_entry(character_class)&.first if pact_magic_class?(character_class)
  end

  # @param klass [CharacterClass, nil] - The Wizard row, or a manual class carrying Arcane recovery.
  # @return [Integer, nil] - Slot levels Arcane recovery restores: half the level, rounded up.
  def arcane_recovery_levels(klass)
    class_specific(klass)&.dig("arcane_recovery_levels") || (klass && (klass.level + 1).div(2))
  end

  # Extra attack features don't stack across classes, so the sheet attacks as often as its best grant allows.
  #
  # @return [Integer, nil] - Attacks per Attack action, or nil without an Extra attack feature.
  def attack_count
    martial = 2 if @sheet.srd_feature_keys.any? { |key| key.match?(/\A(?:barbarian|monk|paladin|ranger)-extra-attack\z/) }
    [ fighter_attack_count, martial ].compact.max
  end

  # SRD Fighter keys count the extra attacks: extra-attack-2 means three attacks in all. The class table
  # raises the count as the Fighter levels up, and a retained higher-tier grant still counts.
  #
  # @return [Integer, nil] - Attacks per Attack action from Fighter Extra attack, or nil without one.
  def fighter_attack_count
    grants = @sheet.srd_feature_keys.filter_map { |key| key[/\Aextra-attack-([123])\z/, 1]&.to_i }
    return if grants.empty?

    1 + [ class_specific(srd_class("fighter"))&.dig("extra_attacks").to_i, *grants ].max
  end

  # The Cleric table raises the CR as the Cleric levels up, and a retained higher-tier grant still counts.
  #
  # @return [Rational, nil] - The highest CR Destroy undead destroys, or nil without the feature.
  def destroy_undead_cr
    grants = @sheet.srd_feature_keys.filter_map { |key| key[/\Adestroy-undead-cr-(.+)-or-below\z/, 1]&.tr("-", "/")&.to_r }
    return if grants.empty?

    # The level table stores CR 1/2 as 0.5 and whole CRs as floats, such as 2.0.
    table = class_specific(srd_class("cleric"))&.dig("destroy_undead_cr").to_r
    [ table, *grants ].max
  end
end
