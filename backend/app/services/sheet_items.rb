# Read-only Gear tab item rows, container flags and summary lines.
class SheetItems
  RING_OF_SPELL_STORING = "magic-items/ring-of-spell-storing"

  # @param character [Character] - Character whose items and resources to read.
  # @param resources [SheetResources] - Resource helper for magic items backed by a pool.
  def initialize(character, resources: SheetResources.new(character))
    @character = character
    @resources = resources
  end

  # @return [Array<Hash>] - Carried items in player order with derived container flags and summaries.
  def items
    rows = @character.character_items.sort_by { |item| [ item.position, item.id ] }
    counts = rows.filter_map(&:container_item_id).tally
    rows.map do |item|
      contained = counts.fetch(item.id, 0)
      container = container?(item, contained)
      {
        id: item.id.to_s,
        name: item.name,
        quantity: item.quantity,
        equipped: item.equipped,
        equipped_slot: item.equipped ? item.equipped_slot : nil,
        attuned: item.attuned,
        container_id: item.container_item_id&.to_s,
        is_container: container,
        summary: summary(item, container, contained),
      }
    end
  end

  private

  def container?(item, contained)
    return true if contained.positive?

    key = SheetActions::Srd.key(item.equipment)
    key ? SrdImporter::SUMMARIES.dig("equipment", key, "is_container") == true : false
  end

  def summary(item, container, contained)
    return contained.positive? ? "#{contained} #{"thing".pluralize(contained)} inside" : "Empty" if container

    equipment = item.equipment
    if equipment
      data = equipment.data
      return armor_summary(data) if data["armor_category"] && data.dig("armor_class", "base").is_a?(Integer)
      return weapon_summary(data) if data["weapon_range"]
      return ring_of_spell_storing_summary(equipment) if SheetActions::Srd.key(equipment) == RING_OF_SPELL_STORING

      return equipment.summary if equipment.summary.present?
    end

    item.notes.presence || origin_summary(item)
  end

  def armor_summary(data)
    category = data["armor_category"]
    ac = data["armor_class"]
    return "+#{ac["base"]} AC" if category.casecmp?("shield")

    ac_text = if ac["dex_bonus"]
      ac["max_bonus"] ? "AC #{ac["base"]} + Dex (max #{ac["max_bonus"]})" : "AC #{ac["base"]} + Dex"
    else
      "AC #{ac["base"]}"
    end
    parts = [ "#{category.upcase_first} armor", ac_text ]
    parts << "Strength #{data["str_minimum"]}" if data["str_minimum"].to_i.positive?
    parts.join(", ")
  end

  def weapon_summary(data)
    damage = data["damage"]
    has_damage = damage&.dig("damage_dice").present?
    parts = []
    parts << "#{damage["damage_dice"]} #{damage.dig("damage_type", "external_key")}" if has_damage

    properties = data.fetch("properties", [])
    property_keys = properties.pluck("key")
    properties.each do |property|
      parts << weapon_property(property, data)
    end
    if data["weapon_range"] == "Ranged" && data["range"] && !property_keys.intersect?(%w[ammunition thrown])
      parts << format_range(data["range"])
    end

    line = parts.compact.join(", ").presence
    has_damage ? line : line&.upcase_first
  end

  def weapon_property(property, data)
    case property["key"]
    when "thrown"
      range = format_range(data["throw_range"])
      range ? "thrown #{range}" : "thrown"
    when "ammunition"
      range = format_range(data["range"])
      range ? "ammunition #{range}" : "ammunition"
    when "versatile"
      dice = data.dig("two_handed_damage", "damage_dice")
      dice ? "versatile #{dice}" : "versatile"
    else
      property["name"].downcase
    end
  end

  def format_range(range)
    return unless range.is_a?(Hash) && range["normal"]

    "#{[ range["normal"], range["long"] ].compact.join("/")} ft"
  end

  def ring_of_spell_storing_summary(equipment)
    rarity = equipment.rarity&.tr("_", " ")&.upcase_first
    origin = {
      "kind" => "item",
      "source" => {
        "content_type" => "equipment",
        "source_key" => SrdImporter::SOURCE_KEY,
        "external_key" => RING_OF_SPELL_STORING,
      },
    }
    resource_id = @resources.resource_ids_for_origin([ origin ]).first
    resource = @resources.resources.find { |row| row[:id] == resource_id } if resource_id
    return rarity unless resource

    levels = if resource[:maximum]
      "#{resource[:current]} of #{resource[:maximum]} levels stored"
    else
      "#{resource[:current]} #{"level".pluralize(resource[:current])} stored"
    end
    "#{[ rarity, levels ].compact.join(". ")}."
  end

  def origin_summary(item)
    origin = item.origins.first
    name = origin&.dig("source", "name").presence
    return nil unless name

    case origin["kind"]
    when "background"
      name.match?(/background\z/i) ? "From the #{name}" : "From the #{name} background"
    when "feat"
      "From the #{name} feat"
    when "class", "subclass", "race", "subrace"
      "From #{name}"
    end
  end
end
