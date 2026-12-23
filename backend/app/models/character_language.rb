# A saved language, including manual choices with no catalog entry.
class CharacterLanguage < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :language, optional: true

  validates :name, presence: true
  validates_character_origins
end
