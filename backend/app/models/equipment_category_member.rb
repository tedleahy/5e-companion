# Membership in one of an item's overlapping equipment categories.
class EquipmentCategoryMember < ApplicationRecord
  belongs_to :equipment_category
  belongs_to :equipment
end
