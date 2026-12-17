# An ancestry's base movement, size and character creation rules.
class Race < ApplicationRecord
  include CatalogRecord

  has_many :subraces
end
