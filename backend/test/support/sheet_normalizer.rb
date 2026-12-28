# Makes a character sheet response comparable with its golden fixture, by replacing the values that
# differ between the two without meaning anything: row ids and the lock version.
module SheetNormalizer
  # The list each reference points into. Every table numbers its rows from 1, so an id only
  # identifies a row together with the list it's in.
  REFERENCED_LISTS = {
    "casting_source_id" => "spellcasting",
    "container_id" => "items",
    "effect_id" => "effects",
    "resource_id" => "resources",
    "resource_ids" => "resources",
    "spell_path_id" => "paths",
    "uses_resource_id" => "resources",
  }.freeze

  # The fixed conditions, as the app's grid shows them.
  CONDITIONS = JSON.parse(Rails.root.join("../contracts/character-sheet/catalog/conditions.json").read).freeze

  # Replaces each id with the list it belongs to and its order of first appearance there, such as
  # `items-2`. Only strings are replaced, so an id the API sends as a number still fails to match.
  # @param sheet [Hash] - A parsed sheet, from a response or a fixture. It isn't changed.
  # @return [Hash] - A copy to compare with another normalized sheet.
  def normalize_sheet(sheet)
    normalize_value(sheet, "sheet", Hash.new { |placeholders, list| placeholders[list] = {} })
  end

  private

  # @param value [Object] - Any part of the sheet.
  # @param list [String] - The key the value was found under, which names the list its `id` is in.
  # @param placeholders [Hash{String => Hash}] - The placeholders given so far, by list and then id.
  def normalize_value(value, list, placeholders)
    case value
    when Hash
      # Sorted, so the order of an object's keys can't change which id appears first.
      value.sort.to_h { |key, child| [ key, normalize_entry(key, child, list, placeholders) ] }
    when Array
      value.map { |child| normalize_value(child, list, placeholders) }
    else
      value
    end
  end

  # @param key [String] - The entry's key, which says whether the value is an id.
  # @param value [Object] - The entry's value.
  # @param list [String] - The list the entry's object is in.
  # @param placeholders [Hash{String => Hash}] - The placeholders given so far, by list and then id.
  def normalize_entry(key, value, list, placeholders)
    case key
    when "id"
      placeholder(value, list, placeholders)
    when "key"
      # A custom condition's key is generated, so it's an id in all but name.
      custom = list == "conditions" && CONDITIONS.none? { |row| row["key"] == value }
      custom ? placeholder(value, list, placeholders) : value
    when /_ids?\z/
      target = REFERENCED_LISTS.fetch(key, key)
      value.is_a?(Array) ? value.map { |id| placeholder(id, target, placeholders) } : placeholder(value, target, placeholders)
    when "lock_version"
      # A symbol, because no string in a response can equal it.
      value.is_a?(Integer) && value >= 0 ? :any_version : value
    else
      normalize_value(value, key, placeholders)
    end
  end

  def placeholder(id, list, placeholders)
    return id unless id.is_a?(String)

    ids = placeholders[list]
    ids[id] ||= "#{list}-#{ids.size + 1}"
  end
end
