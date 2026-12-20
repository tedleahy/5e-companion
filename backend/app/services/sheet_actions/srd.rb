class SheetActions
  # Only the SRD catalog owns these rule keys, even when a homebrew key matches.
  module Srd
    def self.key(record)
      record.external_key if record&.content_source&.reference_key == SrdImporter::SOURCE_KEY
    end

    def self.feature_keys(character)
      character.character_features.filter_map { |row| key(row.feature) }
    end
  end
end
