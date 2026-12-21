class SheetActions
  # Only the SRD catalog owns these rule keys, even when a homebrew key matches.
  module Srd
    def self.key(record)
      record.external_key if record&.content_source&.reference_key == SrdImporter::SOURCE_KEY
    end

    # @param type [String] - Summary manifest section: feature, trait, spell or equipment.
    # @param key [String, nil] - SRD key from `key`. Nil, for homebrew and manual rows, has no entry.
    # @return [Hash] - The row's entry in `config/srd/summaries.yml`, or an empty hash.
    def self.manifest(type, key)
      SrdImporter::SUMMARIES.dig(type, key) || {}
    end

    def self.feature_keys(character)
      character.character_features.filter_map { |row| key(row.feature) }
    end
  end
end
