# Read-only Character tab feature groups, parent-child nesting and summary lines.
class SheetFeatures
  ATTACK_MULTIPLIERS = { 2 => "twice", 3 => "three times", 4 => "four times" }.freeze

  # Lines that Resources shows too: SRD feature key => [resource key, owning SRD class].
  SHARED_LINES = {
    "pact-magic" => %w[pact_magic warlock],
    "channel-divinity" => %w[channel_divinity paladin],
    "second-wind" => %w[second_wind fighter],
  }.freeze

  # One Character tab group. Rows with equal keys share a group. `sort` starts with the group's tier
  # (class, race, background, feat, other), then whatever breaks ties inside that tier.
  Group = Data.define(:key, :kind, :label, :sort)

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

  # Character-dependent lines, shared with Play's Actions list. Several SRD keys carry a count, such as
  # action-surge-1-use, which stands in when the class row or its level table has none.
  #
  # @param key [String, nil] - SRD feature key, such as second-wind. Nil, for homebrew and manual rows,
  #   has no rule.
  # @return [String, nil] - The line, or nil when no rule covers the key or the character lacks the class.
  def rule_summary(key)
    return class_feature_line(*SHARED_LINES[key]) if SHARED_LINES.key?(key)

    case key
    when "dark-ones-blessing" then dark_ones_blessing
    when "channel-divinity-preserve-life" then preserve_life
    when "arcane-recovery" then arcane_recovery
    when "sneak-attack" then sneak_attack
    when /\Achannel-divinity-(?<uses>\d)-rest\z/
      class_feature_line("channel_divinity", "cleric", fallback: Regexp.last_match(:uses).to_i)
    when /\Aaction-surge-(?<uses>\d)-uses?\z/
      class_feature_line("action_surge", "fighter", fallback: Regexp.last_match(:uses).to_i)
    when /\Adestroy-undead-cr-(?<cr>.+)-or-below\z/ then destroy_undead(Regexp.last_match(:cr).tr("-", "/"))
    when /\Aextra-attack-(?<extra>[123])\z/ then fighter_extra_attack(Regexp.last_match(:extra).to_i)
    # These classes never gain a third attack, so they don't read the Fighter table.
    when /\A(?:barbarian|monk|paladin|ranger)-extra-attack\z/ then "Attack twice with the Attack action"
    when /\A(?:rogue|bard)-expertise-[12]\z/ then expertise_summary
    end
  end

  private

  def build_groups
    groups = {}
    @character.character_features.sort_by { |row| [ row.position, row.id ] }.each do |row|
      group = group_for(row)
      (groups[group.key] ||= [ group, [] ]).last << row
    end

    groups.values.sort_by { |group, _| group.sort }.map do |group, rows|
      { kind: group.kind, label: group.label, features: build_features(rows) }
    end
  end

  def group_for(row)
    origin = row.origins.first
    case origin&.dig("kind")
    when "class", "subclass" then class_group(origin, row)
    when "race", "subrace" then Group.new([ :race ], "race", race_label(origin), [ 1 ])
    when "background"
      label = background_label(origin)
      Group.new([ :background, label ], "background", label, [ 2 ])
    when "feat" then feat_group(origin, row)
    else Group.new([ :other ], "other", "Other", [ 4 ])
    end
  end

  # Classes sort by stored position, each with its subclass straight after it.
  def class_group(origin, row)
    kind = origin["kind"]
    subclass = kind == "subclass"
    owner = subclass ? find_subclass_owner(row, origin) : find_class_owner(row, origin)
    return missing_class_group(kind, origin, row) unless owner

    label = subclass ? subclass_label(owner, origin) : "#{owner.name} #{owner.level}"
    Group.new([ kind, owner.id ], kind, label, [ 0, owner.position, owner.id, subclass ? 1 : 0 ])
  end

  def subclass_label(owner, origin)
    (owner.subclass_name.presence || origin.dig("source", "name"))&.upcase_first || "Subclass"
  end

  # A feature whose class row is gone groups by its source, after every class that's present.
  def missing_class_group(kind, origin, row)
    source = origin["source"] || {}
    label = source["name"]&.upcase_first || kind.capitalize
    Group.new([ :"orphan_#{kind}", source["external_key"] || source["name"] ], kind, label,
      [ 0, Float::INFINITY, row.position, kind == "subclass" ? 1 : 0 ])
  end

  # One group holds race and subrace traits, named for the most specific ancestry the sheet knows.
  def race_label(origin)
    @character.subrace_name.presence || @character.race_name.presence ||
      origin.dig("source", "name").presence || "Ancestry"
  end

  def background_label(origin)
    name = origin.dig("source", "name").presence || @character.background_name.presence
    return "Background" unless name

    name.match?(/background\z/i) ? name : "#{name} background"
  end

  # Each feat is its own group, in the order the player saved them.
  def feat_group(origin, row)
    level = origin["level"]
    source = origin["source"] || {}
    label = level ? "Feat, taken at level #{level}" : "Feat"
    key = [ :feat, source["source_key"], source["external_key"] || row.id, level ]
    Group.new(key, "feat", label, [ 3, row.position, row.id ])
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

  # Uses come from the class table, or from the feature key's count when the class row is missing or
  # its table has no count yet.
  def class_feature_line(key, srd_key, fallback: nil)
    klass = @resources.srd_class(srd_key)
    maximum = @resources.class_maximum(key, klass)
    maximum = fallback unless maximum&.positive?
    @resources.class_feature_line(key, klass, maximum: maximum, rest: "short rest",
      level: @resources.pact_magic_slot_level(klass))
  end

  def class_table(srd_key)
    @resources.class_specific(@resources.srd_class(srd_key))
  end

  def dark_ones_blessing
    warlock = @resources.srd_class("warlock")
    return unless warlock

    hit_points = [ 1, warlock.level + @abilities.modifier("cha") ].max
    "#{hit_points} temporary hit #{"point".pluralize(hit_points)} after dropping a foe"
  end

  def preserve_life
    level = @resources.srd_class("cleric")&.level
    "Heal #{5 * level} hit points, split within 30 ft" if level
  end

  def arcane_recovery
    levels = @resources.arcane_recovery_levels(@resources.srd_class("wizard"))
    "Regain up to #{SheetText.quantity(levels, "slot level")} after a short rest" if levels&.positive?
  end

  def sneak_attack
    dice = class_table("rogue")&.dig("sneak_attack", "dice_count")
    "#{dice}d6 extra, once a turn" if dice&.positive?
  end

  # @param fallback_cr [String] - The CR in the feature key, such as 1/2, for when the table has none.
  def destroy_undead(fallback_cr)
    cr = class_table("cleric")&.dig("destroy_undead_cr")
    "Turn destroys CR #{cr&.positive? ? format_cr(cr) : fallback_cr} and below"
  end

  # The level table stores CR 1/2 as 0.5 and whole CRs as floats, such as 2.0.
  def format_cr(cr)
    cr == 0.5 ? "1/2" : cr.to_i.to_s
  end

  # SRD Fighter keys count the extra attacks: extra-attack-2 means three attacks in all.
  def fighter_extra_attack(fallback_extra)
    extra = class_table("fighter")&.dig("extra_attacks")
    attacks = 1 + (extra&.positive? ? extra : fallback_extra)
    "Attack #{ATTACK_MULTIPLIERS[attacks]} with the Attack action" if ATTACK_MULTIPLIERS.key?(attacks)
  end

  def expertise_summary
    skills = @abilities.skills.select { |skill| skill[:rank] == "expertise" }.pluck(:name)
    names = skills + expertise_tools
    return nil if names.empty?

    list = names.size == 1 ? names.first : "#{names[0..-2].join(", ")} and #{names.last}"
    "Double proficiency on #{list}"
  end

  # Catalog tools come before hand-added ones, each in the order added. A tool with several rows takes
  # its highest rank.
  def expertise_tools
    rank = ->(row) { row.rank_override || row.rank }
    @character.character_proficiencies
      .select { |row| (row.proficiency || row).category == "tool" }
      .sort_by { |row| [ row.proficiency ? 0 : 1, row.id.to_i ] }
      .group_by { |row| row.proficiency_id || row.name.downcase }
      .filter_map do |_, rows|
        best = rows.max_by { |row| CharacterPayloads::RANKS.index(rank.call(row)) }
        # Tool names read mid-sentence, such as thieves' tools.
        (best.proficiency&.name || best.name).sub(/\A[A-Z]/, &:downcase) if rank.call(best) == "expertise"
      end
  end
end
