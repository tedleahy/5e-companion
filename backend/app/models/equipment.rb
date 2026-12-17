# A mundane or magic item with an optional primary category.
class Equipment < ApplicationRecord
  include CatalogRecord

  belongs_to :equipment_category, optional: true
end
