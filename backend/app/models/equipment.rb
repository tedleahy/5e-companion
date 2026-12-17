# A mundane or magic item with an optional primary category.
class Equipment < ApplicationRecord
  include CatalogRecord

  belongs_to :equipment_category, optional: true

  has_many :equipment_category_members
  has_many :categories, through: :equipment_category_members, source: :equipment_category
end
