class LinkCharacterCatalogRecords < ActiveRecord::Migration[8.1]
  def change
    add_foreign_key :characters, :races, on_delete: :nullify
    add_foreign_key :characters, :subraces, on_delete: :nullify
    add_foreign_key :character_classes, :classes, on_delete: :nullify
    add_foreign_key :character_classes, :subclasses, on_delete: :nullify
    add_foreign_key :character_features, :features, on_delete: :nullify
    add_foreign_key :character_features, :traits, on_delete: :nullify
    add_foreign_key :character_spells, :spells, on_delete: :nullify
    add_foreign_key :character_items, :equipment, column: :equipment_id, on_delete: :nullify
    add_foreign_key :character_proficiencies, :proficiencies, on_delete: :nullify
    add_foreign_key :character_languages, :languages, on_delete: :nullify
  end
end
