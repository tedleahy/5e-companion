# Only the SRD catalog owns rule keys and summary manifest entries, even when a homebrew key matches.
module Srd
  # @param record [ApplicationRecord, nil] - A catalog record, such as a Feature, Spell or CatalogClass.
  # @return [String, nil] - The record's external key when it comes from the bundled SRD, otherwise nil.
  def self.key(record)
    record.external_key if record&.content_source&.reference_key == SrdImporter::SOURCE_KEY
  end

  # @param type [String] - Summary manifest section: feature, trait, spell or equipment.
  # @param key [String, nil] - SRD key from `key`. Nil, for homebrew and manual rows, has no entry.
  # @return [Hash] - The row's entry in `config/srd/summaries.yml`, or an empty hash.
  def self.manifest(type, key)
    SrdImporter::SUMMARIES.dig(type, key) || {}
  end
end
