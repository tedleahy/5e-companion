# Play attack rows in display order. IDs distinguish the three source tables.
class SheetAttacks
  def initialize(character)
    @character = character
    @abilities = SheetAbilities.new(character)
  end

  def attacks
    manual_attacks + weapon_attacks + spell_attacks
  end

  private

  def manual_attacks
    @character.character_actions.select { |row| row.action_type == "attack" }.sort_by(&:id).map do |row|
      state = row.state
      distances = state["range"].to_s.scan(/\d+/).map(&:to_i)
      # Manual ranges are free text. Treat a short single distance like Pact blade's as reach.
      melee = distances.one? && distances.first <= 10
      range = { normal: distances.first, long: distances.second } unless melee || distances.empty?
      # A manual save has no ability, so only its DC can be shown.
      dc = "DC #{state["save_dc"]}" if state["save_dc"]
      damage = state["damage"] && { dice: state["damage"], type: state["damage_type"].to_s }
      {
        id: "manual-#{row.id}", name: row.name, action_type: "action",
        reach: melee ? distances.first : nil, range: range,
        attack_bonus: state["attack_bonus"], save: nil, damage: [ damage ].compact,
        properties: Array(row.origin["properties"]), summary: [ dc, state["display_text"] ].compact.join(", ").presence,
      }
    end
  end

  def weapon_attacks
    weapons = @character.character_items.select { |item| !item.container_item_id && item.equipment&.data&.key?("weapon_range") }
    dueling = Dueling.new(@character, weapons)
    weapons.sort_by { |item| [ item.equipped ? 0 : 1, item.position, item.id ] }.map do |item|
      weapon_row(item, dueling)
    end
  end

  # A shield leaves the style active. A second wielded weapon cancels it.
  class Dueling
    KEYS = %w[fighter-fighting-style-dueling fighting-style-dueling ranger-fighting-style-dueling].freeze

    def initialize(character, weapons)
      wielded = weapons.select { |item| item.equipped && item.equipped_slot == "in_hand" }
      @weapon = wielded.first if wielded.one? && KEYS.intersect?(SheetActions::Srd.feature_keys(character))
    end

    def bonus(item, properties)
      return 0 unless item == @weapon && item.equipment.data["weapon_range"] == "Melee"

      properties.include?("Two-handed") ? 0 : 2
    end
  end

  def weapon_row(item, dueling)
    equipment = item.equipment
    data = equipment.data
    melee = data["weapon_range"] == "Melee"
    properties = data.fetch("properties", []).map do |property|
      property["key"] == "versatile" ? "Versatile (#{data.dig("two_handed_damage", "damage_dice")})" : property["name"]
    end
    modifier = @abilities.modifier(melee ? "str" : "dex")
    if properties.include?("Finesse")
      modifiers = [ @abilities.modifier("str"), @abilities.modifier("dex") ]
      modifier = modifiers.max if modifiers.none?(&:nil?)
    end
    training = trained?(item) ? @abilities.proficiency_bonus : 0
    bonus = dueling.bonus(item, properties)
    distance = data["throw_range"] || (data["range"] unless melee)
    summary = SrdImporter::SUMMARIES.dig("equipment", SheetActions::Srd.key(equipment), "attack_summary")
    damage = data["damage"]
    dice = damage&.dig("damage_dice")
    dice += format("%+d", modifier + bonus) if dice && modifier && (modifier + bonus).nonzero?
    {
      id: "item-#{item.id}", name: item.name, action_type: "action",
      reach: melee ? (properties.include?("Reach") ? 10 : 5) : nil,
      range: distance && { normal: distance["normal"], long: distance["long"] },
      attack_bonus: modifier && training && modifier + training, save: nil,
      damage: dice ? [ { dice: dice, type: damage.dig("damage_type", "external_key") } ] : [],
      properties: properties, summary: summary,
    }
  end

  def trained?(item)
    category = item.equipment.data["weapon_category"]
    # Catalog names reverse qualifiers ("Crossbow, light") while proficiency names are plural.
    weapon = item.equipment.name.split(", ").reverse.join(" ")
    names = [ "#{category} weapons", weapon, weapon.pluralize ]
    @character.character_proficiencies.any? do |row|
      next unless row.category == "weapon"

      training = (row.proficiency&.name || row.name).split(", ").reverse.join(" ")
      names.any? { |name| name.casecmp?(training) }
    end
  end

  def spell_attacks
    casting = SheetCasting.new(@character, abilities: @abilities)
    # Group before filtering so an unprepared older grant still fixes the cantrip's place.
    paths = @character.character_spells.sort_by(&:id).group_by(&:spell).filter_map do |spell, grants|
      next unless spell && (spell.level.zero? || spell.attacks_after_casting)

      grants.find { |path| path.prepared || path.roles.include?("always_prepared") }
    end
    cantrips, recurring = paths.partition { |path| path.spell.level.zero? }
    ordered = cantrips + recurring.sort_by { |path| [ path.spell.level, path.spell.name ] }
    ordered.filter_map { |path| spell_row(path, SheetSpellRoll.new(path, casting)) }
  end

  def spell_row(path, roll)
    spell = path.spell
    data = spell.data
    ability = data.dig("dc", "dc_type", "external_key")
    damage = roll.damage
    return unless damage && (ability || data["attack_type"] || spell.attacks_after_casting)

    rule = SrdImporter::SUMMARIES.dig("spell", SheetActions::Srd.key(spell)) || {}
    feet = rule["attack_range"] || data["range"].to_s[/\d+/]&.to_i
    notes = [ roll.blast&.summary, spell.summary ]
    notes << "from the feat" if path.origins.first&.dig("kind") == "feat"
    notes << "at #{roll.level.ordinalize}" if roll.level > spell.level
    {
      id: "spell-#{spell.id}", name: spell.name, action_type: rule["attack_action"] || "action",
      reach: data["range"] == "Touch" ? 5 : nil, range: feet && { normal: feet, long: nil },
      attack_bonus: data["attack_type"] && roll.stats.dig(:attack_bonus, :value),
      save: ability && { ability: ability, dc: roll.stats.dig(:save_dc, :value) },
      damage: [ damage ], properties: [], summary: notes.compact.join(", ").presence,
    }
  end
end
