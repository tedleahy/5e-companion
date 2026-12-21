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
    rows = @character.character_features.sort_by { |row| [ row.position, row.id ] }
    buckets = {}
    rows.each do |row|
      meta = group_meta(row)
      bucket = buckets[meta[:key]] ||= meta.merge(rows: [])
      bucket[:rows] << row
    end

    buckets.values.sort_by { |bucket| bucket[:order] }.map do |bucket|
      { kind: bucket[:kind], label: bucket[:label], features: build_features(bucket[:rows]) }
    end
  end

  private

  def group_meta(row)
    origin = row.origins.first
    case origin&.dig("kind")
    when "class" then class_group_meta(row, origin)
    when "subclass" then subclass_group_meta(row, origin)
    when "race", "subrace" then race_group_meta(origin)
    when "background" then background_group_meta(origin)
    when "feat" then feat_group_meta(row, origin)
    else { key: [ :other ], order: [ 4, 0, 0, 0 ], kind: "other", label: "Other" }
    end
  end

  def class_group_meta(row, origin)
    owner = find_class_owner(row, origin)
    if owner
      { key: [ :class, owner.id ], order: [ 0, owner.position, owner.id, 0 ],
        kind: "class", label: "#{owner.name} #{owner.level}", }
    else
      source_key = origin.dig("source", "external_key") || origin.dig("source", "name")
      label = origin.dig("source", "name")&.upcase_first || "Class"
      { key: [ :orphan_class, source_key ], order: [ 0, Float::INFINITY, row.position, 0 ],
        kind: "class", label: label, }
    end
  end

  def subclass_group_meta(row, origin)
    owner = find_subclass_owner(row, origin)
    if owner
      label = (owner.subclass_name.presence || origin.dig("source", "name"))&.upcase_first || "Subclass"
      { key: [ :subclass, owner.id ], order: [ 0, owner.position, owner.id, 1 ],
        kind: "subclass", label: label, }
    else
      source_key = origin.dig("source", "external_key") || origin.dig("source", "name")
      label = origin.dig("source", "name")&.upcase_first || "Subclass"
      { key: [ :orphan_subclass, source_key ], order: [ 0, Float::INFINITY, row.position, 1 ],
        kind: "subclass", label: label, }
    end
  end

  def race_group_meta(origin)
    label = @character.subrace_name.presence || @character.race_name.presence ||
      origin.dig("source", "name").presence || "Ancestry"
    { key: [ :race ], order: [ 1, 0, 0, 0 ], kind: "race", label: label }
  end

  def background_group_meta(origin)
    name = origin.dig("source", "name").presence || @character.background_name.presence
    label = if name.nil?
      "Background"
    elsif name.match?(/background\z/i)
      name
    else
      "#{name} background"
    end
    { key: [ :background, label ], order: [ 2, 0, 0, 0 ], kind: "background", label: label }
  end

  def feat_group_meta(row, origin)
    level = origin["level"]
    source = origin["source"]
    key = [ :feat, source&.dig("source_key"), source&.dig("external_key") || row.id, level ]
    label = level ? "Feat, taken at level #{level}" : "Feat"
    { key: key, order: [ 3, row.position, row.id, 0 ], kind: "feat", label: label }
  end

  def find_class_owner(row, origin)
    class_id = row.feature&.class_id
    return @classes.find { |klass| klass.class_id == class_id } if class_id

    external_key = origin.dig("source", "external_key")
    name = origin.dig("source", "name")
    @classes.find do |klass|
      (external_key && klass.catalog_class&.external_key == external_key) ||
        (name && klass.name.casecmp?(name))
    end
  end

  def find_subclass_owner(row, origin)
    subclass = row.feature&.subclass
    if subclass
      owner = @classes.find { |klass| klass.subclass_id == subclass.id } ||
        @classes.find { |klass| klass.class_id == subclass.class_id }
      return owner if owner
    end

    external_key = origin.dig("source", "external_key")
    name = origin.dig("source", "name")
    @classes.find do |klass|
      (external_key && klass.subclass&.external_key == external_key) ||
        (name && klass.subclass_name&.casecmp?(name))
    end || @character.character_resources.find { |res| res.name == row.name }&.character_class
  end

  # Nest catalog children only when their parent row is present in the same group.
  def build_features(rows)
    by_feature_id = {}
    by_trait_id = {}
    rows.each do |row|
      by_feature_id[row.feature_id] ||= row if row.feature_id
      by_trait_id[row.trait_id] ||= row if row.trait_id
    end

    top_level = []
    children_by_parent = Hash.new { |hash, key| hash[key] = [] }
    rows.each do |row|
      parent = by_feature_id[row.feature&.parent_feature_id] || by_trait_id[row.trait&.parent_trait_id]
      if parent && parent != row
        children_by_parent[parent.id] << { id: row.id.to_s, name: row.name }
      else
        top_level << row
      end
    end

    top_level.map do |row|
      {
        id: row.id.to_s,
        name: row.name,
        summary: feature_summary(row),
        children: children_by_parent[row.id],
      }
    end
  end

  def feature_summary(row)
    key = SheetActions::Srd.key(row.feature)
    dynamic = dynamic_summary(key) if key
    return dynamic if dynamic

    (row.feature&.summary || row.trait&.summary || row.description).presence
  end

  def dynamic_summary(key)
    case key
    when "pact-magic" then pact_magic_summary
    when "dark-ones-blessing" then dark_ones_blessing_summary
    when /\Achannel-divinity(?:-[123]-rest)?\z/ then channel_divinity_summary(key)
    when /\Adestroy-undead-cr-(.+)-or-below\z/ then destroy_undead_summary($1)
    when "channel-divinity-preserve-life" then preserve_life_summary
    when "second-wind" then second_wind_summary
    when /\Aaction-surge-(\d)-uses?\z/ then action_surge_summary($1.to_i)
    when /\Aextra-attack-([123])\z/ then extra_attack_summary(1 + $1.to_i)
    when /\A(?:barbarian|monk|paladin|ranger)-extra-attack\z/ then "Attack twice with the Attack action"
    when "arcane-recovery" then arcane_recovery_summary
    when "sneak-attack" then sneak_attack_summary
    when /\A(?:rogue|bard)-expertise-[12]\z/ then expertise_summary
    end
  end

  def pact_magic_summary
    warlock = @classes_by_srd_key["warlock"]
    slots = level_row(warlock)&.dig("spellcasting") || {}
    level, uses = (1..5).map { |slot| [ slot, slots["spell_slots_level_#{slot}"] ] }.find { |_, count| count&.positive? }
    "#{quantity(uses, "#{level.ordinalize}-level slot").upcase_first}, short rest" if level && uses
  end

  def dark_ones_blessing_summary
    warlock = @classes_by_srd_key["warlock"]
    return unless warlock

    hp = [ 1, warlock.level + @abilities.modifier("cha") ].max
    "#{hp} temporary hit #{"point".pluralize(hp)} after dropping a foe"
  end

  def channel_divinity_summary(key)
    uses = if key == "channel-divinity"
      paladin = @classes_by_srd_key["paladin"]
      1 if paladin && paladin.level >= 3
    else
      charges = class_specific(@classes_by_srd_key["cleric"])&.dig("channel_divinity_charges")
      (charges if charges&.positive?) || key[/\Achannel-divinity-(\d)-rest\z/, 1]&.to_i
    end
    "#{quantity(uses, "use").upcase_first}, short rest" if uses
  end

  def destroy_undead_summary(key_cr)
    cr_value = class_specific(@classes_by_srd_key["cleric"])&.dig("destroy_undead_cr")
    cr = if cr_value&.positive?
      cr_value == 0.5 ? "1/2" : cr_value.to_i.to_s
    else
      key_cr.tr("-", "/")
    end
    "Turn destroys CR #{cr} and below"
  end

  def preserve_life_summary
    cleric = @classes_by_srd_key["cleric"]
    "Heal #{5 * cleric.level} hit points, split within 30 ft" if cleric
  end

  def second_wind_summary
    fighter = @classes_by_srd_key["fighter"]
    "Heal 1d10+#{fighter.level}, short rest" if fighter
  end

  def action_surge_summary(fallback_uses)
    surges = class_specific(@classes_by_srd_key["fighter"])&.dig("action_surges")
    uses = (surges if surges&.positive?) || fallback_uses
    "#{quantity(uses, "extra action").upcase_first}, short rest"
  end

  def extra_attack_summary(fallback_count)
    extra = class_specific(@classes_by_srd_key["fighter"])&.dig("extra_attacks")
    count = extra&.positive? ? extra + 1 : fallback_count
    "Attack #{ATTACK_MULTIPLIERS[count]} with the Attack action" if ATTACK_MULTIPLIERS.key?(count)
  end

  def arcane_recovery_summary
    wizard = @classes_by_srd_key["wizard"]
    budget = class_specific(wizard)&.dig("arcane_recovery_levels") || (wizard && (wizard.level + 1).div(2))
    "Regain up to #{quantity(budget, "slot level")} after a short rest" if budget&.positive?
  end

  def sneak_attack_summary
    rogue = @classes_by_srd_key["rogue"]
    dice = class_specific(rogue)&.dig("sneak_attack", "dice_count") || (rogue && (rogue.level + 1).div(2))
    "#{dice}d6 extra, once a turn" if dice&.positive?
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

  def class_specific(character_class)
    level_row(character_class)&.dig("class_specific")
  end

  def quantity(count, noun)
    word = SheetResources::NUMBER_WORDS[count] || count.to_s
    "#{word} #{noun.pluralize(count)}"
  end
end
