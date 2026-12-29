require "support/sheet_normalizer"

# Runs the shared write examples in contracts/character-sheet/writes against seeded characters. The
# README beside them describes the files. Load db/seeds.rb before using this.
module SheetExamples
  include SheetNormalizer

  CONTRACT = Rails.root.join("../contracts/character-sheet")
  FILES = CONTRACT.glob("writes/*.json").map { |file| file.basename(".json").to_s }.sort.freeze
  CHARACTERS = %w[alarra brenna thorn vesper].freeze

  # An example set up on its seeded character, with every readable id swapped for the row's own.
  # `ids` holds those swaps. `preview` is the expected reply to rest/preview, or nil.
  Prepared = Struct.new(:character, :ids, :verb, :path, :body, :preview)

  # @param file [String] - One of FILES.
  # @return [Array<Hash>] - The examples, each with the whole sheet "before" the request and, when it
  #   succeeds, "after" it.
  def write_examples(file)
    JSON.parse(CONTRACT.join("writes/#{file}.json").read).map do |example|
      before = apply_changes(golden_sheet(example.fetch("sheet")), example.fetch("given"))
      response = example.fetch("response")
      if response.key?("changes")
        after = apply_changes(before, response["changes"])
        after["lock_version"] += response.fetch("version_delta")
      end
      example.merge("before" => before, "after" => after)
    end
  end

  # Puts the example's character in its starting state.
  #
  # @param example [Hash] - One of write_examples.
  # @return [Prepared]
  def prepare_example(example)
    character = Character.find(seeded_ids.fetch(example.fetch("sheet")))
    ids = store_sheet(character, example.fetch("before"), seeded_ids)
    request = example.fetch("request")
    path = request.fetch("path").split("/").map { |part| ids.fetch(part, part) }.join("/")
    Prepared.new(character, ids, request.fetch("method"), path,
      with_row_ids(request.fetch("body"), ids), with_row_ids(example["preview"], ids))
  end

  # Saves the parts of a sheet that play can change, straight to the rows.
  #
  # @param character [Character] - The seeded character the sheet belongs to.
  # @param sheet [Hash] - A whole sheet with readable ids.
  # @param ids [Hash{String => String}] - Row ids by readable id. It isn't changed.
  # @return [Hash{String => String}] - Those ids, with the condition effects this saved.
  def store_sheet(character, sheet, ids)
    money = sheet.fetch("money").transform_keys { |coin| "#{coin}_pieces" }
    hit_points = sheet.fetch("hit_points").transform_keys { |key| "#{key}_hit_points" }
    character.update!(**money, **hit_points, **sheet.slice("notes", "inspiration"))
    sheet.fetch("resources").each do |row|
      character.character_resources.find(ids.fetch(row["id"])).update!(current: row["current"])
    end

    effects = character.character_effects
    effects.where(is_concentration: true).destroy_all unless sheet["concentration"]
    effects.where(is_concentration: false).destroy_all
    level = sheet.fetch("exhaustion_level")
    if level.positive?
      effects.create!(effect_key: SecureRandom.uuid, name: "Exhaustion", state: { level: level },
        condition: Condition.find_by!(external_key: "exhaustion"))
    end
    saved = sheet.fetch("conditions").flat_map do |condition|
      condition.fetch("effects").map do |effect|
        [ effect.fetch("id"), effects.create!(effect_attributes(character, condition, effect)).id.to_s ]
      end
    end
    # Last, and past the model, because every save above can move it on.
    character.update_columns(lock_version: sheet.fetch("lock_version"))
    ids.merge(saved.to_h)
  end

  # Checks that the character's saved sheet matches, whatever its row ids and version are. Compares only the
  # parts that differ, so a failure shows nothing else.
  #
  # @param expected [Hash] - A whole sheet with readable ids.
  # @param character [Character] - The character to read again.
  # @param message [String] - Says which example failed.
  def assert_sheet(expected, character, message)
    actual = JSON.parse(CharacterSheet.new(Character.find(character.id)).to_h.to_json)
    expected, actual = [ expected, actual ].map { |sheet| normalize_sheet(sheet) }
    changed = expected.keys.reject { |key| expected[key] == actual[key] }

    assert_equal expected.slice(*changed), actual.slice(*changed), message
  end

  private

  ENDS = {
    "by_hand" => {},
    "any_rest" => { expiry_triggers: %w[short_rest long_rest] },
    "long_rest" => { expiry_triggers: %w[long_rest] },
    "automatic" => { expiry_triggers: %w[hit_points_regained] },
  }.freeze

  def effect_attributes(character, condition, effect)
    ends = effect.fetch("ends")
    duration = ENDS[ends["kind"]] || { remaining_rounds: ends.fetch("rounds"), rounds_tick_on: "end_of_target_turn" }
    source = effect["source"] == "player" ? { source_kind: "manual" } : { source_kind: "character", source_character: character }
    # A custom condition's key isn't in the catalog, so it stays unlinked.
    catalog = Condition.find_by(external_key: condition.fetch("key"))
    { effect_key: SecureRandom.uuid, name: condition.fetch("name"), condition: catalog, **duration, **source }
  end

  # Row ids for every readable id in the four golden sheets, read before an example changes them.
  def seeded_ids
    @seeded_ids ||= CHARACTERS.flat_map do |name|
      golden = golden_sheet(name)
      character = Character.find_by!(name: golden.fetch("name"))
      paired_ids(golden, CharacterSheet.new(character).to_h.deep_stringify_keys)
    end.to_h
  end

  # Walks two copies of one sheet together. Both list their rows in the same order.
  def paired_ids(golden, actual)
    case golden
    when Hash
      golden.flat_map do |key, value|
        key.match?(/(\A|_)ids?\z/) ? Array(value).zip(Array(actual[key])) : paired_ids(value, actual[key])
      end
    when Array then golden.zip(actual).flat_map { |pair| paired_ids(*pair) }
    else []
    end
  end

  # Swaps only id fields, because a note or a name can read like an id.
  def with_row_ids(value, ids)
    case value
    when Hash then value.to_h { |key, child| [ key, key.end_with?("_id") && child ? ids.fetch(child) : with_row_ids(child, ids) ] }
    when Array then value.map { |child| with_row_ids(child, ids) }
    else value
    end
  end

  def golden_sheet(name) = JSON.parse(CONTRACT.join("#{name}.json").read)

  # The same rules as `applyChanges` in frontend/src/test-utils/sheet-fixtures.ts.
  def apply_changes(value, change)
    return change unless change.is_a?(Hash) && (value.is_a?(Hash) || value.is_a?(Array))

    if value.is_a?(Array)
      rows = value.index_by { |row| row["id"] || row["name"] }
      return change.reduce(rows) { |all, (id, row)| all.merge(id => apply_changes(all.fetch(id), row)) }.values.compact
    end
    value.merge(change.to_h { |key, child| [ key, apply_changes(value.fetch(key), child) ] })
  end
end
