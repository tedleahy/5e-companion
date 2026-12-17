# An ancestry trait, optionally offered as a choice by another trait.
class Trait < ApplicationRecord
  include CatalogRecord

  belongs_to :parent_trait, class_name: 'Trait', optional: true
end
