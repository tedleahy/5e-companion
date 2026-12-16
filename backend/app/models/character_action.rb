# A player-authored action with its own descriptive and mechanical details.
class CharacterAction < ApplicationRecord
  include CharacterPayloads

  belongs_to :character

  validates :name, :action_type, presence: true
  validates_character_payload(:origin) { |value| value.is_a?(Hash) && CharacterPayloads.null_free?(value) }
  validates_character_payload(:state) do |value|
    CharacterPayloads.object?(value,
      'attack_bonus' => Integer, 'damage' => String, 'damage_type' => String, 'range' => String,
      'save_dc' => Integer, 'display_text' => String)
  end
end
