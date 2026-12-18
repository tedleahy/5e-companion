# Stable UUIDs keep demo spells separate from any other spells with the same names.
module DemoHomebrew
  HEX = "6a826117-428c-4c62-8a7b-8ce6d0f09f10"
  ARMOR = "8b37c1f9-41b6-459d-b587-4d01ee135dab"

  # @param source [ContentSource] - The demo user's private collection.
  def self.seed(source)
    spells = Spell.where(content_source: source)
    spells.find_or_initialize_by(external_key: HEX).update!(
      name: "Hex", school: "enchantment", level: 1, requires_concentration: true,
      description: "Curse a target. Hits deal an extra 1d6 necrotic damage and the target has disadvantage on checks with one chosen ability.",
      summary: "Move the curse to a new target",
      data: { casting_time: "1 bonus action", range: "90 feet", duration: "Up to 1 hour", components: %w[V S M] }
    )
    spells.find_or_initialize_by(external_key: ARMOR).update!(
      name: "Armor of Agathys", school: "abjuration", level: 1, requires_concentration: false,
      description: "Gain 5 temporary hit points per slot level. While they last, a melee hit against you deals that much cold damage to the attacker.",
      data: { casting_time: "1 action", range: "Self", duration: "1 hour", components: %w[V S M] }
    )
  end
end
