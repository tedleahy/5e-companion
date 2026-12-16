# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_16_090600) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "character_actions", force: :cascade do |t|
    t.text "action_type", null: false
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.text "name", null: false
    t.jsonb "origin", default: {}, null: false
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.index ["character_id"], name: "index_character_actions_on_character_id"
    t.check_constraint "jsonb_typeof(origin) = 'object'::text", name: "character_actions_origin_object_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_actions_state_object_check"
  end

  create_table "character_classes", force: :cascade do |t|
    t.bigint "character_id", null: false
    t.bigint "class_id"
    t.datetime "created_at", null: false
    t.integer "level", null: false
    t.text "name", null: false
    t.integer "position", null: false
    t.integer "spell_attack_bonus_override"
    t.integer "spell_save_dc_override"
    t.text "spellcasting_ability_override"
    t.bigint "subclass_id"
    t.text "subclass_name"
    t.datetime "updated_at", null: false
    t.index ["character_id", "id"], name: "index_character_classes_on_character_id_and_id", unique: true
    t.index ["character_id", "position"], name: "index_character_classes_on_character_id_and_position", unique: true
    t.index ["class_id"], name: "index_character_classes_on_class_id"
    t.index ["subclass_id"], name: "index_character_classes_on_subclass_id"
    t.check_constraint "\"position\" >= 0", name: "character_classes_position_check"
    t.check_constraint "level > 0", name: "character_classes_level_check"
    t.check_constraint "spellcasting_ability_override = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text])", name: "character_classes_casting_ability_check"
  end

  create_table "character_drafts", force: :cascade do |t|
    t.integer "base_character_lock_version"
    t.bigint "character_id"
    t.datetime "created_at", null: false
    t.text "kind", null: false
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.index ["character_id"], name: "index_character_drafts_on_character_id", unique: true
    t.index ["user_id"], name: "index_character_drafts_on_user_id"
    t.check_constraint "base_character_lock_version IS NULL OR base_character_lock_version >= 0", name: "character_drafts_base_lock_version_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_drafts_state_object_check"
    t.check_constraint "kind = 'creation'::text AND character_id IS NULL AND base_character_lock_version IS NULL OR kind = 'level_up'::text AND character_id IS NOT NULL AND base_character_lock_version IS NOT NULL", name: "character_drafts_kind_requirements_check"
    t.check_constraint "kind = ANY (ARRAY['creation'::text, 'level_up'::text])", name: "character_drafts_kind_check"
  end

  create_table "character_effects", force: :cascade do |t|
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.text "effect_key", null: false
    t.boolean "is_concentration", default: false, null: false
    t.text "name", null: false
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.index ["character_id", "effect_key"], name: "index_character_effects_on_character_id_and_effect_key", unique: true
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_effects_state_object_check"
  end

  create_table "character_features", force: :cascade do |t|
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.text "description"
    t.bigint "feature_id"
    t.text "name", null: false
    t.jsonb "origins", default: [], null: false
    t.integer "position", default: 0, null: false
    t.jsonb "state", default: {}, null: false
    t.bigint "trait_id"
    t.datetime "updated_at", null: false
    t.index ["character_id", "feature_id"], name: "index_character_features_on_character_id_and_feature_id", unique: true, where: "(feature_id IS NOT NULL)"
    t.index ["character_id", "id"], name: "index_character_features_on_character_id_and_id", unique: true
    t.index ["character_id", "trait_id"], name: "index_character_features_on_character_id_and_trait_id", unique: true, where: "(trait_id IS NOT NULL)"
    t.index ["character_id"], name: "index_character_features_on_character_id"
    t.index ["feature_id"], name: "index_character_features_on_feature_id"
    t.index ["trait_id"], name: "index_character_features_on_trait_id"
    t.check_constraint "\"position\" >= 0", name: "character_features_position_check"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_features_origins_array_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_features_state_object_check"
    t.check_constraint "num_nonnulls(feature_id, trait_id) <= 1", name: "character_features_catalog_link_check"
  end

  create_table "character_items", force: :cascade do |t|
    t.boolean "attuned", default: false, null: false
    t.bigint "character_id", null: false
    t.bigint "container_item_id"
    t.datetime "created_at", null: false
    t.bigint "equipment_id"
    t.boolean "equipped", default: false, null: false
    t.text "equipped_slot"
    t.text "name", null: false
    t.text "notes"
    t.jsonb "origins", default: [], null: false
    t.integer "position", default: 0, null: false
    t.integer "quantity", default: 1, null: false
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.index ["character_id", "id"], name: "index_character_items_on_character_id_and_id", unique: true
    t.index ["character_id"], name: "index_character_items_on_character_id"
    t.index ["container_item_id"], name: "index_character_items_on_container_item_id"
    t.index ["equipment_id"], name: "index_character_items_on_equipment_id"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_items_origins_array_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_items_state_object_check"
    t.check_constraint "quantity > 0 AND \"position\" >= 0", name: "character_items_quantity_and_position_check"
  end

  create_table "character_languages", force: :cascade do |t|
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.bigint "language_id"
    t.text "name", null: false
    t.jsonb "origins", default: [], null: false
    t.datetime "updated_at", null: false
    t.index ["character_id", "language_id"], name: "index_character_languages_on_character_id_and_language_id", unique: true
    t.index ["character_id"], name: "index_character_languages_on_character_id"
    t.index ["language_id"], name: "index_character_languages_on_language_id"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_languages_origins_array_check"
  end

  create_table "character_proficiencies", force: :cascade do |t|
    t.text "ability"
    t.integer "bonus_override"
    t.text "category", null: false
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.text "name", null: false
    t.jsonb "origins", default: [], null: false
    t.bigint "proficiency_id"
    t.text "rank", null: false
    t.text "rank_override"
    t.datetime "updated_at", null: false
    t.index ["character_id", "proficiency_id"], name: "idx_on_character_id_proficiency_id_01d8b43b4b", unique: true
    t.index ["character_id"], name: "index_character_proficiencies_on_character_id"
    t.index ["proficiency_id"], name: "index_character_proficiencies_on_proficiency_id"
    t.check_constraint "(rank = ANY (ARRAY['half'::text, 'proficient'::text, 'expertise'::text])) AND (rank_override = ANY (ARRAY['half'::text, 'proficient'::text, 'expertise'::text]))", name: "character_proficiencies_rank_check"
    t.check_constraint "ability = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text])", name: "character_proficiencies_ability_check"
    t.check_constraint "category = ANY (ARRAY['skill'::text, 'saving_throw'::text, 'weapon'::text, 'armor'::text, 'tool'::text, 'other'::text])", name: "character_proficiencies_category_check"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_proficiencies_origins_array_check"
  end

  create_table "character_resources", force: :cascade do |t|
    t.bigint "character_class_id"
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.integer "current", null: false
    t.text "key", null: false
    t.integer "maximum_override"
    t.text "name", null: false
    t.jsonb "origins", default: [], null: false
    t.text "reset_on", null: false
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.index ["character_class_id"], name: "index_character_resources_on_character_class_id"
    t.index ["character_id", "character_class_id", "key"], name: "idx_on_character_id_character_class_id_key_6ae544b517", unique: true, nulls_not_distinct: true
    t.check_constraint "current >= 0", name: "character_resources_current_check"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_resources_origins_array_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_resources_state_object_check"
    t.check_constraint "maximum_override IS NULL OR maximum_override >= 0", name: "character_resources_maximum_override_check"
    t.check_constraint "reset_on = ANY (ARRAY['short_rest'::text, 'long_rest'::text, 'dawn'::text, 'manual'::text])", name: "character_resources_reset_on_check"
  end

  create_table "character_spells", force: :cascade do |t|
    t.text "access_key", null: false
    t.integer "cast_at_level"
    t.bigint "character_class_id"
    t.bigint "character_id", null: false
    t.datetime "created_at", null: false
    t.integer "level"
    t.text "name", null: false
    t.text "notes"
    t.jsonb "origins", default: [], null: false
    t.boolean "prepared", default: false, null: false
    t.text "roles", default: [], null: false, array: true
    t.integer "spell_attack_bonus"
    t.integer "spell_attack_bonus_override"
    t.bigint "spell_id"
    t.integer "spell_save_dc"
    t.integer "spell_save_dc_override"
    t.text "spellcasting_ability"
    t.text "spellcasting_ability_override"
    t.jsonb "state", default: {}, null: false
    t.datetime "updated_at", null: false
    t.index ["character_class_id"], name: "index_character_spells_on_character_class_id"
    t.index ["character_id", "access_key"], name: "index_character_spells_on_character_id_and_access_key", unique: true
    t.index ["character_id", "id"], name: "index_character_spells_on_character_id_and_id", unique: true
    t.index ["character_id"], name: "index_character_spells_on_character_id"
    t.index ["spell_id"], name: "index_character_spells_on_spell_id"
    t.check_constraint "(spellcasting_ability = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text])) AND (spellcasting_ability_override = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text]))", name: "character_spells_casting_ability_check"
    t.check_constraint "cast_at_level >= 1 AND cast_at_level <= 9", name: "character_spells_cast_at_level_check"
    t.check_constraint "jsonb_typeof(origins) = 'array'::text", name: "character_spells_origins_array_check"
    t.check_constraint "jsonb_typeof(state) = 'object'::text", name: "character_spells_state_object_check"
    t.check_constraint "num_nonnulls(character_class_id, spellcasting_ability) <= 1", name: "character_spells_casting_path_check"
  end

  create_table "characters", force: :cascade do |t|
    t.text "alignment"
    t.bigint "background_id"
    t.text "background_name"
    t.integer "charisma"
    t.integer "constitution"
    t.integer "copper_pieces", default: 0, null: false
    t.datetime "created_at", null: false
    t.integer "current_hit_points"
    t.integer "death_save_failures", default: 0, null: false
    t.integer "death_save_successes", default: 0, null: false
    t.integer "dexterity"
    t.integer "electrum_pieces", default: 0, null: false
    t.integer "experience_points"
    t.integer "gold_pieces", default: 0, null: false
    t.boolean "inspiration", default: false, null: false
    t.integer "intelligence"
    t.integer "lock_version", default: 0, null: false
    t.integer "maximum_hit_points"
    t.text "name", null: false
    t.text "notes"
    t.jsonb "overrides", default: {}, null: false
    t.integer "platinum_pieces", default: 0, null: false
    t.jsonb "profile", default: {}, null: false
    t.bigint "race_id"
    t.text "race_name"
    t.text "rules_version", null: false
    t.integer "silver_pieces", default: 0, null: false
    t.integer "strength"
    t.bigint "subrace_id"
    t.text "subrace_name"
    t.integer "temporary_hit_points", default: 0, null: false
    t.text "token_ink", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.integer "wisdom"
    t.index ["background_id"], name: "index_characters_on_background_id"
    t.index ["race_id"], name: "index_characters_on_race_id"
    t.index ["subrace_id"], name: "index_characters_on_subrace_id"
    t.index ["user_id", "id"], name: "index_characters_on_user_id_and_id", unique: true
    t.check_constraint "alignment = ANY (ARRAY['lawful_good'::text, 'neutral_good'::text, 'chaotic_good'::text, 'lawful_neutral'::text, 'neutral'::text, 'chaotic_neutral'::text, 'lawful_evil'::text, 'neutral_evil'::text, 'chaotic_evil'::text])", name: "characters_alignment_check"
    t.check_constraint "char_length(token_ink) = 7 AND token_ink ~ '^#[0-9A-Fa-f]{6}$'::text", name: "characters_token_ink_check"
    t.check_constraint "current_hit_points IS NULL OR current_hit_points >= 0", name: "characters_current_hp_check"
    t.check_constraint "death_save_successes >= 0 AND death_save_successes <= 3 AND death_save_failures >= 0 AND death_save_failures <= 3", name: "characters_death_saves_check"
    t.check_constraint "jsonb_typeof(overrides) = 'object'::text", name: "characters_overrides_object_check"
    t.check_constraint "jsonb_typeof(profile) = 'object'::text", name: "characters_profile_object_check"
    t.check_constraint "lock_version >= 0", name: "characters_lock_version_check"
    t.check_constraint "maximum_hit_points IS NULL OR maximum_hit_points >= 0", name: "characters_maximum_hp_check"
    t.check_constraint "temporary_hit_points >= 0", name: "characters_temporary_hp_check"
  end

  create_table "sessions", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "expires_at"
    t.text "token_digest", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.index ["token_digest"], name: "index_sessions_on_token_digest", unique: true
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "users", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.text "email", null: false
    t.text "password_digest", null: false
    t.datetime "updated_at", null: false
    t.index "lower(email)", name: "index_users_on_lower_email", unique: true
  end

  add_foreign_key "character_actions", "characters", on_delete: :cascade
  add_foreign_key "character_classes", "characters", on_delete: :cascade
  add_foreign_key "character_drafts", "characters", column: ["user_id", "character_id"], primary_key: ["user_id", "id"], on_delete: :cascade
  add_foreign_key "character_drafts", "users", on_delete: :cascade
  add_foreign_key "character_effects", "characters", on_delete: :cascade
  add_foreign_key "character_features", "characters", on_delete: :cascade
  add_foreign_key "character_items", "character_items", column: ["character_id", "container_item_id"], primary_key: ["character_id", "id"], on_delete: :restrict
  add_foreign_key "character_items", "characters", on_delete: :cascade
  add_foreign_key "character_languages", "characters", on_delete: :cascade
  add_foreign_key "character_proficiencies", "characters", on_delete: :cascade
  add_foreign_key "character_resources", "character_classes", column: ["character_id", "character_class_id"], primary_key: ["character_id", "id"], on_delete: :cascade
  add_foreign_key "character_resources", "characters", on_delete: :cascade
  add_foreign_key "character_spells", "character_classes", column: ["character_id", "character_class_id"], primary_key: ["character_id", "id"], on_delete: :cascade
  add_foreign_key "character_spells", "characters", on_delete: :cascade
  add_foreign_key "characters", "users", on_delete: :cascade
  add_foreign_key "sessions", "users", on_delete: :cascade
end
