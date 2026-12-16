# A saved language, including manual choices with no catalog entry.
class CharacterLanguage < ApplicationRecord
  belongs_to :character

  validates :name, presence: true
end
