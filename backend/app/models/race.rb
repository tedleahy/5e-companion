# An ancestry's base movement, size and character creation rules.
class Race < ApplicationRecord
  include CatalogRecord

  has_many :subraces

  has_many :race_traits, -> { order(:position) }
  has_many :traits, through: :race_traits
end
