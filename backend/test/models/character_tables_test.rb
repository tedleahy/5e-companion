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

  private

  def assert_database_rejects(error = ActiveRecord::StatementInvalid, &operation)
    assert_raises(error) { ApplicationRecord.transaction(requires_new: true, &operation) }
  end
end
