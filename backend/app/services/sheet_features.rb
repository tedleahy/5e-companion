# Read-only Character tab feature groups, parent-child nesting and summary lines.
class SheetFeatures
  ATTACK_MULTIPLIERS = { 2 => "twice", 3 => "three times", 4 => "four times" }.freeze

  # @param character [Character] - Character whose features, classes and proficiencies to read.
  # @param abilities [SheetAbilities] - Ability and skill calculations for modifier and expertise lines.
  # @param resources [SheetResources] - Resource helper for SRD class lookup.
  def initialize(character, abilities: SheetAbilities.new(character),
    resources: SheetResources.new(character, abilities: abilities))
    @character = character
    @abilities = abilities
    @resources = resources
    @classes = character.character_classes.sort_by { |row| [ row.position, row.id ] }
    @classes_by_srd_key = @classes.index_by { |row| @resources.srd_class_key(row) }
  end

  # @return [Array<Hash>] - Feature groups in Character tab display order.
  def feature_groups
    buckets = {}
    @character.character_features.sort_by { |row| [ row.position, row.id ] }.each do |row|
      meta = group_meta(row)
      (buckets[meta[:key]] ||= meta.merge(rows: []))[:rows] << row
    end

    buckets.values.sort_by { |bucket| bucket[:order] }.map do |bucket|
      { kind: bucket[:kind], label: bucket[:label], features: build_features(bucket[:rows]) }
    end
  end

  private

  def group_meta(row)
    origin = row.origins.first
    case origin&.dig("kind")
    when "class" then owner_group("class", find_class_owner(row, origin), origin, row)
    when "subclass" then owner_group("subclass", find_subclass_owner(row, origin), origin, row)
    when "race", "subrace"
      label = @character.subrace_name.presence || @character.race_name.presence ||
        origin.dig("source", "name").presence || "Ancestry"
      { key: [ :race ], order: [ 1, 0, 0, 0 ], kind: "race", label: label }
    when "background"
      name = origin.dig("source", "name").presence || @character.background_name.presence
      label = name.nil? ? "Background" : (name.match?(/background\z/i) ? name : "#{name} background")
      { key: [ :background, label ], order: [ 2, 0, 0, 0 ], kind: "background", label: label }
    when "feat"
      level = origin["level"]
      source = origin["source"]
      { key: [ :feat, source&.dig("source_key"), source&.dig("external_key") || row.id, level ],
        order: [ 3, row.position, row.id, 0 ], kind: "feat", label: level ? "Feat, taken at level #{level}" : "Feat", }
    else
      { key: [ :other ], order: [ 4, 0, 0, 0 ], kind: "other", label: "Other" }
    end
  end

  def owner_group(kind, owner, origin, row)
    sub = kind == "subclass"
    if owner
      label = sub ? (owner.subclass_name.presence || origin.dig("source", "name"))&.upcase_first : "#{owner.name} #{owner.level}"
      { key: [ kind, owner.id ], order: [ 0, owner.position, owner.id, sub ? 1 : 0 ],
        kind: kind, label: label || kind.capitalize, }
    else
      source = origin["source"] || {}
      { key: [ :"orphan_#{kind}", source["external_key"] || source["name"] ],
        order: [ 0, Float::INFINITY, row.position, sub ? 1 : 0 ],
        kind: kind, label: source["name"]&.upcase_first || kind.capitalize, }
    end
  end

  def find_class_owner(row, origin)
    return @classes.find { |klass| klass.class_id == row.feature.class_id } if row.feature&.class_id

    key, name = origin["source"]&.values_at("external_key", "name")
    @classes.find { |klass| (key && klass.catalog_class&.external_key == key) || (name && klass.name.casecmp?(name)) }
  end

  def find_subclass_owner(row, origin)
    if (subclass = row.feature&.subclass)
      owner = @classes.find { |klass| klass.subclass_id == subclass.id } ||
        @classes.find { |klass| klass.class_id == subclass.class_id }
      return owner if owner
    end

    key, name = origin["source"]&.values_at("external_key", "name")
    @classes.find { |klass| (key && klass.subclass&.external_key == key) || (name && klass.subclass_name&.casecmp?(name)) } ||
      @character.character_resources.find { |resource| resource.name == row.name }&.character_class
  end

  # Nest catalog children only when their top-level parent row is present in the same group.
  def build_features(rows)
    by_feature = {}
    by_trait = {}
    rows.each do |row|
      by_feature[row.feature_id] ||= row if row.feature_id
      by_trait[row.trait_id] ||= row if row.trait_id
    end
    parent_of = ->(row) { by_feature[row.feature&.parent_feature_id] || by_trait[row.trait&.parent_trait_id] }

    top_level = []
    children = Hash.new { |hash, key| hash[key] = [] }
    rows.each do |row|
      parent = parent_of.call(row)
      if parent && parent != row && parent_of.call(parent).nil?
        children[parent.id] << { id: row.id.to_s, name: row.name }
      else
        top_level << row
      end
    end

    top_level.map { |row| { id: row.id.to_s, name: row.name, summary: feature_summary(row), children: children[row.id] } }
  end

  def feature_summary(row)
    key = SheetActions::Srd.key(row.feature)
    dynamic_summary(key) || (row.feature&.summary || row.trait&.summary || row.description).presence
  end

  def dynamic_summary(key)
    case key
    when "pact-magic"
      slots = level_row(@classes_by_srd_key["warlock"])&.dig("spellcasting") || {}
      level, uses = (1..5).map { |slot| [ slot, slots["spell_slots_level_#{slot}"] ] }.find { |_, count| count&.positive? }
      "#{quantity(uses, "#{level.ordinalize}-level slot").upcase_first}, short rest" if level && uses
    when "dark-ones-blessing"
      if (warlock = @classes_by_srd_key["warlock"])
        hp = [ 1, warlock.level + @abilities.modifier("cha") ].max
        "#{hp} temporary hit #{"point".pluralize(hp)} after dropping a foe"
      end
    when /\Achannel-divinity(?:-[123]-rest)?\z/
      uses = if key == "channel-divinity"
        1 if @classes_by_srd_key["paladin"]&.level.to_i >= 3
      else
        charges = class_specific("cleric")&.dig("channel_divinity_charges")
        (charges if charges&.positive?) || key[/\Achannel-divinity-(\d)-rest\z/, 1]&.to_i
      end
      "#{quantity(uses, "use").upcase_first}, short rest" if uses
    when /\Adestroy-undead-cr-(.+)-or-below\z/
      cr_value = class_specific("cleric")&.dig("destroy_undead_cr")
      cr = cr_value&.positive? ? (cr_value == 0.5 ? "1/2" : cr_value.to_i.to_s) : $1.tr("-", "/")
      "Turn destroys CR #{cr} and below"
    when "channel-divinity-preserve-life"
      level = @classes_by_srd_key["cleric"]&.level
      "Heal #{5 * level} hit points, split within 30 ft" if level
    when "second-wind"
      level = @classes_by_srd_key["fighter"]&.level
      "Heal 1d10+#{level}, short rest" if level
    when /\Aaction-surge-(\d)-uses?\z/
      surges = class_specific("fighter")&.dig("action_surges")
      "#{quantity((surges if surges&.positive?) || $1.to_i, "extra action").upcase_first}, short rest"
    when /\Aextra-attack-([123])\z/
      extra = class_specific("fighter")&.dig("extra_attacks")
      count = extra&.positive? ? extra + 1 : 1 + $1.to_i
      "Attack #{ATTACK_MULTIPLIERS[count]} with the Attack action" if ATTACK_MULTIPLIERS.key?(count)
    when /\A(?:barbarian|monk|paladin|ranger)-extra-attack\z/
      "Attack twice with the Attack action"
    when "arcane-recovery"
      wizard = @classes_by_srd_key["wizard"]
      budget = class_specific("wizard")&.dig("arcane_recovery_levels") || (wizard && (wizard.level + 1).div(2))
      "Regain up to #{quantity(budget, "slot level")} after a short rest" if budget&.positive?
    when "sneak-attack"
      rogue = @classes_by_srd_key["rogue"]
      dice = class_specific("rogue")&.dig("sneak_attack", "dice_count") || (rogue && (rogue.level + 1).div(2))
      "#{dice}d6 extra, once a turn" if dice&.positive?
    when /\A(?:rogue|bard)-expertise-[12]\z/
      expertise_summary
    end
  end

  def expertise_summary
    skills = @abilities.skills.select { |skill| skill[:rank] == "expertise" }.pluck(:name)
    tools = @character.character_proficiencies
      .select { |row| (row.proficiency || row).category == "tool" }
      .sort_by { |row| [ row.proficiency ? 0 : 1, row.id.to_i ] }
      .group_by { |row| row.proficiency_id || row.name.downcase }
      .values
      .filter_map do |rows|
        winner = rows.max_by { |row| CharacterPayloads::RANKS.index(row.rank_override || row.rank) }
        next unless (winner.rank_override || winner.rank) == "expertise"

        (winner.proficiency&.name || winner.name).sub(/\A[A-Z]/, &:downcase)
      end
    names = skills + tools
    return nil if names.empty?

    list = names.size == 1 ? names.first : "#{names[0..-2].join(", ")} and #{names.last}"
    "Double proficiency on #{list}"
  end

  def level_row(character_class)
    levels = character_class&.catalog_class&.data&.dig("levels")
    levels&.find { |row| row["level"] == [ character_class.level, 20 ].min }
  end

  def class_specific(srd_key)
    level_row(@classes_by_srd_key[srd_key])&.dig("class_specific")
  end

  def quantity(count, noun)
    "#{SheetResources::NUMBER_WORDS[count] || count} #{noun.pluralize(count)}"
  end
end
