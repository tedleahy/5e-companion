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
  end

  private

  def features(entries)
    entries.each_with_index do |entry, position|
      kind = entry.fetch("kind")
      key = entry.fetch("source")
      racial = %w[race subrace].include?(kind)
      record = catalog(racial ? Trait : Feature, entry["key"])
      label = { "life" => "Life domain", "fiend" => "The Fiend" }.fetch(key) { key.humanize }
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
      @character.character_resources.find_or_initialize_by(character_class: owner, key: key).update!(
        entry.slice("name", "current", "reset_on").merge(state: state, maximum_override: entry["maximum_override"])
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

  def origin(kind, key, name, grant, contribution: nil, level: nil, source: @source, type: kind)
    reference = { content_type: type, source_key: source.reference_key, external_key: key, name: name }
    [ { kind: kind, source: reference, grant_key: "#{kind}:#{key}:#{grant}", contribution: contribution, level: level }.compact ]
  end

  # Nil keys mark saved names with no SRD record, such as Divination.
  def catalog(model, key)
    model.active.find_by!(content_source: @source, external_key: key) if key
  end
end
