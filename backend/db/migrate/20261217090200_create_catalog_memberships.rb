class CreateCatalogMemberships < ActiveRecord::Migration[8.1]
  def change
    create_membership :class_spells, :class, :spell, left_table: :classes
    create_membership :subclass_spells, :subclass, :spell
    create_membership :equipment_category_members, :equipment_category, :equipment, right_table: :equipment
    create_membership :race_traits, :race, :trait, ordered: true
    create_membership :subrace_traits, :subrace, :trait, ordered: true
  end

  private

  # @param table [Symbol] - The membership table.
  # @param left [Symbol] - The reference leading the composite primary key.
  # @param right [Symbol] - The reference with its own lookup index.
  # @param left_table [Symbol] - The left target table when inflection needs an explicit name.
  # @param right_table [Symbol] - The right target table when inflection needs an explicit name.
  # @param ordered [Boolean] - Whether to preserve a grant's order within its source.
  def create_membership(table, left, right, left_table: left.to_s.pluralize, right_table: right.to_s.pluralize, ordered: false)
    create_table table, primary_key: [ "#{left}_id", "#{right}_id" ] do |t|
      t.references left, null: false, foreign_key: { to_table: left_table, on_delete: :cascade }, index: false
      t.references right, null: false, foreign_key: { to_table: right_table, on_delete: :cascade }

      if ordered
        t.integer :position, null: false
        t.check_constraint 'position >= 0', name: "#{table}_position"
      end
    end
  end
end
