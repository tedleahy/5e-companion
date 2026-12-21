# Read-only Spells tab entries, ordering, marks and summaries for one character sheet.
class SheetSpells
  CASTING_TIMES = {
    "1 action" => "Action",
    "1 bonus action" => "Bonus action",
    "1 reaction" => "Reaction",
  }.freeze

  ALWAYS_PREPARED_LABELS = {
    "cleric" => "Domain",
    "druid" => "Circle",
    "paladin" => "Oath",
  }.freeze

  # @param character [Character] - Character whose spells to list.
  # @param abilities [SheetAbilities] - Ability modifier helper for spell rolls.
  # @param resources [SheetResources] - Resource helper for casting sources and Pact magic checks.
  # @param casting [SheetCasting] - Casting source and per-path stat helper.
  def initialize(character, abilities: SheetAbilities.new(character),
    resources: SheetResources.new(character, abilities: abilities),
    casting: SheetCasting.new(character, abilities: abilities, resources: resources))
    @character = character
    @abilities = abilities
    @resources = resources
    @casting = casting
  end

  # @return [Array<Hash>] - Spells in display order: level, always prepared first, then name.
  def spells
    active_spell_id = @character.character_effects.find(&:is_concentration)&.source_character_spell_id
    groups = @character.character_spells.sort_by(&:id).group_by { |path| path.spell || path }
    groups.map { |target, paths| build_spell(target, paths, active_spell_id) }
      .sort_by { |entry| entry.delete(:sort_key) }
  end

  private

  def build_spell(target, paths, active_spell_id)
    spell = target if target.is_a?(Spell)
    name = spell ? spell.name : paths.first.name
    level = spell ? spell.level : paths.first.level
    always_prepared = paths.any? { |path| path.roles.include?("always_prepared") }
    {
      name: name,
      level: level,
      summary: spell && summary(spell, paths),
      marks: marks(paths, active_spell_id),
      paths: paths.map { |path| path_row(path) },
      sort_key: [ level.nil? ? 1 : 0, level || 0, always_prepared ? 0 : 1, name.downcase, paths.first.id ],
    }
  end

  def path_row(path)
    stats = @casting.path_casting(path)
    {
      id: path.id.to_s,
      casting_source_id: @casting.casting_source_id(path),
      prepared: castable?(path),
      cast_at_level: stats[:cast_at_level],
      uses_resource_id: stats[:uses_resource_id],
    }
  end

  def castable?(path)
    path.prepared || path.roles.include?("always_prepared")
  end

  def marks(paths, active_spell_id)
    result = []
    if active_spell_id && paths.any? { |path| path.id == active_spell_id }
      result << { label: "Active", tone: "conc" }
    end
    if paths.size > 1
      result << { label: "#{paths.size} paths", tone: "ok" }
    elsif (label = single_path_mark(paths.first))
      result << { label: label, tone: "ok" }
    end
    result
  end

  def single_path_mark(path)
    origin_label = SheetCasting::ORIGIN_KINDS.dig(path.origins.first&.dig("kind"), 1)
    if path.roles.include?("always_prepared")
      return ALWAYS_PREPARED_LABELS.fetch(@resources.srd_class_key(path.character_class), "Always prepared") if path.character_class

      return origin_label || "Always prepared"
    end
    origin_label if path.character_class.nil?
  end

  def summary(spell, paths)
    active_paths = paths.select { |path| castable?(path) }
    active_paths = paths if active_paths.empty?
    rolls = active_paths.map { |path| [ path, SheetSpellRoll.new(path, @casting, abilities: @abilities) ] }

    head = [ casting_time(spell), range(spell) ].compact
    if rolls.map { |_, roll| roll.level }.uniq.size > 1
      head << "concentration" if spell.requires_concentration?
      clauses = rolls.map { |path, roll| "at #{roll.level.ordinalize} #{path_source(path)}" }
      prefix = head.join(", ")
      return prefix.empty? ? "Cast #{clauses.join(", ")}." : "#{prefix}. Cast #{clauses.join(", ")}."
    end

    single_summary(spell, head, rolls.first.last)
  end

  def single_summary(spell, head, roll)
    damage = roll.damage_summary
    middle = if spell.requires_concentration?
      "concentration"
    elsif (ability = spell.data.dig("dc", "dc_type", "external_key"))
      dc = roll.stats.dig(:save_dc, :value)
      dc ? "#{ability.capitalize} save #{dc}" : "#{ability.capitalize} save"
    elsif (hit_points = roll.hit_point_summary)
      hit_points
    elsif !damage
      duration(spell)
    end
    [ *head, middle, damage ].compact.join(", ").presence
  end

  def casting_time(spell)
    time = spell.data["casting_time"]
    return unless time.present?

    CASTING_TIMES.fetch(time) { time.upcase_first }
  end

  def range(spell)
    value = spell.data["range"]
    return unless value.present?

    value.sub(/ feet\z/, " ft").downcase
  end

  def duration(spell)
    value = spell.data["duration"]
    return unless value.present? && !value.casecmp?("Instantaneous")

    value.downcase
  end

  def path_source(path)
    if path.character_class
      return @resources.pact_magic_class?(path.character_class) ? "by Pact magic" : "by #{path.character_class.name}"
    end

    origin = path.origins.first
    case origin&.dig("kind")
    when "feat" then "by the feat"
    when "feature" then "by the feature"
    when "race", "subrace" then "by the trait"
    when "item" then "from the #{item_noun(origin.dig("source", "name"))}"
    else "by a manual path"
    end
  end

  def item_noun(name)
    return "item" unless name.present?

    name.split(/\s+of\s+/i, 2).first.downcase
  end
end
