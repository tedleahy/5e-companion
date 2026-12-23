class AddCharacterTrainingAndFeatureLinks < ActiveRecord::Migration[8.1]
  def change
    create_table :character_proficiencies do |t|
      t.references :character, null: false, foreign_key: { on_delete: :cascade }
      t.references :proficiency
      t.text :name, :category, :rank, null: false
      t.text :ability, :rank_override
      t.integer :bonus_override
      t.timestamps

      t.index [ :character_id, :proficiency_id ], unique: true
      t.check_constraint "category IN ('skill', 'saving_throw', 'weapon', 'armor', 'tool', 'other')",
        name: :character_proficiencies_category_check
      t.check_constraint "ability IN ('str', 'dex', 'con', 'int', 'wis', 'cha')",
        name: :character_proficiencies_ability_check
      t.check_constraint "rank IN ('half', 'proficient', 'expertise') AND rank_override IN ('half', 'proficient', 'expertise')",
        name: :character_proficiencies_rank_check
    end

    create_table :character_languages do |t|
      t.references :character, null: false, foreign_key: { on_delete: :cascade }
      t.references :language
      t.text :name, null: false
      t.timestamps

      t.index [ :character_id, :language_id ], unique: true
    end

    change_table :character_features, bulk: true do |t|
      t.references :feature
      t.references :trait
      t.index [ :character_id, :feature_id ], unique: true, where: 'feature_id IS NOT NULL'
      t.index [ :character_id, :trait_id ], unique: true, where: 'trait_id IS NOT NULL'
      t.index [ :character_id, :id ], unique: true
    end

    add_check_constraint :character_features, 'num_nonnulls(feature_id, trait_id) <= 1',
      name: :character_features_catalog_link_check
  end
end
