# Replaces the active 2014 SRD catalog while keeping saved references stable.
class SrdImporter
  SOURCE_KEY = "33f45cca-2b47-475a-8f25-d2b43c606480"
  SUMMARIES = YAML.safe_load_file(Rails.root.join("config/srd/summaries.yml"))
  CORRECTIONS = YAML.safe_load_file(Rails.root.join("config/srd/corrections.yml"))
  FILES = %w[Classes Levels Subclasses Features Races Subraces Traits Spells Equipment-Categories
    Equipment Magic-Items Weapon-Properties Skills Proficiencies Languages Conditions].freeze

  # @param directory [Pathname] - Directory containing the complete bundled 2014 snapshot.
  def initialize(directory = Rails.root.join("../srd-json-files"))
    @directory = directory
  end

  # @return [ContentSource] - The locked source after the new revision has been applied.
  def call
    read_files
    ContentSource.transaction(requires_new: true) do
      @source = ContentSource.find_or_create_by!(reference_key: SOURCE_KEY, source_type: "official") do |source|
        source.assign_attributes(name: "SRD 5.1", rules_version: "2014", visibility: "public",
          upstream_repository: "https://github.com/5e-bits/5e-database")
      end
      @source.lock!
      @ids = {}
      import_classes
      import_ancestries
      import_spells
      import_equipment
      import_proficiencies
      write(Language, "Languages") do |row|
        { language_type: row.fetch("type"), script: row["script"], data: row.slice("typical_speakers") }
      end
      write(Condition, "Conditions") { { data: {} } }
      memberships
      @ids.each do |model, ids|
        model.active.where(content_source: @source).where.not(id: ids.values).update_all(retired_at: Time.current)
      end
      @source.update!(upstream_revision: @revision, imported_at: Time.current)
      @source
    end
  end

  private

  # Single-word language labels already start with a capital. Their words can
  # also be ordinary nouns or adjectives in names such as "Belt of giant strength".
  PROPER_NAMES = [ "Hadar", "Ioun", "Dark One", "Deep Speech", "CR", "STR", "DEX", "CON", "INT", "WIS", "CHA" ].index_by(&:downcase)
  PROPER_PATTERN = /\b(?:#{Regexp.union(PROPER_NAMES.keys)})\b/

  def sentence_case(name)
    name.downcase.delete(".").gsub(PROPER_PATTERN, PROPER_NAMES).gsub(/(?:\A|:\s*)[a-z]/, &:upcase)
  end

  def read_files
    digest = Digest::SHA256.new
    @files = FILES.to_h do |file|
      raw = @directory.join("5e-SRD-#{file}.json").read
      digest << file << raw
      rows = JSON.parse(raw)
      raise ArgumentError, file unless rows.is_a?(Array)
      indexed = rows.index_by { |row| row.fetch("index") }
      unless indexed.size == rows.size && indexed.keys.all? { |key| /\A[a-z0-9-]+\z/.match?(key) }
        raise ArgumentError, "Invalid or duplicate index in #{file}"
      end
      [ file, indexed ]
    end
    @revision = digest.hexdigest
  end

  # Return ids from the upsert so references can only target this snapshot.
  def write(model, *files)
    summaries = SUMMARIES[model.model_name.singular]
    rows = files.flat_map do |file|
      @files.fetch(file).map do |key, row|
        key = "#{file.downcase}/#{key}" if model == Equipment
        name = row.fetch("name")
        raise ArgumentError, "Missing name for #{key}" unless name.is_a?(String) && name.present?
        attributes = yield row, file
        attributes[:data] = normalize(attributes.fetch(:data))
        attributes[:summary] = summaries.dig(key, "summary") if summaries
        attributes[:attacks_after_casting] = summaries.dig(key, "attacks_after_casting") || false if model == Spell
        attributes[:description] = Array(row["desc"]).join("\n\n").presence if model.column_names.include?("description")
        attributes.merge(content_source_id: @source.id, external_key: key, name: sentence_case(name), retired_at: nil)
      end
    end
    result = model.upsert_all(rows, unique_by: %i[content_source_id external_key], returning: %w[external_key id])
    @ids[model] = result.rows.to_h
    if summaries
      (summaries.keys - @ids[model].keys).each { |key| warn "Missing #{model} summary target: #{key}" }
    end
  end

  # Nested rules reference several upstream collections that have no separate table here.
  def normalize(value)
    case value
    when Array then value.map { |child| normalize(child) }
    when Hash
      if value.key?("index") || value.key?("url")
        unless value["index"].is_a?(String) && value["url"].is_a?(String) && value["name"].is_a?(String)
          raise ArgumentError, "Incomplete SRD reference: #{value}"
        end
        return reference(value)
      end
      # One bundled image path starts like a record URL, so images skip the conversion.
      value.to_h { |key, child| [ key, key == "image" ? child : normalize(child) ] }
    when String
      value.start_with?("/api/2014/") ? reference("url" => value) : value
    else value
    end
  end

  def reference(ref)
    _, _, _, collection, index, section = ref.fetch("url").split("/")
    key = ref.fetch("index", index)
    type = collection.tr("-", "_").singularize
    if %w[equipment magic-items].include?(collection)
      key = "#{collection}/#{key}"
      type = "equipment"
    elsif section == "levels"
      type = "level"
    end
    result = ref.slice("type").merge("content_type" => type, "source_key" => SOURCE_KEY, "external_key" => key)
    result["name"] = sentence_case(ref["name"]) if ref["name"]
    result["section"] = section if section == "spellcasting"
    result
  end

  def id(model, reference)
    @ids.fetch(model).fetch(reference.fetch("index"))
  end

  def memberships
    replace(ClassSpell, @files["Spells"].flat_map do |key, spell|
      spell.fetch("classes").map { |ref| { class_id: id(CatalogClass, ref), spell_id: @ids[Spell].fetch(key) } }
    end)
    replace(SubclassSpell, @files["Subclasses"].flat_map do |key, subclass|
      subclass.fetch("spells", []).map do |grant|
        { subclass_id: @ids[Subclass].fetch(key), spell_id: id(Spell, grant.fetch("spell")) }
      end.uniq
    end)
    replace(EquipmentCategoryMember, @files["Equipment-Categories"].flat_map do |key, category|
      # The bundled mounts and standard gear lists repeat several items.
      category.fetch("equipment").uniq { |ref| ref.fetch("url") }.map do |ref|
        { equipment_category_id: @ids[EquipmentCategory].fetch(key),
          equipment_id: @ids[Equipment].fetch(reference(ref).fetch("external_key")), }
      end
    end)
    replace(RaceTrait, grants(Race, :race_id, "Races", "traits"))
    replace(SubraceTrait, grants(Subrace, :subrace_id, "Subraces", "racial_traits"))
  end

  def grants(model, column, file, field)
    @files[file].flat_map do |key, row|
      row.fetch(field).each_with_index.map do |ref, index|
        { column => @ids[model].fetch(key), trait_id: id(Trait, ref), position: index }
      end
    end
  end

  # Remove only links with both ends in this source, retired rows included. A link
  # to homebrew content isn't in the SRD files, so an import couldn't restore it.
  def replace(join, rows)
    ends = join.reflect_on_all_associations(:belongs_to).to_h do |association|
      [ association.foreign_key, association.klass.where(content_source: @source).select(:id) ]
    end
    join.where(ends).delete_all
    join.insert_all!(rows)
  end

  def import_classes
    @positions = {}
    levels = @files["Levels"].values.group_by do |row|
      slots = row.fetch("spellcasting", {})
      unless slots.is_a?(Hash) && slots.values.all?(Integer) && (1..20).cover?(row["level"])
        raise ArgumentError, "Invalid progression for #{row["index"]}"
      end
      row.fetch("features").each_with_index { |ref, i| @positions[ref.fetch("index")] = i }
      (row["subclass"] || row.fetch("class")).fetch("index")
    end
    levels.transform_values! do |list|
      list.map { |r| r.except("index", "url", "class", "subclass", "features") }.sort_by { |r| r.fetch("level") }
    end
    write(CatalogClass, "Classes") do |r|
      data = r.slice("spellcasting", "proficiencies", "proficiency_choices", "saving_throws",
        "starting_equipment", "starting_equipment_options", "multi_classing")
      { hit_die: r.fetch("hit_die"), data: data.merge("levels" => levels.fetch(r["index"])) }
    end
    write(Subclass, "Subclasses") do |r|
      { class_id: id(CatalogClass, r.fetch("class")), subclass_flavor: r["subclass_flavor"],
        data: r.slice("spells").merge("levels" => levels.fetch(r["index"])), }
    end
    (@positions.keys - @files["Features"].keys).each { |key| warn "Missing level feature: #{key}" }
    correct_features
    write(Feature, "Features") do |r|
      position = @positions[r["index"]]
      warn "Unclassified feature: #{r["index"]}" unless position || r["automatic"] || r["parent"]
      { class_id: r["subclass"] ? nil : id(CatalogClass, r.fetch("class")),
        subclass_id: r["subclass"] && id(Subclass, r["subclass"]), level: r.fetch("level"),
        is_automatic: !position.nil? || r.fetch("automatic", false), source_position: position, parent_feature_id: nil,
        data: r.slice("prerequisites", "feature_specific", "reference"), }
    end
    parents(Feature, "Features", :parent_feature_id)
  end

  def correct_features
    CORRECTIONS.fetch("Features").each do |key, fix|
      row = @files["Features"].fetch(key)
      unless row.dig("class", "index") == fix["class"] && row.dig("subclass", "index") == fix["subclass"] &&
          row["level"] == fix["level"] && !row.key?("parent") && !@positions.key?(key) && !row.key?("automatic")
        raise ArgumentError, "Stale feature correction: #{key}"
      end
      row["automatic"] = true if fix["automatic"]
      row["parent"] = { "index" => fix["parent"] } if fix["parent"]
    end
  end

  def parents(model, file, column)
    @files[file].each do |key, row|
      next unless row["parent"]
      seen = Set.new
      cursor = row
      while cursor["parent"]
        parent = cursor["parent"].fetch("index")
        raise ArgumentError, "Cycle in #{file} at #{parent}" unless seen.add?(parent)
        cursor = @files[file].fetch(parent)
      end
      model.where(id: @ids[model].fetch(key)).update_all(column => id(model, row["parent"]))
    end
  end

  def import_ancestries
    write(Race, "Races") do |r|
      { walking_speed: r.fetch("speed"), size: r.fetch("size").downcase,
        data: ancestry(r).merge("language_description" => r["language_desc"]), }
    end
    write(Subrace, "Subraces") do |r|
      { race_id: id(Race, r.fetch("race")), data: ancestry(r) }
    end
    write(Trait, "Traits") do |r|
      unless r["parent"]
        r.fetch("races").each do |ref|
          race = ref.fetch("index")
          granted = @files["Races"].dig(race, "traits") || []
          warn "#{race} does not grant #{r["index"]}" unless granted.any? { |t| t["index"] == r["index"] }
        end
      end
      { parent_trait_id: nil, data: r.slice("trait_specific", "proficiencies", "proficiency_choices", "language_options") }
    end
    parents(Trait, "Traits", :parent_trait_id)
  end

  def ancestry(row)
    data = row.slice("ability_bonus_options", "languages", "language_options", "proficiencies",
      "proficiency_choices", "age", "alignment", "size_description")
    data["ability_bonuses"] = row.fetch("ability_bonuses", []).to_h do |bonus|
      ability = bonus.fetch("ability_score").fetch("index")
      unless %w[str dex con int wis cha].include?(ability) && bonus["bonus"].is_a?(Integer)
        raise ArgumentError, "Invalid ability bonus for #{row["index"]}"
      end
      [ ability, bonus.fetch("bonus") ]
    end
    data
  end

  def import_spells
    CORRECTIONS.fetch("Spells").each do |key, fix|
      spell = @files["Spells"].fetch(key)
      additions = fix.fetch("add", {})
      removals = fix.fetch("remove", {})
      unless spell["level"] == fix["level"] && !additions.keys.intersect?(spell.keys) &&
          spell.slice(*removals.keys) == removals
        raise ArgumentError, "Stale spell correction: #{key}"
      end
      spell.except!(*removals.keys).merge!(additions)
    end
    write(Spell, "Spells") do |r|
      validate_spell(r)
      { level: r.fetch("level"), school: r.fetch("school").fetch("index"), is_ritual: r.fetch("ritual"),
        requires_concentration: r.fetch("concentration"), data: r.slice("higher_level", "duration",
          "casting_time", "range", "components", "material", "heal_at_slot_level",
          "hit_point_maximum_at_slot_level", "dc", "attack_type", "area_of_effect", "damage"), }
    end
  end

  def validate_spell(row)
    invalid = "Invalid spell rules for #{row["index"]}"
    raise ArgumentError, invalid unless row.values_at("duration", "casting_time", "range").all?(String)
    raise ArgumentError, invalid if row.key?("attack_type") && !%w[melee ranged].include?(row["attack_type"])
    if row.key?("dc")
      raise ArgumentError, invalid unless %w[str dex con int wis cha].include?(row.dig("dc", "dc_type", "index"))
    end
    tables = row.slice("heal_at_slot_level", "hit_point_maximum_at_slot_level").values
    if row.key?("damage")
      damage = row["damage"]
      raise ArgumentError, invalid unless damage.is_a?(Hash)
      scaling = damage.slice("damage_at_character_level", "damage_at_slot_level")
      raise ArgumentError, invalid unless scaling.one?
      tables.concat(scaling.values)
    end
    tables.each do |table|
      unless table.is_a?(Hash) && table.any? && table.all? { |level, dice| level.match?(/\A\d+\z/) && dice.is_a?(String) }
        raise ArgumentError, invalid
      end
    end
  end

  def import_equipment
    write(EquipmentCategory, "Equipment-Categories") { { data: {} } }
    write(Equipment, "Equipment", "Magic-Items") do |r, file|
      validate_item(r)
      data = r.except("index", "name", "url", "desc", "category_range", "equipment_category", "rarity")
      if r["properties"]
        data["properties"] = r["properties"].filter_map do |ref|
          key = ref.fetch("index")
          next if key == "monk"
          property = @files["Weapon-Properties"].fetch(key)
          { "key" => key, "name" => sentence_case(property.fetch("name")),
            "description" => property.fetch("desc").join("\n\n"), }
        end
      end
      { equipment_category_id: id(EquipmentCategory, r.fetch("equipment_category")),
        is_magic: file == "Magic-Items",
        rarity: r.dig("rarity", "name")&.downcase&.tr(" ", "_"),
        data: data, }
    end
  end

  def validate_item(row)
    %w[range throw_range].each do |field|
      next unless row.key?(field)
      range = row[field]
      unless range.is_a?(Hash) && range["normal"].is_a?(Integer) && range.values.all?(Integer)
        raise ArgumentError, "Invalid #{field} for #{row["index"]}"
      end
    end
    %w[damage two_handed_damage].each do |field|
      next unless row.key?(field)
      unless row[field].is_a?(Hash) && row[field]["damage_dice"].is_a?(String) && row[field]["damage_type"].is_a?(Hash)
        raise ArgumentError, "Invalid #{field} for #{row["index"]}"
      end
    end
    if row.key?("armor_class") && !(row["armor_class"].is_a?(Hash) && row["armor_class"]["base"].is_a?(Integer) && [ true, false ].include?(row["armor_class"]["dex_bonus"]))
      raise ArgumentError, "Invalid armor for #{row["index"]}"
    end
  end

  CATEGORIES = { "Skills" => "skill", "Saving Throws" => "saving_throw", "Weapons" => "weapon",
    "Armor" => "armor", "Artisan's Tools" => "tool", "Musical Instruments" => "tool",
    "Gaming Sets" => "tool", "Vehicles" => "tool", "Other" => "tool", }.freeze

  def import_proficiencies
    write(Proficiency, "Proficiencies") do |r|
      category = CATEGORIES.fetch(r.fetch("type")) do |type|
        warn "Unknown proficiency type: #{type}"
        "other"
      end
      ref = r.fetch("reference")
      key = ref.fetch("index")
      ability = case category
      when "skill" then @files["Skills"].fetch(key).fetch("ability_score").fetch("index")
      when "saving_throw" then key
      end
      collection = ref.fetch("url").split("/")[3]
      { category: category, ability: ability, data: {},
        equipment_id: collection == "equipment" ? @ids[Equipment].fetch("equipment/#{key}") : nil,
        equipment_category_id: collection == "equipment-categories" ? id(EquipmentCategory, ref) : nil, }
    end
  end
end
