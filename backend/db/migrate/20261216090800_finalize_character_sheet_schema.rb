class FinalizeCharacterSheetSchema < ActiveRecord::Migration[8.1]
  def change
    # Each table already has a composite index beginning with character_id.
    %i[character_proficiencies character_languages character_spells character_items].each do |table|
      remove_index table, :character_id
    end

    # Explicit bounds keep PostgreSQL's dump identical after migration and after a schema reload.
    remove_check_constraint :characters,
      'death_save_successes BETWEEN 0 AND 3 AND death_save_failures BETWEEN 0 AND 3',
      name: :characters_death_saves_check
    add_check_constraint :characters,
      'death_save_successes >= 0 AND death_save_successes <= 3 AND death_save_failures >= 0 AND death_save_failures <= 3',
      name: :characters_death_saves_check
  end
end
