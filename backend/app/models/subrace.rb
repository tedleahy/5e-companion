# A variant ancestry with its own description and additional creation rules.
class Subrace < ApplicationRecord
  include CatalogRecord

  belongs_to :race

  has_many :subrace_traits, -> { order(:position) }
  has_many :traits, through: :subrace_traits
end
