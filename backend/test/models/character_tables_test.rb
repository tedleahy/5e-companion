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

  private

  def assert_invalid_attribute(record, attribute)
    assert_not record.valid?

    assert record.errors[attribute].any?, "Expected #{attribute} errors, got #{record.errors.full_messages.inspect}"
  end

  def assert_database_rejects(error = ActiveRecord::StatementInvalid, &operation)
    assert_raises(error) { ApplicationRecord.transaction(requires_new: true, &operation) }
  end
end
