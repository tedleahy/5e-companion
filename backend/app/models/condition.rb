# A condition's rules, such as Poisoned. Exhaustion is one condition, and a character's level of it is
# saved on their CharacterEffect.
class Condition < ApplicationRecord
  include CatalogRecord

  # Homebrew can use the same key, so this skips it. Compared in Ruby, so a key from a request can be anything.
  #
  # @param key [Object] - An SRD key, such as "poisoned".
  # @return [Condition, nil] - The SRD's own condition, or nil when it has none with that key.
  def self.srd(key)
    joins(:content_source).where(content_sources: { reference_key: SrdImporter::SOURCE_KEY })
      .find { |condition| condition.external_key == key }
  end
end
