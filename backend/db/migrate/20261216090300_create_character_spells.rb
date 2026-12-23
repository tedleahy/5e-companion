class CreateCharacterSpells < ActiveRecord::Migration[8.1]
  def change
    create_table :character_spells do |t|
      t.references :character, null: false, foreign_key: { on_delete: :cascade }
      t.references :character_class
      t.references :spell
      t.text :access_key, :name, null: false
      t.integer :level
      t.text :roles, array: true, default: [], null: false
      t.boolean :prepared, default: false, null: false
      t.text :spellcasting_ability, :spellcasting_ability_override
      t.integer :spell_save_dc, :spell_attack_bonus, :spell_save_dc_override, :spell_attack_bonus_override
      t.integer :cast_at_level
      t.jsonb :state, default: {}, null: false
      t.text :notes
      t.timestamps

      t.index [ :character_id, :access_key ], unique: true
      t.index [ :character_id, :id ], unique: true
      t.check_constraint 'num_nonnulls(character_class_id, spellcasting_ability) <= 1',
        name: :character_spells_casting_path_check
      t.check_constraint "spellcasting_ability IN ('str', 'dex', 'con', 'int', 'wis', 'cha')
        AND spellcasting_ability_override IN ('str', 'dex', 'con', 'int', 'wis', 'cha')",
        name: :character_spells_casting_ability_check
      t.check_constraint 'cast_at_level BETWEEN 1 AND 9', name: :character_spells_cast_at_level_check
      t.check_constraint "jsonb_typeof(state) = 'object'", name: :character_spells_state_object_check
    end

    add_foreign_key :character_spells, :character_classes,
      column: [ :character_id, :character_class_id ], primary_key: [ :character_id, :id ], on_delete: :cascade
  end
end
