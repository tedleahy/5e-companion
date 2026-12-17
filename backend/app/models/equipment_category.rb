# An overlapping equipment group used for browsing and equipment choices.
class EquipmentCategory < ApplicationRecord
  include CatalogRecord

  has_many :equipment_category_members
  has_many :equipment, through: :equipment_category_members, source: :equipment
end
