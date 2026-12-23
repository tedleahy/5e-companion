# One class on a character, such as Fighter 8 or Rogue 2, with an optional
# subclass. position orders a multiclass character's classes and is unique per
# character.
class CharacterClass < ApplicationRecord
  belongs_to :character
  belongs_to :catalog_class, foreign_key: :class_id, optional: true
  belongs_to :subclass, optional: true
  has_many :character_resources, dependent: :destroy
  has_many :character_spells, dependent: :destroy

  validates :name, presence: true
  validates :level, numericality: { only_integer: true, greater_than: 0 }
  validates :position, numericality: { only_integer: true, greater_than_or_equal_to: 0 },
    uniqueness: { scope: :character_id }
  validates :spellcasting_ability_override, inclusion: { in: CharacterPayloads::ABILITIES }, allow_nil: true
end
