# A character class's catalog rules, including progression and its hit die.
class CatalogClass < ApplicationRecord
  include CatalogRecord

  self.table_name = 'classes'

  has_many :subclasses, foreign_key: :class_id, inverse_of: :catalog_class
  has_many :features, foreign_key: :class_id, inverse_of: :catalog_class

  has_many :class_spells, foreign_key: :class_id, inverse_of: :catalog_class
  has_many :spells, through: :class_spells
end
