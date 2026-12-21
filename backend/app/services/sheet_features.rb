# Read-only Character tab feature groups, parent-child nesting and summary lines.
class SheetFeatures
  ATTACK_MULTIPLIERS = { 2 => "twice", 3 => "three times", 4 => "four times" }.freeze

  # @param character [Character] - Character whose features, classes and proficiencies to read.
  # @param abilities [SheetAbilities] - Ability and skill calculations for modifier and expertise lines.
  # @param resources [SheetResources] - Resource helper for SRD class rows, level tables and shared class lines.
  def initialize(character, abilities: SheetAbilities.new(character),
    resources: SheetResources.new(character, abilities: abilities))
    @character = character
    @abilities = abilities
    @resources = resources
    @classes = character.character_classes.sort_by { |row| [ row.position, row.id ] }
  end

  # @return [Array<Hash>] - Feature groups in Character tab display order.
  def feature_groups
    @feature_groups ||= build_groups
  end

  # Play's Actions list follows the Character tab's order.
  #
  # @return [Hash{Integer => Integer}] - Each feature row's id mapped to its place on the Character tab,
  #   with nested rows straight after their parent.
  def display_positions
    feature_groups
      .flat_map { |group| group[:features].flat_map { |row| [ row[:id], *row[:children].pluck(:id) ] } }
      .each_with_index.to_h { |id, index| [ id.to_i, index ] }
  end

  # Character-dependent lines, shared with Play's Actions list.
  #
  # @param key [String, nil] - SRD feature key, such as second-wind. Nil, for homebrew and manual rows,
  #   has no rule.
  # @return [String, nil] - The line, or nil when no rule covers the key or the character lacks the class.
  def rule_summary(key)
    case key
    when "pact-magic" then class_feature_line("pact_magic", "warlock")
    when "dark-ones-blessing"
      if (warlock = @resources.srd_class("warlock"))
        hp = [ 1, warlock.level + @abilities.modifier("cha") ].max
        "#{hp} temporary hit #{"point".pluralize(hp)} after dropping a foe"
      end
    when "channel-divinity" then class_feature_line("channel_divinity", "paladin")
    when /\Achannel-divinity-(\d)-rest\z/ then class_feature_line("channel_divinity", "cleric", fallback: $1.to_i)
    when /\Adestroy-undead-cr-(.+)-or-below\z/
      cr_value = class_table("cleric")&.dig("destroy_undead_cr")
      cr = cr_value&.positive? ? (cr_value == 0.5 ? "1/2" : cr_value.to_i.to_s) : $1.tr("-", "/")
      "Turn destroys CR #{cr} and below"
    when "channel-divinity-preserve-life"
      level = @resources.srd_class("cleric")&.level
      "Heal #{5 * level} hit points, split within 30 ft" if level
    when "second-wind" then class_feature_line("second_wind", "fighter")
    when /\Aaction-surge-(\d)-uses?\z/ then class_feature_line("action_surge", "fighter", fallback: $1.to_i)
    when /\Aextra-attack-([123])\z/
      extra = class_table("fighter")&.dig("extra_attacks")
      count = extra&.positive? ? extra + 1 : 1 + $1.to_i
      "Attack #{ATTACK_MULTIPLIERS[count]} with the Attack action" if ATTACK_MULTIPLIERS.key?(count)
    when /\A(?:barbarian|monk|paladin|ranger)-extra-attack\z/
      "Attack twice with the Attack action"
    when "arcane-recovery"
      budget = @resources.arcane_recovery_levels(@resources.srd_class("wizard"))
      "Regain up to #{SheetText.quantity(budget, "slot level")} after a short rest" if budget&.positive?
    when "sneak-attack"
      dice = class_table("rogue")&.dig("sneak_attack", "dice_count")
      "#{dice}d6 extra, once a turn" if dice&.positive?
    when /\A(?:rogue|bard)-expertise-[12]\z/
      expertise_summary
    end
  end

  private

  def build_groups
    buckets = {}
    @character.character_features.sort_by { |row| [ row.position, row.id ] }.each do |row|
      meta = group_meta(row)
      (buckets[meta[:key]] ||= meta.merge(rows: []))[:rows] << row
    end

    buckets.values.sort_by { |bucket| bucket[:order] }.map do |bucket|
      { kind: bucket[:kind], label: bucket[:label], features: build_features(bucket[:rows]) }
    end
  end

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
    rule_summary(key) || (row.feature&.summary || row.trait&.summary || row.description).presence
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

  def class_table(srd_key)
    @resources.class_specific(@resources.srd_class(srd_key))
  end

  # Uses come from the class table, or from the feature key (such as action-surge-1-use) when the class
  # row is missing or its table has no count yet.
  def class_feature_line(key, srd_key, fallback: nil)
    klass = @resources.srd_class(srd_key)
    maximum = @resources.class_maximum(key, klass)
    maximum = fallback unless maximum&.positive?
    @resources.class_feature_line(key, klass, maximum: maximum, rest: "short rest",
      level: @resources.pact_magic_slot_level(klass))
  end
end
