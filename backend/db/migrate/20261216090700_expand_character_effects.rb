class ExpandCharacterEffects < ActiveRecord::Migration[8.1]
  def change
    change_table :character_effects, bulk: true do |t|
      t.references :condition, :source_character, :source_character_feature, :source_character_spell,
        :source_character_item, :source_monster
      t.text :source_kind, :source_actor_key, :source_name, :source_instance_key, :rounds_tick_on, :notes
      t.text :expiry_triggers, array: true, default: [], null: false
      t.integer :remaining_rounds

      t.index :source_actor_key, where: 'source_actor_key IS NOT NULL'
      t.index :source_instance_key, where: 'source_instance_key IS NOT NULL'
    end

    reversible do |direction|
      direction.up { backfill_sources }
    end
    change_column_null :character_effects, :source_kind, false
    add_index :character_effects, :character_id, unique: true, where: 'is_concentration',
      name: :character_effects_one_concentration

    add_foreign_key :character_effects, :characters, column: :source_character_id, on_delete: :nullify
    add_source_detail_keys
    clear_source_details_on_character_delete
    add_source_checks
    add_duration_checks
  end

  private

  def backfill_sources
    execute "UPDATE character_effects SET source_kind = 'manual'"

    # Old rows had no source identity and allowed several simultaneous flags.
    execute <<~SQL
      WITH ranked_anchors AS (
        SELECT id, row_number() OVER (PARTITION BY character_id ORDER BY created_at DESC, id DESC) AS position
        FROM character_effects WHERE is_concentration
      )
      UPDATE character_effects AS effect
      SET is_concentration = ranked.position = 1,
          source_instance_key = CASE WHEN ranked.position = 1 THEN 'legacy-concentration:' || effect.id END
      FROM ranked_anchors AS ranked
      WHERE effect.id = ranked.id
    SQL
  end

  def add_source_detail_keys
    %w[feature spell item].each do |detail|
      reversible do |direction|
        direction.up do
          execute <<~SQL
            ALTER TABLE character_effects ADD CONSTRAINT character_effects_source_#{detail}_fk
            FOREIGN KEY (source_character_id, source_character_#{detail}_id)
            REFERENCES character_#{detail}s (character_id, id)
            ON DELETE SET NULL (source_character_#{detail}_id)
          SQL
        end
        direction.down do
          execute "ALTER TABLE character_effects DROP CONSTRAINT character_effects_source_#{detail}_fk"
        end
      end
    end
  end

  def clear_source_details_on_character_delete
    reversible do |direction|
      direction.up do
        # The actor FK can clear its ID before the cascaded detail deletes run.
        # Clear the detail links first so the source shape check stays valid.
        execute <<~SQL
          CREATE FUNCTION clear_character_effect_source_details() RETURNS trigger
          LANGUAGE plpgsql AS $$
          BEGIN
            UPDATE character_effects
            SET source_character_feature_id = NULL, source_character_spell_id = NULL, source_character_item_id = NULL
            WHERE source_character_id = OLD.id
              AND num_nonnulls(source_character_feature_id, source_character_spell_id, source_character_item_id) > 0;
            RETURN OLD;
          END;
          $$;

          CREATE TRIGGER clear_character_effect_source_details
          BEFORE DELETE ON characters
          FOR EACH ROW EXECUTE FUNCTION clear_character_effect_source_details();
        SQL
      end
      direction.down do
        execute 'DROP TRIGGER clear_character_effect_source_details ON characters'
        execute 'DROP FUNCTION clear_character_effect_source_details()'
      end
    end
  end

  def add_source_checks
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_source_kind_check
      source_kind IN ('character_feature', 'character_spell', 'character_item', 'character', 'external', 'manual')
    SQL
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_source_link_count_check
      num_nonnulls(source_character_feature_id, source_character_spell_id, source_character_item_id, source_monster_id) <= 1
      AND num_nonnulls(source_character_id, source_monster_id) <= 1
    SQL
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_source_link_kind_check
      (source_character_feature_id IS NULL OR (source_kind = 'character_feature' AND source_character_id IS NOT NULL))
      AND (source_character_spell_id IS NULL OR (source_kind = 'character_spell' AND source_character_id IS NOT NULL))
      AND (source_character_item_id IS NULL OR (source_kind = 'character_item' AND source_character_id IS NOT NULL))
      AND (source_character_id IS NULL OR source_kind IN ('character_feature', 'character_spell', 'character_item', 'character'))
      AND (source_monster_id IS NULL OR source_kind = 'external')
    SQL
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_concentration_check
      NOT is_concentration OR (
        condition_id IS NULL AND source_instance_key IS NOT NULL
        AND source_kind IN ('character_spell', 'character_item', 'manual')
        AND (source_character_id IS NULL OR source_character_id = character_id)
        AND NOT ('concentration_end' = ANY (expiry_triggers))
      )
    SQL
  end

  def add_duration_checks
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_expiry_triggers_check
      expiry_triggers <@ ARRAY['short_rest', 'long_rest', 'concentration_end', 'source_end', 'hit_points_regained']::text[]
      AND (NOT (expiry_triggers && ARRAY['concentration_end', 'source_end']::text[]) OR source_instance_key IS NOT NULL)
    SQL
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_rounds_check
      (remaining_rounds IS NULL AND rounds_tick_on IS NULL)
      OR (remaining_rounds IS NOT NULL AND remaining_rounds > 0
        AND rounds_tick_on IS NOT NULL
        AND rounds_tick_on IN ('start_of_source_turn', 'end_of_source_turn', 'start_of_target_turn', 'end_of_target_turn'))
    SQL
    add_check_constraint :character_effects, <<~SQL.squish, name: :character_effects_rounds_actor_check
      rounds_tick_on NOT IN ('start_of_source_turn', 'end_of_source_turn') OR source_actor_key IS NOT NULL
    SQL
  end
end
