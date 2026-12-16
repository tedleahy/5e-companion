class AddCharacterClassCastingFields < ActiveRecord::Migration[8.1]
  def change
    change_table :character_classes, bulk: true do |t|
      t.references :class
      t.references :subclass
      t.text :spellcasting_ability_override
      t.integer :spell_save_dc_override, :spell_attack_bonus_override
    end

    add_check_constraint :character_classes, "spellcasting_ability_override IN ('str', 'dex', 'con', 'int', 'wis', 'cha')",
      name: :character_classes_casting_ability_check

    add_index :character_classes, [ :character_id, :id ], unique: true
    remove_foreign_key :character_resources, :character_classes, on_delete: :cascade
    add_foreign_key :character_resources, :character_classes,
      column: [ :character_id, :character_class_id ], primary_key: [ :character_id, :id ], on_delete: :cascade
  end
end
