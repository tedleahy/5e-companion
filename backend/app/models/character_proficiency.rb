# A trained skill, save, or equipment category with optional player overrides.
class CharacterProficiency < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :proficiency, optional: true

  validates :name, presence: true
  validates :category, inclusion: { in: %w[skill saving_throw weapon armor tool other] }
  validates :ability, inclusion: { in: CharacterPayloads::ABILITIES }, allow_nil: true
  validates :rank, inclusion: { in: CharacterPayloads::RANKS }
  validates :rank_override, inclusion: { in: CharacterPayloads::RANKS }, allow_nil: true
  validates_character_origins rank: ->(rank) { CharacterPayloads::RANKS.include?(rank) }
end
