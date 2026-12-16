class AddCharacterSheetFields < ActiveRecord::Migration[8.1]
  def change
    change_table :characters, bulk: true do |t|
      t.references :race
      t.references :subrace
      t.references :background
      t.text :background_name
      t.integer :experience_points
      t.text :alignment
      t.integer :strength, :dexterity, :constitution, :intelligence, :wisdom, :charisma
      t.integer :death_save_successes, :death_save_failures, default: 0, null: false
      t.boolean :inspiration, default: false, null: false
      t.integer :copper_pieces, :silver_pieces, :electrum_pieces, :gold_pieces, :platinum_pieces,
        default: 0, null: false
      t.jsonb :profile, default: {}, null: false
      t.text :notes
    end

    add_check_constraint :characters, <<~SQL.squish, name: :characters_alignment_check
      alignment IN ('lawful_good', 'neutral_good', 'chaotic_good', 'lawful_neutral',
        'neutral', 'chaotic_neutral', 'lawful_evil', 'neutral_evil', 'chaotic_evil')
    SQL
    add_check_constraint :characters,
      'death_save_successes BETWEEN 0 AND 3 AND death_save_failures BETWEEN 0 AND 3',
      name: :characters_death_saves_check
    add_check_constraint :characters, "jsonb_typeof(profile) = 'object'", name: :characters_profile_object_check
  end
end
