# A carried item or stack, which may be inside another item.
class CharacterItem < ApplicationRecord
  include CharacterPayloads

  belongs_to :character
  belongs_to :equipment, optional: true
  belongs_to :container_item, class_name: "CharacterItem", optional: true, inverse_of: :contained_items
  has_many :contained_items, class_name: "CharacterItem", foreign_key: :container_item_id, inverse_of: :container_item

  validates :name, presence: true
  validates :quantity, numericality: { only_integer: true, greater_than: 0 }
  validates :position, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validate :validate_container
  validates_character_payload(:state) do |value|
    CharacterPayloads.object?(value, "current_charges" => CharacterPayloads.method(:nonnegative_integer?))
  end
  validates_character_origins quantity: CharacterPayloads.method(:positive_integer?)

  private

  def validate_container
    return unless container_item
    if container_item == self || cyclic_container?
      errors.add(:container_item, "would create a cycle")
    end
  end

  def cyclic_container?
    return false unless persisted? && will_save_change_to_container_item_id?

    # Save holds this lock through the write so simultaneous moves cannot create a cycle.
    Character.where(id: character_id).lock.pick(:id)
    seen = Set[id]
    ancestor_id = container_item_id
    self.class.uncached do
      while ancestor_id
        return true unless seen.add?(ancestor_id)

        ancestor_id = self.class.where(character_id: character_id, id: ancestor_id).pick(:container_item_id)
      end
    end
    false
  end
end
