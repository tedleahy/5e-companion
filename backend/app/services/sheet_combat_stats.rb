# Read-only armor class, initiative and walking speed calculations for one sheet.
class SheetCombatStats
  DEFENSE_STYLE_KEYS = %w[
    fighter-fighting-style-defense
    fighting-style-defense
    ranger-fighting-style-defense
  ].freeze

  # @param character [Character] - Character whose gear, ancestry, features and overrides to read.
  # @param abilities [SheetAbilities] - Ability and proficiency calculations for the same character.
  def initialize(character, abilities = SheetAbilities.new(character))
    @character = character
    @abilities = abilities
  end

  # @return [Hash] - DerivedValue hash with :value, :calculated and :override keys.
  def armor_class
    calculated = if worn_armors.any?
      base = worn_armors.filter_map { |armor| armor_value(armor) }.max
      base + shield_bonus + defense_style_bonus if base
    else
      unarmored_armor_class
    end
    derived(calculated, @character.overrides["armor_class"])
  end

  # @return [Hash] - DerivedValue hash with :value, :calculated and :override keys.
  def initiative
    dex = @abilities.modifier("dex")
    half = @abilities.half_bonus("dex")
    calculated = dex + (half || 0) if dex && (half || !dex_half_feature?)
    derived(calculated, nil)
  end

  private

  def derived(calculated, override)
    { value: override.nil? ? calculated : override, calculated: calculated, override: override }
  end

  def armor_value(equipment)
    ac = equipment.data.fetch("armor_class")
    return ac["base"] unless ac["dex_bonus"]

    dex = @abilities.modifier("dex")
    return unless dex

    cap = ac["max_bonus"]
    ac["base"] + (cap ? [ dex, cap ].min : dex)
  end

  def unarmored_armor_class
    dex = @abilities.modifier("dex")
    return unless dex

    candidates = [ 10 + dex + shield_bonus ]
    if srd_feature?("barbarian-unarmored-defense")
      con = @abilities.modifier("con")
      candidates << 10 + dex + con + shield_bonus if con
    end
    if srd_feature?("monk-unarmored-defense") && shields.empty?
      wis = @abilities.modifier("wis")
      candidates << 10 + dex + wis if wis
    end
    candidates << 13 + dex + shield_bonus if srd_feature?("draconic-resilience")
    candidates.max
  end

  def shield_bonus
    shields.map { |shield| shield.data.dig("armor_class", "base") }.max || 0
  end

  def defense_style_bonus
    DEFENSE_STYLE_KEYS.any? { |key| srd_feature?(key) } ? 1 : 0
  end

  def equipped_armor_equipment
    @equipped_armor_equipment ||= @character.character_items.filter_map do |item|
      next unless item.equipped? && item.container_item_id.nil? && item.container_item.nil?

      equipment = item.equipment
      ac = equipment&.data&.dig("armor_class")
      equipment if ac.is_a?(Hash) && ac["base"].is_a?(Integer)
    end
  end

  def shields
    @shields ||= equipped_armor_equipment.select { |equipment| shield?(equipment) }
  end

  def worn_armors
    @worn_armors ||= equipped_armor_equipment.reject { |equipment| shield?(equipment) }
  end

  def shield?(equipment)
    equipment.data["armor_category"]&.casecmp?("shield") || false
  end

  def dex_half_feature?
    SheetAbilities::HALF_RULES.any? { |key, rule| srd_feature?(key) && rule.applies?("dex") }
  end

  def srd_feature?(key)
    srd_feature_keys.include?(key)
  end

  def srd_feature_keys
    @srd_feature_keys ||= @character.character_features.filter_map do |row|
      feature = row.feature
      feature.external_key if srd_record?(feature)
    end.to_set
  end

  def srd_record?(record)
    record&.content_source&.reference_key == SrdImporter::SOURCE_KEY
  end
end
