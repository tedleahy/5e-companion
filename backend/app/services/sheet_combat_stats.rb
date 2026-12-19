# Read-only armor class, initiative and walking speed calculations for one sheet.
class SheetCombatStats
  DEFENSE_STYLE_KEYS = %w[
    fighter-fighting-style-defense
    fighting-style-defense
    ranger-fighting-style-defense
  ].freeze
  UNARMORED_MOVEMENT_KEYS = %w[unarmored-movement-1 unarmored-movement-2].freeze

  # @param character [Character] - Character whose gear, ancestry, features and overrides to read.
  # @param abilities [SheetAbilities] - Ability and proficiency calculations for the same character.
  def initialize(character, abilities = SheetAbilities.new(character))
    @character = character
    @abilities = abilities
  end

  # @return [Hash] - DerivedValue hash with :value, :calculated and :override keys.
  def armor_class
    base = if worn_armors.any?
      armor = worn_armors.filter_map { |item| armor_value(item) }.max
      armor + (srd_feature?(*DEFENSE_STYLE_KEYS) ? 1 : 0) if armor
    else
      unarmored_base_ac
    end
    derived(base ? base + shield_bonus : nil, @character.overrides["armor_class"])
  end

  # @return [Hash] - DerivedValue hash with :value, :calculated and :override keys.
  def initiative
    dex = @abilities.modifier("dex")
    bonus = @abilities.half_bonus("dex") || (0 unless dex_half_feature?) if dex
    derived(bonus ? dex + bonus : nil, nil)
  end

  # @return [Hash] - DerivedValue hash with :value, :calculated and :override keys.
  def speed
    derived(calculated_speed, @character.overrides.dig("speed", "walk"))
  end

  private

  def derived(calculated, override)
    { value: override || calculated, calculated: calculated, override: override }
  end

  def armor_value(equipment)
    ac = armor_class_data(equipment)
    return unless ac
    return ac["base"] unless ac["dex_bonus"]

    dex = @abilities.modifier("dex")
    ac["base"] + [ dex, ac["max_bonus"] ].compact.min if dex
  end

  def unarmored_base_ac
    dex = @abilities.modifier("dex")
    return unless dex

    con = @abilities.modifier("con") if srd_feature?("barbarian-unarmored-defense")
    wis = @abilities.modifier("wis") if srd_feature?("monk-unarmored-defense") && shields.empty?
    bases = [ 10, (10 + con if con), (10 + wis if wis), (13 if srd_feature?("draconic-resilience")) ]
    bases.compact.max + dex
  end

  def shield_bonus
    shields.filter_map { |shield| armor_class_data(shield)&.fetch("base") }.max || 0
  end

  def equipped_armor_equipment
    @equipped_armor_equipment ||= @character.character_items.filter_map do |item|
      next unless item.equipped? && item.container_item_id.nil? && item.container_item.nil?

      equipment = item.equipment
      equipment if equipment && (armor_category(equipment) || armor_class_data(equipment))
    end
  end

  def armor_class_data(equipment)
    ac = equipment.data["armor_class"]
    ac if ac.is_a?(Hash) && ac["base"].is_a?(Integer)
  end

  def armor_category(equipment)
    category = equipment.data["armor_category"]
    category.downcase.presence if category.is_a?(String)
  end

  def shields
    @shields ||= equipped_armor_equipment.select { |equipment| armor_category(equipment) == "shield" }
  end

  def worn_armors
    @worn_armors ||= equipped_armor_equipment.reject { |equipment| armor_category(equipment) == "shield" }
  end

  def calculated_speed
    base = @character.race&.walking_speed
    return unless base

    penalty = armor_speed_penalty
    bonus = unarmored_movement_bonus
    return unless penalty && bonus

    [ base - penalty + fast_movement_bonus + bonus, 0 ].max
  end

  def armor_speed_penalty
    minimum = worn_armors.filter_map do |armor|
      armor.data["str_minimum"].to_i unless srd_record?(@character.race, "dwarf") && armor_category(armor) == "heavy"
    end.max
    return 0 unless minimum&.positive?

    @character.strength < minimum ? 10 : 0 if @character.strength
  end

  def fast_movement_bonus
    srd_feature?("fast-movement") && worn_armors.none? { |armor| armor_category(armor) == "heavy" } ? 10 : 0
  end

  def unarmored_movement_bonus
    return 0 unless srd_feature?(*UNARMORED_MOVEMENT_KEYS) && equipped_armor_equipment.empty?

    monk_rows = @character.character_classes.select { |row| srd_record?(row.catalog_class, "monk") }
    return if monk_rows.empty?

    monk_level = monk_rows.sum(&:level)
    levels = monk_rows.first.catalog_class.data["levels"] || []
    levels.find { |entry| entry["level"] == monk_level }&.dig("class_specific", "unarmored_movement")
  end

  def dex_half_feature?
    SheetAbilities::HALF_RULES.any? { |key, rule| srd_feature?(key) && rule.applies?("dex") }
  end

  def srd_feature?(*keys)
    keys.any? { |key| srd_feature_keys.include?(key) }
  end

  def srd_feature_keys
    @srd_feature_keys ||= @character.character_features.filter_map do |row|
      row.feature.external_key if srd_record?(row.feature)
    end.to_set
  end

  def srd_record?(record, key = nil)
    record&.content_source&.reference_key == SrdImporter::SOURCE_KEY && (key.nil? || record.external_key == key)
  end
end
