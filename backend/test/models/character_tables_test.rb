require 'test_helper'

class CharacterTablesTest < ActiveSupport::TestCase
  test 'characters store sheet facts and keep sparse defaults' do
    character = characters(:one)
    assert_nil character.strength

    assert_nil character.experience_points

    assert_equal [0, 0, false, 0, 0, 0, 0, 0, {}], character.attributes.values_at(
      'death_save_successes', 'death_save_failures', 'inspiration', 'copper_pieces',
      'silver_pieces', 'electrum_pieces', 'gold_pieces', 'platinum_pieces', 'profile'
    )

    facts = {
      race_id: 1, subrace_id: 2, background_id: 3, background_name: 'Acolyte',
      alignment: 'neutral_good', experience_points: 9_000, strength: 8, dexterity: 12,
      constitution: 14, intelligence: 10, wisdom: 18, charisma: 11,
      death_save_successes: 3, death_save_failures: 2, inspiration: true,
      copper_pieces: 1, silver_pieces: 2, electrum_pieces: 3, gold_pieces: 4, platinum_pieces: 5,
      profile: { 'appearance' => 'Blue cloak' }, notes: 'Keep watch',
    }
    character.update!(facts)

    assert_equal facts.stringify_keys, character.reload.attributes.slice(*facts.keys.map(&:to_s))

    assert_database_rejects { character.update_column(:alignment, 'unrecognized') }

    assert_database_rejects { character.update_column(:death_save_successes, 4) }

    assert_database_rejects { character.update_column(:death_save_failures, -1) }
  end

  test 'character and form overrides and profiles enforce their JSON fields' do
    character = characters(:one)
    overrides = { armor_class: 18, speed: { walk: 35 } }
    character.update!(overrides: overrides, profile: { appearance: 'Green coat', flaws: '' })
    effect = character_effects(:two)
    form = {
      form_monster: {
        content_type: 'monster', source_key: '5e851408-20be-46b1-b4e2-99f5a82ce8c6',
        external_key: 'brown-bear',
      },
      current_form_hit_points: 21, maximum_form_hit_points: 34, overrides: overrides,
    }
    effect.update!(state: form)

    character.overrides = { initiative: 2 }

    assert_invalid_attribute character, :overrides

    character.profile = { appearance: nil }

    assert_invalid_attribute character, :profile

    effect.state = form.merge(overrides: { speed: { walk: '40' } })

    assert_invalid_attribute effect, :state

    assert_database_rejects { character.update_column(:profile, []) }
  end

  test 'casting overrides are per class and deleting a class drops only its pools' do
    character_class = character_classes(:one)
    character = character_class.character
    class_pool = character_resources(:one)
    shared_pool = character.character_resources.create!(
      key: 'spell_slot_1', name: 'Spell slots', current: 1, reset_on: 'long_rest'
    )
    character_class.update!(
      class_id: 1, subclass_id: 2, spellcasting_ability_override: 'cha',
      spell_save_dc_override: 15, spell_attack_bonus_override: 7
    )

    assert_equal [1, 2, 'cha', 15, 7], character_class.reload.attributes.values_at(
      'class_id', 'subclass_id', 'spellcasting_ability_override', 'spell_save_dc_override',
      'spell_attack_bonus_override'
    )

    assert_database_rejects { character_class.update_column(:spellcasting_ability_override, 'luck') }

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      class_pool.update_column(:character_class_id, character_classes(:two).id)
    end

    character_class.delete

    assert_not CharacterResource.exists?(class_pool.id)

    assert CharacterResource.exists?(shared_pool.id)
  end

  test 'training and features preserve manual rows and enforce catalog identity' do
    character = characters(:one)
    proficiency = character.character_proficiencies.create!(
      proficiency_id: 1, name: 'Arcana', category: 'skill', ability: 'int',
      rank: 'proficient', rank_override: 'expertise', bonus_override: 8
    )
    manual_proficiency = proficiency.dup
    manual_proficiency.update!(proficiency_id: nil, name: 'Local history')
    language = character.character_languages.create!(language_id: 1, name: 'Common')
    character.character_languages.create!(name: 'Hand signs')
    feature = character.character_features.create!(
      feature_id: 1, name: 'Wild Shape', state: {
        known_forms: [{
          content_type: 'monster', source_key: '5e851408-20be-46b1-b4e2-99f5a82ce8c6',
          external_key: 'brown-bear', name: 'Brown Bear',
        }],
      }
    )
    trait = character.character_features.create!(trait_id: 1, name: 'Darkvision')
    character.character_features.create!(name: 'Manual feature')

    assert_equal 'Brown Bear', feature.reload.state.fetch('known_forms').sole.fetch('name')

    assert_equal ['expertise', 8], proficiency.reload.attributes.values_at('rank_override', 'bonus_override')

    assert_database_rejects { proficiency.update_column(:category, 'language') }

    assert_database_rejects { proficiency.update_column(:ability, 'luck') }

    assert_database_rejects { proficiency.update_column(:rank, 'trained') }

    assert_database_rejects { proficiency.update_column(:rank_override, 'trained') }

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterProficiency.insert!(proficiency.reload.attributes.except('id'))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterLanguage.insert!(language.attributes.except('id'))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterFeature.insert!(feature.attributes.except('id'))
    end

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterFeature.insert!(trait.attributes.except('id'))
    end

    assert_database_rejects { feature.update_column(:trait_id, 2) }

    feature.state = { known_forms: [{ content_type: 'monster', external_key: 'brown-bear' }] }

    assert_invalid_attribute feature, :state
  end

  test 'spell access paths keep their casting details and class ownership' do
    character = characters(:one)
    character_class = character_classes(:one)
    class_path = character.character_spells.create!(
      character_class: character_class, spell_id: 1, access_key: 'cleric:cure-wounds',
      name: 'Cure wounds', level: 1, roles: ['known', 'borrowed'], prepared: true
    )
    item_path = character.character_spells.create!(
      spell_id: 1, access_key: 'ring:cure-wounds', name: 'Cure wounds', level: 1,
      spellcasting_ability: 'wis', spell_save_dc: 13, spell_attack_bonus: 5,
      spellcasting_ability_override: 'cha', spell_save_dc_override: 14, spell_attack_bonus_override: 6,
      cast_at_level: 2, notes: 'Stored in the ring'
    )
    hand_written = character.character_spells.create!(access_key: 'manual', name: 'A new spell')

    assert_nil hand_written.reload.level

    assert_equal ['known', 'borrowed'], class_path.reload.roles

    assert class_path.prepared?

    assert_nil class_path.cast_at_level

    assert_equal ['wis', 13, 5, 'cha', 14, 6, 2, 'Stored in the ring'], item_path.reload.attributes.values_at(
      'spellcasting_ability', 'spell_save_dc', 'spell_attack_bonus', 'spellcasting_ability_override',
      'spell_save_dc_override', 'spell_attack_bonus_override', 'cast_at_level', 'notes'
    )

    assert_database_rejects(ActiveRecord::RecordNotUnique) do
      CharacterSpell.insert!(item_path.attributes.except('id'))
    end

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      class_path.update_column(:character_class_id, character_classes(:two).id)
    end

    assert_database_rejects { class_path.update_column(:spellcasting_ability, 'wis') }

    assert_database_rejects { item_path.update_column(:spellcasting_ability_override, 'luck') }

    assert_database_rejects { item_path.update_column(:cast_at_level, 10) }

    assert_database_rejects { item_path.update_column(:state, []) }

    item_path.reload.assign_attributes(level: 3, cast_at_level: 2, roles: ['known', 'known'], state: { wrong: true })

    assert_invalid_attribute item_path, :cast_at_level

    assert_invalid_attribute item_path, :roles

    assert_invalid_attribute item_path, :state

    item_path.roles = ['known', nil]

    assert_invalid_attribute item_path, :roles

    character_class.delete

    assert_not CharacterSpell.exists?(class_path.id)

    assert CharacterSpell.exists?(item_path.id)
  end

  test 'inventory round-trips item details and keeps containers local and acyclic' do
    character = characters(:one)
    backpack = character.character_items.create!(name: 'Backpack')
    pouch = character.character_items.create!(name: 'Pouch', container_item: backpack)
    wand = character.character_items.create!(
      name: 'Wand', equipment_id: 1, quantity: 2, equipped: true, equipped_slot: 'hand',
      attuned: true, container_item: pouch, state: { current_charges: 0 }, position: 4, notes: 'From the tower'
    )
    other_pack = characters(:two).character_items.create!(name: 'Other pack')

    assert_equal [1, false, false, 0, {}], backpack.reload.attributes.values_at(
      'quantity', 'equipped', 'attuned', 'position', 'state'
    )

    assert_equal [1, 2, true, 'hand', true, pouch.id, { 'current_charges' => 0 }, 4, 'From the tower'],
      wand.reload.attributes.values_at('equipment_id', 'quantity', 'equipped', 'equipped_slot',
        'attuned', 'container_item_id', 'state', 'position', 'notes')

    assert_database_rejects { wand.update_column(:quantity, 0) }

    assert_database_rejects { wand.update_column(:position, -1) }

    assert_database_rejects { wand.update_column(:state, []) }

    assert_database_rejects(ActiveRecord::InvalidForeignKey) do
      wand.update_column(:container_item_id, other_pack.id)
    end

    error = assert_database_rejects { backpack.delete }

    assert_instance_of PG::RestrictViolation, error.cause

    backpack = CharacterItem.find(backpack.id)
    backpack.container_item = wand.reload

    assert_invalid_attribute backpack, :container_item

    wand.state = { current_charges: -1 }

    assert_invalid_attribute wand, :state
  end

  test 'grant origins validate their common fields and table-specific contributions' do
    character = characters(:one)
    manual = { grant_key: 'custom', kind: 'manual' }
    grant = {
      grant_key: 'class:skill:one', kind: 'class', level: 1,
      source: {
        content_type: 'class', source_key: '5e851408-20be-46b1-b4e2-99f5a82ce8c6', external_key: 'cleric',
      },
    }
    records = [
      [character.character_proficiencies.create!(name: 'Religion', category: 'skill', rank: 'proficient'),
        { rank: 'proficient' }],
      [character.character_languages.create!(name: 'Celestial'), nil],
      [character.character_features.create!(name: 'Channel divinity'), nil],
      [character.character_spells.create!(access_key: 'grant', name: 'Bless'), { roles: ['known'] }],
      [character.character_resources.create!(name: 'Slots', key: 'spell_slot_1', current: 1, reset_on: 'long_rest'),
        { rule_key: 'spell_slots' }],
      [character.character_items.create!(name: 'Holy symbol'), { quantity: 1 }],
    ]

    records.each do |record, contribution|
      assert_equal [], record.origins

      origin = contribution ? grant.merge(contribution: contribution) : grant
      record.update!(origins: [manual, origin])

      assert_equal [manual.deep_stringify_keys, origin.deep_stringify_keys], record.reload.origins

      assert_database_rejects { record.update_column(:origins, {}) }

      record.origins = [grant.merge(contribution: { undocumented: 1 })]

      assert_invalid_attribute record, :origins
    end

    language = records[1].first
    [
      [manual, manual],
      [grant.except(:source)],
      [grant.merge(level: 0)],
      [grant.merge(source: grant[:source].merge(name: nil))],
      [manual.merge(undocumented: true)],
    ].each do |origins|
      language.origins = origins

      assert_invalid_attribute language, :origins
    end
  end

  test 'manual actions and resource state validate their JSON payloads' do
    character = characters(:one)
    action = character.character_actions.create!(
      name: 'Throw stones', action_type: 'free_action', origin: { table: { entry: 'house rule' } },
      state: {
        attack_bonus: -1, damage: '1d4', damage_type: 'bludgeoning', range: '20 ft',
        save_dc: 12, display_text: 'Throws three stones',
      }
    )
    resource = character_resources(:one)
    resource.update!(state: { hit_die: 10 })

    assert_equal({ 'hit_die' => 10 }, resource.reload.state)

    resource.update!(state: { slot_level: 9 })

    assert_equal({ 'slot_level' => 9 }, resource.reload.state)

    assert_equal 'free_action', action.reload.action_type

    assert_equal({ 'table' => { 'entry' => 'house rule' } }, action.origin)

    assert_equal(-1, action.state.fetch('attack_bonus'))

    assert_database_rejects { action.update_column(:origin, []) }

    assert_database_rejects { action.update_column(:state, []) }

    assert_database_rejects { resource.update_column(:state, []) }

    action.origin = { table: [nil] }

    assert_invalid_attribute action, :origin

    action.state = { attack_bonus: '1' }

    assert_invalid_attribute action, :state

    resource.state = { slot_level: 10 }

    assert_invalid_attribute resource, :state
  end

  private

  def assert_invalid_attribute(record, attribute)
    assert_not record.valid?

    assert record.errors[attribute].any?, "Expected #{attribute} errors, got #{record.errors.full_messages.inspect}"
  end

  def assert_database_rejects(error = ActiveRecord::StatementInvalid, &operation)
    assert_raises(error) { ApplicationRecord.transaction(requires_new: true, &operation) }
  end
end
