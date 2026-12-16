class CreateCharacterItems < ActiveRecord::Migration[8.1]
  def change
    create_table :character_items do |t|
      t.references :character, null: false, foreign_key: { on_delete: :cascade }
      t.references :equipment
      t.references :container_item
      t.text :name, null: false
      t.integer :quantity, default: 1, null: false
      t.boolean :equipped, :attuned, default: false, null: false
      t.text :equipped_slot, :notes
      t.integer :position, default: 0, null: false
      t.jsonb :state, default: {}, null: false
      t.timestamps

      t.index [ :character_id, :id ], unique: true
      t.check_constraint 'quantity > 0 AND position >= 0', name: :character_items_quantity_and_position_check
      t.check_constraint "jsonb_typeof(state) = 'object'", name: :character_items_state_object_check
    end

    add_foreign_key :character_items, :character_items,
      column: [ :character_id, :container_item_id ], primary_key: [ :character_id, :id ], on_delete: :restrict
  end
end
