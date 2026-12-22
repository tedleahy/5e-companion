# A single way the character can cast a spell, such as a class or a held item.
class CharacterSpell < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :spell, optional: true
  belongs_to :character_class, optional: true

  validates :name, :access_key, presence: true
  validates :access_key, uniqueness: { scope: :character_id }
  validates :spellcasting_ability, :spellcasting_ability_override,
    inclusion: { in: CharacterPayloads::ABILITIES }, allow_nil: true
  validates :cast_at_level, numericality: { only_integer: true, in: 1..9 }, allow_nil: true
  validate :validate_fixed_slot_level
  validate :validate_roles
  validates_character_payload(:state) { |value| value == {} }
  validates_character_origins roles: CharacterPayloads.method(:string_set?)

  # @return [Boolean] - Whether the player can cast it now: prepared, or always prepared by its grant.
  def castable?
    prepared || roles.include?("always_prepared")
  end

  # @return [Integer, nil] - The catalog spell's level, or the manual level when no catalog spell is linked.
  def effective_level
    spell&.level || level
  end

  private

  def validate_fixed_slot_level
    return unless cast_at_level && level && cast_at_level < level

    errors.add(:cast_at_level, "must be at least the spell level")
  end

  def validate_roles
    errors.add(:roles, "must contain distinct strings") unless CharacterPayloads.string_set?(roles)
  end
end
