# Play actions, in the order each group appears on the sheet.
class SheetActions
  TYPES = %w[action bonus_action reaction no_action].freeze

  # @param character [Character] - Character whose actions to list.
  # @param attacks [Array<Hash>] - The same attack rows shown on Play, for Opportunity attack.
  def initialize(character, attacks: SheetAttacks.new(character).attacks)
    @character = character
    @attacks = attacks
    @resources = SheetResources.new(character)
    @casting = SheetCasting.new(character, resources: @resources)
    @features = character.character_features
    @keys = Srd.feature_keys(character)
    @paths = character.character_spells.sort_by(&:id).group_by { |path| path.spell || path }
  end

  def actions
    common = action("common_actions", "Common actions", "Dash, Disengage, Dodge, Help, Hide, Ready, Search")
    rows = [ attack_action, *spell_actions, cast_action, *feature_actions, *manual_actions, common, opportunity_attack ].compact
    groups = rows.group_by { |row| row[:type] }
    TYPES.flat_map { |type| groups.fetch(type, []) }
  end

  private

  def action(kind, name, summary, type: "action", id: kind, marks: [])
    { id: id, type: type, kind: kind, name: name, summary: summary, marks: marks }
  end

  def attack_action
    # Extra attack features do not stack across classes.
    count = @keys.filter_map do |key|
      case key
      when /\Aextra-attack-([123])\z/ then 1 + $1.to_i
      when /\A(barbarian|monk|paladin|ranger)-extra-attack\z/ then 2
      end
    end.max
    if !count && @keys.include?("eldritch-invocation-thirsting-blade")
      return action("attack", "Attack", "Two attacks with the pact weapon")
    end
    return unless count

    action("attack", "Attack", "#{SheetResources::NUMBER_WORDS[count].capitalize} attacks, plus a special attack")
  end

  # Hex lives in the demo homebrew catalog, where the grant has a stable UUID.
  HEX = "6a826117-428c-4c62-8a7b-8ce6d0f09f10"

  def spell_actions
    active = @character.character_effects.find(&:is_concentration)&.source_character_spell_id
    @paths.filter_map do |spell, paths|
      next unless spell.is_a?(Spell)

      rule = SrdImporter::SUMMARIES.dig("spell", Srd.key(spell)) || {}
      recurring = spell.external_key == HEX ? spell.summary : rule["recurring_summary"]
      if recurring && active && paths.any? { |path| path.id == active }
        type = rule["recurring_action"] || rule["attack_action"] || casting_time(spell)
        action("spell", spell.name, recurring, type: type, id: "spell-#{spell.id}", marks: [ { label: "Active", tone: "conc" } ])
      else
        path = paths.find { |grant| @casting.path_casting(grant)[:uses_resource_id] }
        limited_spell(path, paths.size) if path
      end
    end
  end

  def casting_time(spell)
    case spell.data["casting_time"]
    when /bonus action/ then "bonus_action"
    when /reaction/ then "reaction"
    else "action"
    end
  end

  def limited_spell(path, count)
    spell = path.spell
    range = spell.data["range"]&.sub(/ feet\z/, " ft")
    time = spell.data["casting_time"]
    duration = time if time&.match?(/minute|hour/)
    text = [ duration, range, SheetSpellRoll.new(path, @casting).hit_point_summary ].compact.join(", ")
    marks = []
    if count > 1
      ways = SheetResources::NUMBER_WORDS[count] || count.to_s
      text += ". #{ways.capitalize} ways to cast."
      marks << { label: "#{count} paths", tone: "ok" }
    end
    action("spell", spell.name, text.presence, type: casting_time(spell), id: "spell-#{spell.id}", marks: marks)
  end

  def cast_action
    leveled = @paths.select { |spell, _| spell.level.to_i.positive? }
    return if leveled.empty?

    count = leveled.count { |_, paths| paths.any? { |path| path.prepared || path.roles.include?("always_prepared") } }
    label = @casting.spellcasting.any? { |card| card[:preparation] } ? "prepared" : "known"
    slots = @resources.resources.select { |row| %w[pact_magic spell_slots].include?(row[:kind]) }.sum { |row| row[:current] }
    known = SheetResources::NUMBER_WORDS[count] || count.to_s
    # When the first count needs digits, keep both counts numeric (Alarra).
    left = count > 10 ? slots.to_s : (SheetResources::NUMBER_WORDS[slots] || slots.to_s)
    action("cast_a_spell", "Cast a spell", "#{known.capitalize} #{label}, #{left} #{"slot".pluralize(slots)} left")
  end

  def manual_actions
    @character.character_actions.sort_by(&:id).filter_map do |row|
      next if row.action_type == "attack"

      type = TYPES.include?(row.action_type) ? row.action_type : "no_action"
      action("manual", row.name, manual_summary(row.state), type: type, id: "manual-#{row.id}")
    end
  end

  def manual_summary(state)
    parts = []
    parts << format("%+d to hit", state["attack_bonus"]) if state["attack_bonus"]
    parts << "DC #{state["save_dc"]}" if state["save_dc"]
    parts << state.values_at("damage", "damage_type").compact.join(" ") if state["damage"]
    parts << "#{state["reach"]} ft" if state["reach"]
    if state["range_normal"]
      parts << "#{state.values_at("range_normal", "range_long").compact.join("/")} ft"
    end
    parts << state["display_text"] if state["display_text"].present?
    parts.join(", ").presence
  end

  def opportunity_attack
    melee = @attacks.find { |attack| attack[:reach] && !attack[:id].start_with?("spell-") }
    return unless melee

    text = melee[:name]
    text += format(", %+d to hit", melee[:attack_bonus]) if melee[:attack_bonus]
    action("opportunity_attack", "Opportunity attack", text, type: "reaction")
  end

  def feature_actions
    rules = FeatureRules.new(@character, @resources, @casting, @keys)
    # A sheet may retain earlier grants when a class gains another use.
    seen = Set.new
    @features.sort_by { |row| rules.order(row) }.filter_map do |row|
      key = Srd.key(row.feature)
      key = "channel-divinity-turn-undead" if key&.match?(/\Achannel-divinity-[123]-rest\z/)
      key = "action-surge-1-use" if key == "action-surge-2-uses"
      action_type = SrdImporter::SUMMARIES.dig("feature", key, "action_type")
      if !row.feature && row.name == "Portent" && row.origins.first&.dig("kind") == "subclass" && rules.pool("portent")
        key = "portent"
        action_type = "no_action"
      end
      next unless action_type && seen.add?(key)

      name = key == "channel-divinity-turn-undead" ? "Turn undead" : row.name
      marks = key.start_with?("channel-divinity-") ? [ { label: "Channel", tone: "ok" } ] : []
      action("feature", name, rules.summary(key, row), type: action_type, id: "feature-#{row.id}", marks: marks)
    end
  end
end
