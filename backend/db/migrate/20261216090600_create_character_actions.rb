class CreateCharacterActions < ActiveRecord::Migration[8.1]
  def change
    create_table :character_actions do |t|
      t.references :character, null: false, foreign_key: { on_delete: :cascade }
      t.text :name, :action_type, null: false
      t.jsonb :origin, :state, default: {}, null: false
      t.timestamps

      t.check_constraint "jsonb_typeof(origin) = 'object'", name: :character_actions_origin_object_check
      t.check_constraint "jsonb_typeof(state) = 'object'", name: :character_actions_state_object_check
    end
  end
end
