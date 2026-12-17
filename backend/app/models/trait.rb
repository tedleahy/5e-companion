# An ancestry trait, optionally offered as a choice by another trait.
class Trait < ApplicationRecord
  include CatalogRecord

  belongs_to :parent_trait, class_name: 'Trait', optional: true

  has_many :race_traits
  has_many :races, through: :race_traits
  has_many :subrace_traits
  has_many :subraces, through: :subrace_traits
end
