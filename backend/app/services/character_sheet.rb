# The read-only response for GET /api/v1/characters/:id.
class CharacterSheet
  # @param character [Character] - A character belonging to the authenticated user.
  def initialize(character)
    @character = character
  end

  def to_h
    abilities = SheetAbilities.new(@character)
    combat = SheetCombatStats.new(@character, abilities)
    resources = SheetResources.new(@character, abilities: abilities)
    casting = SheetCasting.new(@character, abilities: abilities, resources: resources)
    attacks = SheetAttacks.new(@character).attacks

    {
      id: @character.id.to_s,
      lock_version: @character.lock_version,
      name: @character.name,
      token_ink: @character.token_ink,
      rules_version: @character.rules_version,
      alignment: @character.alignment,
      ancestry: { race_name: @character.race_name, subrace_name: @character.subrace_name },
      background_name: @character.background_name,
      classes: classes,
      total_level: @character.total_level,
      proficiency_bonus: abilities.proficiency_bonus,
      hit_points: {
        current: @character.current_hit_points,
        maximum: @character.maximum_hit_points,
        temporary: @character.temporary_hit_points,
      },
      death_saves: { successes: @character.death_save_successes, failures: @character.death_save_failures },
      inspiration: @character.inspiration,
      armor_class: combat.armor_class,
      initiative: combat.initiative,
      speed: combat.speed,
      abilities: abilities.abilities,
      saving_throws: abilities.saving_throws,
      skills: abilities.skills,
      skills_note: abilities.skills_note,
      passives: abilities.passives,
      proficiencies: proficiencies,
      languages: @character.character_languages.order(:id).map { |row| { id: row.id.to_s, name: row.name } },
      resources: resources.resources,
      attacks: attacks,
      actions: SheetActions.new(@character, attacks: attacks).actions,
      spellcasting: casting.spellcasting,
      spells: SheetSpells.new(@character, abilities: abilities, resources: resources, casting: casting).spells,
      feature_groups: SheetFeatures.new(@character, abilities: abilities, resources: resources).feature_groups,
      items: SheetItems.new(@character, resources: resources).items,
      money: %w[copper silver electrum gold platinum].index_with { |coin| @character["#{coin}_pieces"] },
      profile: CharacterPayloads::PROFILE_FIELDS.keys.index_with { |field| @character.profile[field] },
      notes: @character.notes,
      concentration: concentration,
      conditions: conditions,
      exhaustion_level: @character.character_effects.filter_map { |effect| effect.state["level"] }.max || 0,
      level_up_draft: level_up_draft,
      warnings: [],
    }
  end

  private

  def classes
    @character.character_classes.sort_by(&:position).map do |row|
      { id: row.id.to_s, name: row.name, level: row.level, subclass_name: row.subclass_name }
    end
  end

  def proficiencies
    @character.character_proficiencies.sort_by(&:id).filter_map do |row|
      category = (row.proficiency || row).category
      next if %w[skill saving_throw].include?(category)

      rank = row.rank_override || row.rank unless %w[weapon armor].include?(category)
      { id: row.id.to_s, name: row.name, category: category, rank: rank }
    end
  end

  def concentration
    anchor = @character.character_effects.find(&:is_concentration)
    return unless anchor

    { effect_id: anchor.id.to_s, name: anchor.name, spell_path_id: anchor.source_character_spell_id&.to_s }
  end

  def level_up_draft
    draft = @character.character_draft
    return unless draft

    draft.state.slice("to_level", "completed_choices", "total_choices").merge(id: draft.id.to_s)
  end

  def conditions
    # Until the conditions catalog arrives, manual conditions only have their display name
    # in common. Exhaustion and forms carry state and have their own presentation.
    effects = @character.character_effects.select do |effect|
      effect.source_kind == "manual" && !effect.is_concentration && effect.state.empty?
    end
    effects.sort_by(&:id).group_by { |effect| effect.name.squish.downcase }.values.map do |instances|
      first = instances.first
      { key: first.effect_key, name: first.name, instances: instances.size }
    end
  end
end
