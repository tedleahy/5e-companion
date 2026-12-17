# Spell rules shared by every character access path to the catalog entry.
class Spell < ApplicationRecord
  include CatalogRecord

  has_many :class_spells
  has_many :catalog_classes, through: :class_spells
  has_many :subclass_spells
  has_many :subclasses, through: :subclass_spells
end
