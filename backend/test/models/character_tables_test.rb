require "test_helper"

class CharacterTablesTest < ActiveSupport::TestCase
  test "all six scores are required without defaults" do
    %w[strength dexterity constitution intelligence wisdom charisma].each do |score|
      assert_nil Character.columns_hash.fetch(score).default

      assert_database_rejects(ActiveRecord::NotNullViolation) { characters(:one).update_column(score, nil) }
    end
  end

  test "characters store sheet facts and keep sparse defaults" do
    character = characters(:one)

    assert_nil character.experience_points

    assert_equal [ 0, 0, false, 0, 0, 0, 0, 0, {} ], character.attributes.values_at(
      "death_save_successes", "death_save_failures", "inspiration", "copper_pieces",
      "silver_pieces", "electrum_pieces", "gold_pieces", "platinum_pieces", "profile"
    )

    race = catalog_row(Race, "dwarf", walking_speed: 25, size: "medium")
    subrace = catalog_row(Subrace, "hill-dwarf", race: race)
    facts = {
      race_id: race.id, subrace_id: subrace.id, background_id: 3, background_name: "Acolyte",
      alignment: "lawful_evil", experience_points: 9_000, strength: 8, dexterity: 12,
      constitution: 14, intelligence: 10, wisdom: 18, charisma: 11,
      death_save_successes: 3, death_save_failures: 2, inspiration: true,
      copper_pieces: 1, silver_pieces: 2, electrum_pieces: 3, gold_pieces: 4, platinum_pieces: 5,
      profile: { "appearance" => "Blue cloak" }, notes: "Keep watch",
    }
    character.update!(facts)

    assert_equal facts.stringify_keys, character.reload.attributes.slice(*facts.keys.map(&:to_s))

    assert_database_rejects { character.update_column(:alignment, "unrecognized") }

    assert_database_rejects { character.update_column(:death_save_successes, 4) }

    assert_database_rejects { character.update_column(:death_save_failures, -1) }
  end

  test "character and form overrides and profiles enforce their JSON fields" do
    character = characters(:one)
    overrides = { armor_class: 18, speed: { walk: 35 } }
    character.profile = { appearance: "Green coat", flaws: "" }
    character.profile[:ideals] = "Keep promises"
    character.profile[:bonds] = "The village"
    character.update!(overrides: overrides)
    effect = character_effects(:two)
    form = {
      form_monster: {
        content_type: "monster", source_key: "5e851408-20be-46b1-b4e2-99f5a82ce8c6",
        external_key: "brown-bear",
      },
      current_form_hit_points: 21, maximum_form_hit_points: 34, overrides: overrides,
    }
    effect.update!(state: form)

    character.overrides = { initiative: 2 }

    assert_invalid_attribute character, :overrides

    character.overrides = { armor_class: "18" }

    assert_invalid_attribute character, :overrides

    character.profile = { appearance: nil }

    assert_invalid_attribute character, :profile

    effect.state = form.merge(overrides: { speed: { walk: "40" } })

    assert_invalid_attribute effect, :state

    %i[current_form_hit_points maximum_form_hit_points].each do |attribute|
      effect.state = form.merge(attribute => -1)

      assert_invalid_attribute effect, :state
    end

    assert_database_rejects { character.update_column(:profile, []) }
  end

  test "casting overrides are per class and deleting a class drops only its pools" do
    character_class = character_classes(:one)
    character = character_class.character
    class_pool = character_resources(:one)
    shared_pool = character.character_resources.create!(
      key: "spell_slot_1", name: "Spell slots", current: 1, reset_on: "long_rest"
    )
    catalog_class = catalog_row(CatalogClass, "sorcerer", hit_die: 6)
    subclass = catalog_row(Subclass, "draconic-bloodline", catalog_class: catalog_class)
    character_class.update!(
      catalog_class: catalog_class, subclass: subclass, spellcasting_ability_override: "cha",
      spell_save_dc_override: 15, spell_attack_bonus_override: 7
    )

    assert_equal [ catalog_class.id, subclass.id, "cha", 15, 7 ], character_class.reload.attributes.values_at(
      "class_id", "subclass_id", "spellcasting_ability_override", "spell_save_dc_override",
      "spell_attack_bonus_override"
    )

    assert_database_rejects { character_class.update_column(:spellcasting_ability_override, "luck") }

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      class_pool.update_column(:character_class_id, character_classes(:two).id)
    end

    character_class.delete

    assert_not CharacterResource.exists?(class_pool.id)

    assert CharacterResource.exists?(shared_pool.id)
  end

  test "training and features preserve manual rows and enforce catalog identity" do
    character = characters(:one)
    skill = catalog_row(Proficiency, "arcana", category: "skill", ability: "int")
    common = catalog_row(Language, "common", language_type: "Standard")
    druid = catalog_row(CatalogClass, "druid", hit_die: 8)
    wild_shape = catalog_row(Feature, "wild-shape", catalog_class: druid, level: 2)
    darkvision = catalog_row(Trait, "darkvision")
    proficiency = character.character_proficiencies.create!(
      proficiency: skill, name: "Arcana", category: "skill", ability: "int",
      rank: "proficient", rank_override: "expertise", bonus_override: 8
    )
    manual_proficiency = proficiency.dup
    manual_proficiency.update!(proficiency_id: nil, name: "Local history")
    language = character.character_languages.create!(language: common, name: "Common")
    character.character_languages.create!(name: "Hand signs")
    feature = character.character_features.create!(
      feature: wild_shape, name: "Wild Shape", state: {
        known_forms: [ {
          content_type: "monster", source_key: "5e851408-20be-46b1-b4e2-99f5a82ce8c6",
          external_key: "brown-bear", name: "Brown Bear",
        } ],
      }
    )
    trait = character.character_features.create!(trait: darkvision, name: "Darkvision")
    character.character_features.create!(name: "Manual feature")

    known_form = feature.reload.state.fetch("known_forms").sole

    assert_equal "Brown Bear", known_form.fetch("name")

    assert_equal [ "expertise", 8 ], proficiency.reload.attributes.values_at("rank_override", "bonus_override")

    assert_database_rejects { proficiency.update_column(:category, "language") }

    assert_database_rejects { proficiency.update_column(:ability, "luck") }

    assert_database_rejects { proficiency.update_column(:rank, "trained") }

    assert_database_rejects { proficiency.update_column(:rank_override, "trained") }

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterProficiency.insert!(proficiency.reload.attributes.except("id"))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterLanguage.insert!(language.attributes.except("id"))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterFeature.insert!(feature.attributes.except("id"))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterFeature.insert!(trait.attributes.except("id"))
    end

    assert_database_rejects { feature.update_column(:trait_id, darkvision.id) }

    feature.state = { known_forms: [ { content_type: "monster", external_key: "brown-bear" } ] }

    assert_invalid_attribute feature, :state

    feature.state = { known_forms: [ known_form.merge("content_type" => "spell") ] }

    assert_invalid_attribute feature, :state
  end

  test "spell access paths keep their casting details and class ownership" do
    character = characters(:one)
    character_class = character_classes(:one)
    spell = catalog_row(Spell, "cure-wounds", level: 1, school: "evocation")
    class_path = character.character_spells.create!(
      character_class: character_class, spell: spell, access_key: "cleric:cure-wounds",
      name: "Cure wounds", level: 1, roles: [ "known", "borrowed" ], prepared: true
    )
    item_path = character.character_spells.create!(
      spell: spell, access_key: "ring:cure-wounds", name: "Cure wounds", level: 1,
      spellcasting_ability: "wis", spell_save_dc: 13, spell_attack_bonus: 5,
      spellcasting_ability_override: "cha", spell_save_dc_override: 14, spell_attack_bonus_override: 6,
      cast_at_level: 2, notes: "Stored in the ring"
    )
    hand_written = character.character_spells.create!(access_key: "manual", name: "A new spell")

    assert_nil hand_written.reload.level

    assert_equal [ "known", "borrowed" ], class_path.reload.roles

    assert class_path.prepared?

    assert_nil class_path.cast_at_level

    assert_equal [ "wis", 13, 5, "cha", 14, 6, 2, "Stored in the ring" ], item_path.reload.attributes.values_at(
      "spellcasting_ability", "spell_save_dc", "spell_attack_bonus", "spellcasting_ability_override",
      "spell_save_dc_override", "spell_attack_bonus_override", "cast_at_level", "notes"
    )

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterSpell.insert!(item_path.attributes.except("id"))
    end

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      class_path.update_column(:character_class_id, character_classes(:two).id)
    end

    assert_database_rejects { class_path.update_column(:spellcasting_ability, "wis") }

    assert_database_rejects { item_path.update_column(:spellcasting_ability, "luck") }

    assert_database_rejects { item_path.update_column(:spellcasting_ability_override, "luck") }

    [ 0, 10 ].each do |level|
      assert_database_rejects { item_path.update_column(:cast_at_level, level) }
    end

    assert_database_rejects { item_path.update_column(:state, []) }

    item_path.reload.assign_attributes(level: 3, cast_at_level: 2, roles: [ "known", "known" ], state: { wrong: true })

    assert_invalid_attribute item_path, :cast_at_level

    assert_invalid_attribute item_path, :roles

    assert_invalid_attribute item_path, :state

    item_path.roles = [ "known", nil ]

    assert_invalid_attribute item_path, :roles

    character_class.delete

    assert_not CharacterSpell.exists?(class_path.id)

    assert CharacterSpell.exists?(item_path.id)
  end

  test "inventory round-trips item details and keeps containers local and acyclic" do
    character = characters(:one)
    backpack = character.character_items.create!(name: "Backpack")
    pouch = character.character_items.create!(name: "Pouch", container_item: backpack)
    equipment = catalog_row(Equipment, "magic-items/wand-of-magic-missiles", is_magic: true)
    wand = character.character_items.create!(
      name: "Wand", equipment: equipment, quantity: 2, equipped: true, equipped_slot: "hand",
      attuned: true, container_item: pouch, state: { current_charges: 0 }, position: 4, notes: "From the tower"
    )
    other_pack = characters(:two).character_items.create!(name: "Other pack")

    assert_equal [ 1, false, false, 0, {} ], backpack.reload.attributes.values_at(
      "quantity", "equipped", "attuned", "position", "state"
    )

    expected_wand = {
      "equipment_id" => equipment.id,
      "quantity" => 2,
      "equipped" => true,
      "equipped_slot" => "hand",
      "attuned" => true,
      "container_item_id" => pouch.id,
      "state" => { "current_charges" => 0 },
      "position" => 4,
      "notes" => "From the tower",
    }

    assert_equal expected_wand, wand.reload.attributes.slice(*expected_wand.keys)

    assert_database_rejects { wand.update_column(:quantity, 0) }

    assert_database_rejects { wand.update_column(:position, -1) }

    assert_database_rejects { wand.update_column(:state, []) }

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      wand.update_column(:container_item_id, other_pack.id)
    end

    error = assert_database_rejects(ActiveRecord::StatementInvalid) { backpack.delete }

    assert_instance_of PG::RestrictViolation, error.cause

    backpack = CharacterItem.find(backpack.id)
    backpack.container_item = wand.reload

    assert_invalid_attribute backpack, :container_item

    wand.state = { current_charges: -1 }

    assert_invalid_attribute wand, :state
  end

  test "grant origins validate their common fields and table-specific contributions" do
    character = characters(:one)
    manual = { grant_key: "custom", kind: "manual" }
    grant = {
      grant_key: "class:skill:one", kind: "class", level: 1,
      source: {
        content_type: "class", source_key: "5e851408-20be-46b1-b4e2-99f5a82ce8c6", external_key: "cleric",
      },
    }
    records = [
      [ character.character_proficiencies.create!(name: "Religion", category: "skill", rank: "proficient"),
        { rank: "proficient" }, { rank: "bogus" }, ],
      [ character.character_languages.create!(name: "Celestial"), nil ],
      [ character.character_features.create!(name: "Channel divinity"), nil ],
      [ character.character_spells.create!(access_key: "grant", name: "Bless"),
        { roles: [ "known" ] }, { roles: [ "known", "known" ] }, { roles: [ "known", nil ] }, ],
      [ character.character_resources.create!(name: "Slots", key: "spell_slot_1", current: 1, reset_on: "long_rest"),
        { rule_key: "spell_slots" }, { rule_key: 1 }, ],
      [ character.character_items.create!(name: "Holy symbol"), { quantity: 1 }, { quantity: 0 } ],
    ]

    records.each do |record, contribution, *invalid_contributions|
      assert_equal [], record.origins

      origin = contribution ? grant.merge(contribution: contribution) : grant
      record.update!(origins: [ manual, origin ])

      assert_equal [ manual.deep_stringify_keys, origin.deep_stringify_keys ], record.reload.origins

      assert_database_rejects { record.update_column(:origins, {}) }

      record.origins = [ grant.merge(contribution: { undocumented: 1 }) ]

      assert_invalid_attribute record, :origins

      invalid_contributions.each do |invalid_contribution|
        record.origins = [ grant.merge(contribution: invalid_contribution) ]

        assert_invalid_attribute record, :origins
      end
    end

    language = records[1].first
    [
      [ manual, manual ],
      [ grant.except(:source) ],
      [ grant.merge(level: 0) ],
      [ grant.merge(source: grant[:source].merge(name: nil)) ],
      [ manual.merge(undocumented: true) ],
    ].each do |origins|
      language.origins = origins

      assert_invalid_attribute language, :origins
    end
  end

  test "manual distances reject text, fractions, negative feet and orphan long ranges" do
    action = characters(:one).character_actions.build(name: "Throw", action_type: "attack")
    [ { range: "5 ft" }, { reach: 1.5 }, { range_normal: -1 }, { range_long: 60 } ].each do |state|
      action.state = state
      assert_not action.valid?, state.inspect
    end
  end

  test "manual actions and resource state validate their JSON payloads" do
    character = characters(:one)
    action = character.character_actions.create!(
      name: "Throw stones", action_type: "free_action", origin: { table: { entry: "house rule" } },
      state: {
        attack_bonus: -1, damage: "1d4", damage_type: "bludgeoning", reach: 5, range_normal: 20, range_long: 60,
        save_dc: 12, display_text: "Throws three stones",
      }
    )
    resource = character_resources(:one)
    resource.update!(state: { hit_die: 10 })

    assert_equal({ "hit_die" => 10 }, resource.reload.state)

    resource.update!(state: { slot_level: 9 })

    assert_equal({ "slot_level" => 9 }, resource.reload.state)

    assert_equal "free_action", action.reload.action_type

    assert_equal({ "table" => { "entry" => "house rule" } }, action.origin)

    assert_equal(-1, action.state.fetch("attack_bonus"))

    assert_database_rejects { action.update_column(:origin, []) }

    assert_database_rejects { action.update_column(:state, []) }

    assert_database_rejects { resource.update_column(:state, []) }

    action.origin = { table: [ nil ] }

    assert_invalid_attribute action, :origin

    action.state = { attack_bonus: "1" }

    assert_invalid_attribute action, :state

    resource.state = { hit_die: "10" }

    assert_invalid_attribute resource, :state

    resource.state = { slot_level: 10 }

    assert_invalid_attribute resource, :state
  end

  test "effects protect source ownership, expiry and concentration and retain context" do
    source = characters(:one)
    target = characters(:two)
    spell = source.character_spells.create!(access_key: "bless", name: "Bless")
    other_spell = target.character_spells.create!(access_key: "bless", name: "Bless")
    effect = target.character_effects.create!(
      effect_key: "bless", name: "Blessed", source_kind: "character_spell",
      source_character: source, source_character_spell: spell, source_name: "Bless",
      source_actor_key: "character:#{source.id}", source_instance_key: "bless-activation",
      expiry_triggers: [ "concentration_end" ], remaining_rounds: 3, rounds_tick_on: "end_of_source_turn",
      notes: "From the cleric"
    )

    expected_effect = {
      "source_kind" => "character_spell",
      "source_character_spell_id" => spell.id,
      "source_instance_key" => "bless-activation",
      "expiry_triggers" => [ "concentration_end" ],
      "remaining_rounds" => 3,
      "rounds_tick_on" => "end_of_source_turn",
      "notes" => "From the cleric",
    }

    assert_equal expected_effect, effect.reload.attributes.slice(*expected_effect.keys)

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      effect.update_column(:source_character_spell_id, other_spell.id)
    end

    assert_database_rejects { effect.update_column(:source_kind, "external") }

    assert_database_rejects { effect.update_column(:source_monster_id, 1) }

    assert_database_rejects { effect.update_column(:expiry_triggers, [ "next_year" ]) }

    assert_database_rejects { effect.update_column(:source_instance_key, nil) }

    assert_database_rejects { effect.update_column(:rounds_tick_on, nil) }

    assert_database_rejects { effect.update_column(:remaining_rounds, 0) }

    assert_database_rejects { effect.update_column(:source_actor_key, nil) }

    anchor = character_effects(:one)
    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterEffect.insert!(anchor.attributes.except("id").merge("effect_key" => "second-anchor"))
    end

    assert_database_rejects { anchor.update_column(:condition_id, 1) }

    assert_database_rejects { anchor.update_column(:source_instance_key, nil) }

    assert_database_rejects { anchor.update_column(:expiry_triggers, [ "concentration_end" ]) }

    assert_database_rejects { anchor.update_column(:source_kind, "external") }

    assert_database_rejects do
      anchor.update_columns(source_kind: "character_spell", source_character_id: target.id)
    end

    effect.reload.expiry_triggers = [ "short_rest", "short_rest" ]

    assert_invalid_attribute effect, :expiry_triggers

    ordinary = character_effects(:two)
    ordinary.update!(state: { level: 1 })
    [ 0, 7 ].each do |level|
      ordinary.state = { level: level }

      assert_invalid_attribute ordinary, :state
    end

    ordinary.state = { form_monster: { content_type: "monster",
      source_key: "5e851408-20be-46b1-b4e2-99f5a82ce8c6", external_key: "brown-bear", } }

    assert_invalid_attribute ordinary, :state

    spell.delete

    assert_equal [ source.id, nil, "Bless", "bless-activation" ], effect.reload.attributes.values_at(
      "source_character_id", "source_character_spell_id", "source_name", "source_instance_key"
    )

    feature = source.character_features.create!(name: "Preserve life")
    effect.update!(source_kind: "character_feature", source_character_feature: feature)
    source.delete

    expected_context = {
      "source_character_id" => nil,
      "source_character_feature_id" => nil,
      "source_actor_key" => "character:#{source.id}",
      "source_name" => "Bless",
      "source_instance_key" => "bless-activation",
      "rounds_tick_on" => "end_of_source_turn",
    }

    assert_equal expected_context, effect.reload.attributes.slice(*expected_context.keys)
  end

  test "deleting an effect's feature or item preserves the source actor and activation" do
    source = characters(:one)
    target = characters(:two)
    details = {
      "character_feature" => source.character_features.create!(name: "Preserve life"),
      "character_item" => source.character_items.create!(name: "Wand"),
    }

    details.each do |source_kind, detail|
      link = "source_#{source_kind}"
      actor_key = "character:#{source.id}"
      effect = target.character_effects.create!(
        effect_key: "#{source_kind}-effect", name: "Blessed", source_kind: source_kind,
        source_character: source, link => detail, source_name: detail.name,
        source_actor_key: actor_key, source_instance_key: "#{source_kind}-activation"
      )

      detail.delete

      expected_source = {
        "source_character_id" => source.id,
        "#{link}_id" => nil,
        "source_name" => detail.name,
        "source_actor_key" => actor_key,
        "source_instance_key" => "#{source_kind}-activation",
      }

      assert_equal expected_source, effect.reload.attributes.slice(*expected_source.keys)
    end
  end

  test "legacy effects retain their rows and newest concentration when upgraded" do
    require Rails.root.join("db/migrate/20261216090700_expand_character_effects")
    migration = ExpandCharacterEffects.new
    connection = CharacterEffect.connection
    caster = characters(:one)
    old_anchor = character_effects(:one)
    migration.suppress_messages { migration.migrate(:down) }

    connection.execute(<<~SQL)
      INSERT INTO character_effects (character_id, effect_key, name, is_concentration, created_at, updated_at)
      VALUES (#{caster.id}, 'new-hex', 'New hex', true, timestamp '2099-01-01', timestamp '2099-01-01')
    SQL

    migration.suppress_messages { migration.migrate(:up) }
    rows = connection.select_all(<<~SQL).to_a.index_by { |row| row.fetch("effect_key") }
      SELECT effect_key, name, source_kind, source_instance_key, is_concentration
      FROM character_effects WHERE character_id = #{caster.id}
    SQL

    assert_equal [ old_anchor.effect_key, "new-hex" ].sort, rows.keys.sort

    assert_equal "Hex", rows.fetch(old_anchor.effect_key).fetch("name")

    assert_equal false, rows.fetch(old_anchor.effect_key).fetch("is_concentration")

    assert_equal "manual", rows.fetch("new-hex").fetch("source_kind")

    assert rows.fetch("new-hex").fetch("is_concentration")

    assert rows.fetch("new-hex").fetch("source_instance_key").present?
  end

  test "deleting a character removes owned sheet rows including nested inventory" do
    character = characters(:one)
    proficiency = character.character_proficiencies.create!(name: "Religion", category: "skill", rank: "half")
    language = character.character_languages.create!(name: "Celestial")
    spell = character.character_spells.create!(access_key: "bless", name: "Bless")
    backpack = character.character_items.create!(name: "Backpack")
    pouch = character.character_items.create!(name: "Pouch", container_item: backpack)
    action = character.character_actions.create!(name: "Call for help", action_type: "action")
    unrelated_item = characters(:two).character_items.create!(name: "Rope")

    character.delete

    [ proficiency, language, spell, backpack, pouch, action ].each do |row|
      assert_not row.class.exists?(row.id)
    end

    assert CharacterItem.exists?(unrelated_item.id)
  end

  test "destroying a character through Rails removes its nested inventory" do
    character = characters(:one)
    items = character.character_items.load
    backpack = items.create!(name: "Backpack")
    items.create!(name: "Pouch", container_item: backpack)

    character.destroy!

    assert_empty CharacterItem.where(character_id: character.id)
  end

  private

  def catalog_row(model, key, **attributes)
    @catalog_source ||= ContentSource.create!(name: "System Reference Document", source_type: "official")
    model.create!(content_source: @catalog_source, external_key: key, name: key, **attributes)
  end

  def assert_invalid_attribute(record, attribute)
    assert_not record.valid?

    assert record.errors[attribute].any?, "Expected #{attribute} errors, got #{record.errors.full_messages.inspect}"
  end

  def assert_database_rejects(error = ActiveRecord::CheckViolation, &operation)
    assert_raises(error) { ApplicationRecord.transaction(requires_new: true, &operation) }
  end
end
