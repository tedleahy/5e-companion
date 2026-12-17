# Membership in a class's catalog spell list.
class ClassSpell < ApplicationRecord
  belongs_to :catalog_class, foreign_key: :class_id, inverse_of: :class_spells
  belongs_to :spell
end
