# A pool of uses, such as spell slots, hit dice, or Lay on Hands.
# maximum_override replaces the maximum derived from the character's rules; null
# means derive normally. reset_on names which rest recovers it, and key is
# stable per character and class.
class CharacterResource < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :character_class, optional: true

  validates :key, :name, presence: true
  validates :current, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validates :maximum_override,
    numericality: { only_integer: true, greater_than_or_equal_to: 0 }, allow_nil: true
  validates :reset_on, inclusion: { in: %w[short_rest long_rest dawn manual] }
  validates :key, uniqueness: { scope: [ :character_id, :character_class_id ] }
  validates_character_origins rule_key: ->(key) { key.is_a?(String) && key.present? }
  validates_character_payload(:state) do |value|
    CharacterPayloads.object?(value,
      "hit_die" => CharacterPayloads.method(:positive_integer?),
      "slot_level" => ->(level) { level.is_a?(Integer) && (0..9).cover?(level) })
  end
end
