class AddCharacterGrantOrigins < ActiveRecord::Migration[8.1]
  def change
    %i[character_proficiencies character_languages character_features
       character_spells character_resources character_items].each do |table|
      add_column table, :origins, :jsonb, default: [], null: false
      add_check_constraint table, "jsonb_typeof(origins) = 'array'", name: "#{table}_origins_array_check"
    end
  end
end
