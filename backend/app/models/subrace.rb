# A variant ancestry with its own description and additional creation rules.
class Subrace < ApplicationRecord
  include CatalogRecord

  belongs_to :race
end
