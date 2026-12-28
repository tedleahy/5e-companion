# An active condition, spell effect, or form. A concentration anchor records
# the caster's current activation and can share its instance key with effects.
class CharacterEffect < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :condition, optional: true
  belongs_to :source_character, class_name: "Character", optional: true
  belongs_to :source_character_feature, class_name: "CharacterFeature", optional: true
  belongs_to :source_character_spell, class_name: "CharacterSpell", optional: true
  belongs_to :source_character_item, class_name: "CharacterItem", optional: true

  attribute :source_kind, :string, default: "manual"

  validates :effect_key, :name, presence: true
  validates :effect_key, uniqueness: { scope: :character_id }
  validates :source_kind, inclusion: { in: %w[character_feature character_spell character_item character external manual] }
  validate :validate_expiry_triggers
  validates_character_payload(:state, &CharacterPayloads.method(:effect_state?))

  private

  def validate_expiry_triggers
    errors.add(:expiry_triggers, "must contain distinct strings") unless CharacterPayloads.string_set?(expiry_triggers)
  end
end
