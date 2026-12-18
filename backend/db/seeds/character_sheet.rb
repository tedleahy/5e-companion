# Adds the stored inputs for a complete sheet to an existing list character.
class CharacterSheetSeed
  # @param character [Character] - The demo row with its classes in list order.
  # @param source [ContentSource] - The freshly imported official SRD.
  def initialize(character, source)
    @character = character
    @source = source
    @classes = character.character_classes.order(:position).to_a
  end

  # @param data [Hash] - One parsed sheet seed, with string keys.
  def apply(data)
    @character.update!(data.fetch("facts").merge(
      race: catalog(Race, @character.race_name.parameterize),
      subrace: catalog(Subrace, @character.subrace_name == "Rock gnome" ? "rock-gnome" : nil)
    ))
    subclasses = { "Champion" => "champion", "Life domain" => "life", "the Fiend" => "fiend" }
    @classes.each do |row|
      row.update!(catalog_class: catalog(CatalogClass, row.name.downcase),
        subclass: catalog(Subclass, subclasses[row.subclass_name]))
    end
    training(data)
    inventory(data.fetch("items"))
    features(data.fetch("features"))
    resources(data.fetch("resources"))
    spellbook(data["spells"]) if data["spells"]
    pact_and_feat if @character.name == "Brenna Duskhollow"
  end

  private

  # Class spells follow acquisition order, which also breaks ties on the attack table.
  def spellbook(entries)
    owner = @classes.first
    homebrew = { "hex" => DemoHomebrew::HEX, "armor-of-agathys" => DemoHomebrew::ARMOR }
    entries.each do |key, status|
      spell = if homebrew.key?(key)
        Spell.find_by!(content_source: @character.user.homebrew_source, external_key: homebrew.fetch(key))
      else
        catalog(Spell, key)
      end
      if status == "domain"
        roles = [ "always_prepared" ]
        origins = origin("subclass", "life", "Life domain", "spell:#{key}", contribution: { roles: roles })
      else
        roles = if spell.level.zero? || owner.name == "Warlock"
          [ "known" ]
        elsif owner.name == "Wizard"
          [ "spellbook" ]
        else
          []
        end
        origins = origin("class", owner.catalog_class.external_key, owner.name, "spell:#{key}", contribution: { roles: roles })
      end
      save_path(spell, origins, character_class: owner, prepared: status == "prepared")
    end
  end

  def save_path(spell, origins, **attributes)
    grant = origins.first
    row = @character.character_spells.find_or_initialize_by(access_key: grant.fetch(:grant_key))
    row.update!(**attributes, spell: spell, name: spell.name, level: spell.level,
      roles: grant.dig(:contribution, :roles), origins: origins)
  end

  def pact_and_feat
    @character.character_actions.find_or_initialize_by(name: "Pact blade").update!(
      action_type: "attack", origin: { properties: [ "Finesse" ] },
      state: { range: "5 ft", attack_bonus: 5, damage: "1d6+2", damage_type: "slashing" }
    )

    %w[guidance sacred-flame cure-wounds].each do |key|
      spell = catalog(Spell, key)
      origins = limited_grant("magic_initiate", "spell:#{key}", roles: [ "known" ])
      save_path(spell, origins, spellcasting_ability: "wis", prepared: true, cast_at_level: spell.level.nonzero?)
    end
    ring = limited_grant("ring_of_spell_storing", "spell:cure-wounds", roles: [ "known" ])
    # A stored spell uses its original caster's numbers, and Alarra cast this one.
    save_path(catalog(Spell, "cure-wounds"), ring, prepared: true, cast_at_level: 2,
      spell_save_dc: 15, spell_attack_bonus: 7)

    # The list seed skips Hex when another concentration is already active.
    effect = @character.character_effects.find_by(effect_key: "hex", is_concentration: true)
    effect&.update!(source_kind: "character_spell", source_character: @character,
      source_character_spell: @character.character_spells.find_by!(name: "Hex"))
  end

  # Match a limited spell to its pool by source, even when two paths share a spell.
  def limited_grant(key, grant, contribution)
    case key
    when "magic_initiate"
      origin("feat", "magic-initiate", "Magic initiate", grant, contribution: contribution,
        source: @character.user.homebrew_source, level: 4)
    when "ring_of_spell_storing"
      origin("item", "magic-items/ring-of-spell-storing", "Ring of spell storing", grant,
        contribution: contribution, type: "equipment")
    else
      []
    end
  end

  def features(entries)
    entries.each_with_index do |entry, position|
      kind = entry.fetch("kind")
      key = entry.fetch("source")
      racial = %w[race subrace].include?(kind)
      record = catalog(racial ? Trait : Feature, entry["key"])
      label = case kind
      when "race" then @character.race_name
      when "subrace" then @character.subrace_name
      when "feat" then entry.fetch("name")
      else { "life" => "Life domain", "fiend" => "The Fiend" }.fetch(key) { key.capitalize }
      end
      source = %w[divination magic-initiate].include?(key) ? @character.user.homebrew_source : @source
      origins = origin(kind, key, label, "feature:#{position}", level: entry["level"], source: source)
      @character.character_features.find_or_initialize_by(name: entry.fetch("name")).update!(
        feature: racial ? nil : record, trait: racial ? record : nil, position: position,
        description: entry["description"], origins: origins
      )
    end
  end

  def resources(entries)
    entries.each do |entry|
      owner = @classes.find { |row| row.name == entry["class_name"] }
      key = entry.fetch("key")
      state = entry.slice("slot_level")
      state["hit_die"] = owner.catalog_class.hit_die if key == "hit_dice"
      origins = limited_grant(key, "resource", rule_key: key)
      @character.character_resources.find_or_initialize_by(character_class: owner, key: key).update!(
        entry.slice("name", "current", "reset_on").merge(state: state, origins: origins, maximum_override: entry["maximum_override"])
      )
    end
  end

  # Containers precede their contents so the link is available on the first run.
  def inventory(items)
    rows = @character.character_items
    items.each_with_index do |item, position|
      name = item.fetch("name")
      container = rows.find_by!(name: item["container"]) if item["container"]
      origins = name == "Prayer book" ? acolyte_grant("prayer-book", quantity: 1) : []
      rows.find_or_initialize_by(name: name).update!(
        equipment: catalog(Equipment, item["key"]), quantity: item.fetch("quantity", 1),
        equipped: item.key?("slot"), equipped_slot: item["slot"], attuned: item.fetch("attuned", false),
        container_item: container, position: position, notes: item["notes"], origins: origins
      )
    end
  end

  def training(data)
    data.fetch("proficiencies").each do |key, attributes|
      rank = attributes.fetch("rank", "proficient")
      origins = acolyte_grant(key, rank: rank) if %w[skill-insight skill-religion].include?(key)
      @character.character_proficiencies.find_or_initialize_by(proficiency: catalog(Proficiency, key))
        .update!(attributes.merge(rank: rank, origins: origins || []))
    end
    data.fetch("languages").each do |name|
      language = catalog(Language, name.downcase) unless name == "Thieves' Cant"
      origins = acolyte_grant(name.downcase) if %w[Celestial Infernal].include?(name)
      @character.character_languages.find_or_initialize_by(name: name).update!(language: language, origins: origins || [])
    end
  end

  # Backgrounds have stable SRD identities even before the background table is imported.
  def acolyte_grant(key, contribution = nil)
    return [] unless @character.background_name == "Acolyte"

    origin("background", "acolyte", "Acolyte", key, contribution: contribution)
  end

  # @param kind [String] - Where the character got the grant, used for sheet grouping.
  # @param key [String] - Stable external key within the source collection.
  # @param name [String] - Saved label even when the catalog record is unavailable.
  # @param grant [String] - Identifies the grant within its parent.
  # @param contribution [Hash, nil] - Table-specific contribution, omitted for descriptive origins.
  # @param level [Integer, nil] - Level of a selected feat.
  # @param source [ContentSource] - Official SRD unless the grant is local to the demo user.
  # @param type [String] - Catalog type when the grant kind differs, such as equipment for items.
  def origin(kind, key, name, grant, contribution: nil, level: nil, source: @source, type: kind)
    reference = { content_type: type, source_key: source.reference_key, external_key: key, name: name }
    [ { kind: kind, source: reference, grant_key: "#{kind}:#{key}:#{grant}", contribution: contribution, level: level }.compact ]
  end

  # Nil keys mark saved names with no SRD record, such as Divination.
  def catalog(model, key)
    model.active.find_by!(content_source: @source, external_key: key) if key
  end
end
