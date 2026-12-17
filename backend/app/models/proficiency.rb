# A trainable ability, skill or equipment proficiency in the catalog.
class Proficiency < ApplicationRecord
  include CatalogRecord

  belongs_to :equipment, optional: true
  belongs_to :equipment_category, optional: true
end
