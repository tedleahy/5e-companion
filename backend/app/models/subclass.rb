# A class specialization and its own progression and conditional spell grants.
class Subclass < ApplicationRecord
  include CatalogRecord

  belongs_to :catalog_class, foreign_key: :class_id, inverse_of: :subclasses
  has_many :features

  has_many :subclass_spells
  has_many :spells, through: :subclass_spells
end
